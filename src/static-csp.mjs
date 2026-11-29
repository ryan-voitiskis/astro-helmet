import { readFile, writeFile } from 'node:fs/promises'
import { URL } from 'node:url'
import { parse } from 'parse5'

function movePolicies(html) {
	if (!/<meta[\t\n\f\r />]/i.test(html)) return html

	// Use the parser only to locate actual head elements. Re-serializing the
	// document could change inline text that Astro has already hashed.
	const document = parse(html, { sourceCodeLocationInfo: true })
	const root = document.childNodes.find((node) => node.tagName === 'html')
	const head = root.childNodes.find((node) => node.tagName === 'head')
	const elements = head?.childNodes.filter((node) => node.tagName) ?? []
	const metas = elements.filter((node) => node.tagName === 'meta')
	const attr = (node, name) => node.attrs.find((a) => a.name === name)?.value
	const httpEquiv = (node) => attr(node, 'http-equiv')?.toLowerCase()
	const policies = metas.filter(
		(node) => httpEquiv(node) === 'content-security-policy'
	)
	if (!policies.length) return html

	const encoding = metas.find(
		(node) =>
			!policies.includes(node) &&
			(attr(node, 'charset') !== undefined ||
				httpEquiv(node) === 'content-type')
	)
	const leading = encoding ? [encoding, ...policies] : policies
	if (leading.every((node, index) => node === elements[index])) return html

	const insertion = elements[0].sourceCodeLocation.startOffset
	const ranges = leading.map((node) => node.sourceCodeLocation)
	const prefix = ranges
		.map(({ startOffset, endOffset }) => html.slice(startOffset, endOffset))
		.join('')
	let remaining = html
	for (const { startOffset, endOffset } of ranges.sort(
		(a, b) => b.startOffset - a.startOffset
	)) {
		remaining = remaining.slice(0, startOffset) + remaining.slice(endOffset)
	}
	return remaining.slice(0, insertion) + prefix + remaining.slice(insertion)
}

/** Place meta-delivered CSP before the resources it governs in prerendered HTML. */
export default function staticCsp() {
	let enabled = false
	return {
		name: 'astro-helmet/static-csp',
		hooks: {
			'astro:config:done': ({ config }) => {
				enabled = Boolean(config.security?.csp || config.experimental?.csp)
			},
			'astro:build:done': async ({ assets }) => {
				if (!enabled) return
				const files = new Set()
				for (const urls of assets.values()) {
					for (const url of urls) {
						if (url.pathname.endsWith('.html')) files.add(url.href)
					}
				}
				for (const href of files) {
					const url = new URL(href)
					const html = await readFile(url, 'utf8')
					const ordered = movePolicies(html)
					if (ordered !== html) await writeFile(url, ordered)
				}
			}
		}
	}
}
