type CspHash = `sha256-${string}`

export type CspContext = {
	url: URL
	generator?: string
	csp?: {
		insertScriptHash(hash: CspHash): void
		insertStyleHash(hash: CspHash): void
		insertScriptResource(resource: string): void
		insertStyleResource(resource: string): void
	}
}

type ResourceKind = 'script' | 'style'

function resolveUrl(value: string, base: URL): URL | undefined {
	try {
		return new URL(value, base)
	} catch {
		return undefined
	}
}

/** Collect only when Astro CSP is enabled. Each instance belongs to one render. */
export function collectCsp(documentUrl: URL) {
	let base = documentUrl
	let hasBase = false
	const sources = { script: new Set<string>(), style: new Set<string>() }
	const inline = { script: new Set<string>(), style: new Set<string>() }

	return {
		setBase(href: string) {
			if (hasBase) return
			hasBase = true
			const candidate = resolveUrl(href, documentUrl)
			if (
				candidate &&
				candidate.protocol !== 'data:' &&
				candidate.protocol !== 'javascript:'
			)
				base = candidate
		},
		addSource(kind: ResourceKind, value: string) {
			if (!value.trim()) return
			const url = resolveUrl(value, base)
			if (!url) return
			if (url.protocol === 'http:' || url.protocol === 'https:') {
				sources[kind].add(
					url.origin === documentUrl.origin ? "'self'" : url.origin
				)
			} else if (url.protocol === 'data:' || url.protocol === 'blob:') {
				sources[kind].add(url.protocol)
			}
		},
		addInline(kind: ResourceKind, content: string) {
			// HTML input preprocessing normalizes line endings before CSP sees the text.
			inline[kind].add(content.replace(/\r\n?/g, '\n'))
		},
		async register(csp: NonNullable<CspContext['csp']>) {
			const contents = new Set([...inline.script, ...inline.style])
			const encoder = new TextEncoder()
			const hashes = await Promise.all(
				Array.from(contents, async (content) => {
					const digest = await crypto.subtle.digest(
						'SHA-256',
						encoder.encode(content)
					)
					return [
						content,
						`sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`
					] as const
				})
			)
			for (const [content, hash] of hashes) {
				if (inline.script.has(content)) csp.insertScriptHash(hash)
				if (inline.style.has(content)) csp.insertStyleHash(hash)
			}
			for (const source of sources.script) csp.insertScriptResource(source)
			for (const source of sources.style) csp.insertStyleResource(source)
		}
	}
}
