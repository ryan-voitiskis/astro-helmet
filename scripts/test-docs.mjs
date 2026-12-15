import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// Run the examples shipped in the tarball under the consumer's installed Astro.
async function writeExamples(app, document, destination) {
	const markdown = await readFile(
		join(app, 'node_modules/astro-helmet', document),
		'utf8'
	)
	const blocks = markdown.matchAll(/^```(astro|js)([^\n]*)\n([\s\S]*?)^```$/gm)
	const paths = new Set()
	for (const [, language, info, source] of blocks) {
		if (language === 'js' && !info.trim()) continue
		const filename = info
			.trim()
			.match(
				/^title="(astro\.config\.mjs|src\/(?:layouts|pages)\/[\w-]+\.astro)"$/
			)?.[1]
		assert.ok(
			filename,
			`Give each runnable ${document} example a filename in the fence title`
		)
		assert.ok(
			!paths.has(filename),
			`Duplicate example filename in ${document}: ${filename}`
		)
		paths.add(filename)
		const file = join(destination, filename)
		await mkdir(dirname(file), { recursive: true })
		await writeFile(file, source)
	}
}

function headNodes(app, html) {
	// The compatibility matrix starts with only the consumer's dependencies installed.
	const { parse } = createRequire(
		join(app, 'node_modules/astro-helmet/package.json')
	)('parse5')
	const document = parse(html)
	const root = document.childNodes.find((node) => node.tagName === 'html')
	const head = root?.childNodes.find((node) => node.tagName === 'head')
	assert.ok(head, 'Missing document head')
	return head.childNodes
}

function openGraphProperties(app, html) {
	const properties = []
	for (const node of headNodes(app, html)) {
		if (node.tagName !== 'meta') continue
		const attr = (name) => node.attrs.find((attr) => attr.name === name)?.value
		const property = attr('property')
		if (property?.startsWith('og:'))
			properties.push([property, attr('content')])
	}
	return properties
}

export function checkSocialImages(app, html, expected) {
	const images = openGraphProperties(app, html).filter(
		([property]) => property === 'og:image' || property.startsWith('og:image:')
	)
	assert.deepEqual(images, expected)
}

export function checkHero(html, widths) {
	const attr = (tag, key) =>
		tag.match(new RegExp('\\s' + key + '="([^"]+)"'))?.[1]
	const image = html.match(/<img\b[^>]*>/)?.[0]
	const preload = (html.match(/<link\b[^>]*>/g) || []).find(
		(tag) => attr(tag, 'rel') === 'preload' && attr(tag, 'as') === 'image'
	)
	assert.ok(image && preload, 'Expected a hero image and its preload')
	assert.equal(attr(image, 'loading'), 'eager')
	assert.equal(attr(image, 'fetchpriority'), 'high')
	assert.equal(attr(preload, 'fetchpriority'), 'high')
	const srcset = attr(image, 'srcset')
	assert.ok(srcset)
	assert.deepEqual(
		srcset.split(',').map((candidate) => candidate.trim().split(/\s+/).at(-1)),
		widths.map((width) => `${width}w`)
	)
	assert.equal(attr(preload, 'imagesrcset'), srcset)
	assert.ok(attr(image, 'sizes'))
	assert.equal(attr(preload, 'imagesizes'), attr(image, 'sizes'))
	assert.equal(html.match(/<head>/g)?.length, 1)
}

export async function testDocs(app, build, csp) {
	const readme = join(app, 'readme-examples')
	await writeExamples(app, 'README.md', readme)
	await mkdir(join(readme, 'src/assets'), { recursive: true })
	await copyFile(
		join(app, 'src/assets/hero.png'),
		join(readme, 'src/assets/coast.png')
	)
	const config = {
		site: 'https://example.com',
		...(csp && { security: { csp: true } })
	}
	async function buildReadme(format) {
		await writeFile(
			join(readme, 'astro.config.mjs'),
			'export default ' + JSON.stringify({ ...config, build: { format } })
		)
		build(readme)
	}
	await buildReadme('directory')
	const output = (project, route) =>
		readFile(join(project, 'dist', route, 'index.html'), 'utf8')
	assert.match(await output(readme, ''), /<title>Field notes<\/title>/)
	const map = await output(readme, 'map')
	assert.match(map, /<title>Trail map<\/title>/)
	assert.ok(
		map.includes(
			'name="description" content="Find the coastal walking trails."'
		)
	)
	checkSocialImages(app, map, [
		['og:image', 'https://example.com/site-cover.jpg'],
		['og:image:alt', 'Field notes cover']
	])
	const coast = await output(readme, 'coast')
	assert.match(coast, /<title>The coastal track \| Field notes<\/title>/)
	assert.match(coast, /href="\/favicon\.svg"/)
	checkSocialImages(app, coast, [
		['og:image', 'https://example.com/cape.jpg'],
		['og:image:alt', 'Cape Schanck']
	])
	for (const [html, title] of [
		[map, 'Trail map'],
		[coast, 'Walk the coast at Cape Schanck']
	]) {
		assert.deepEqual(
			openGraphProperties(app, html).filter(
				([property]) => property === 'og:title'
			),
			[['og:title', title]]
		)
	}
	checkHero(await output(readme, 'hero'), [480, 960])
	assert.match(
		await output(readme, 'prepared'),
		/<script src="\/app\.js" defer>/
	)
	await buildReadme('file')
	for (const [route, page] of [
		['map', map],
		['coast', coast],
		['map', await readFile(join(readme, 'dist/map.html'), 'utf8')],
		['coast', await readFile(join(readme, 'dist/coast.html'), 'utf8')]
	]) {
		const expected = 'https://example.com/' + route
		const canonicalLinks = headNodes(app, page).filter(
			(node) =>
				node.tagName === 'link' &&
				node.attrs.some(
					({ name, value }) => name === 'rel' && value === 'canonical'
				)
		)
		assert.deepEqual(
			canonicalLinks.map(
				(link) => link.attrs.find(({ name }) => name === 'href')?.value
			),
			[expected]
		)
		assert.deepEqual(
			openGraphProperties(app, page).filter(
				([property]) => property === 'og:url'
			),
			[['og:url', expected]]
		)
	}
	if (csp) {
		const guide = join(app, 'csp-examples')
		await writeExamples(app, 'docs/csp.md', guide)
		build(guide)
		const story = await output(guide, 'story')
		assert.match(story, /<title>Story<\/title>/)
		assert.match(story, /<script src="\/story\.js" defer>/)
		const style = 'main { color: navy; }'
		const policy = story.match(
			/<meta http-equiv="content-security-policy" content="([^"]+)"/i
		)
		assert.ok(policy && policy.index < story.indexOf(`<style>${style}</style>`))
		const hash = createHash('sha256').update(style).digest('base64')
		assert.ok(
			policy[1]
				.match(/(?:^|;\s*)style-src ([^;]*)/)?.[1]
				.includes(`'sha256-${hash}'`)
		)
	}
}
