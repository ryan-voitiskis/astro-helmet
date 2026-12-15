type CspHash = `sha256-${string}`

type CspRuntime = {
	insertScriptHash(hash: CspHash): void
	insertStyleHash(hash: CspHash): void
	insertScriptResource(resource: string): void
	insertStyleResource(resource: string): void
}

export type CspContext = {
	url: URL
	generator?: string
	csp?: CspRuntime | undefined
}

type ResourceKind = 'script' | 'style'

// A scheme-relative reference has a host even when standalone validation has
// no document URL. A path alone cannot establish an origin in that case.
export function resolveResourceUrl(value: string, base?: URL): URL | undefined {
	if (base) return new URL(value, base)
	if (value.startsWith('//')) return new URL('https:' + value)
	if (/^[a-z][a-z\d+.-]*:/i.test(value)) return new URL(value)
	return undefined
}

export function resolveBaseUrl(
	value: string,
	documentUrl?: URL
): URL | undefined {
	const url = resolveResourceUrl(value, documentUrl)
	if (url?.protocol === 'data:' || url?.protocol === 'javascript:')
		throw new TypeError('Unsupported base URL')
	return url
}

/** Collect only when Astro CSP is enabled. Each instance belongs to one render. */
export function collectCsp(documentUrl: URL, externalBase?: string | URL) {
	let base = documentUrl
	let hasBase = false
	const sources = { script: new Set<string>(), style: new Set<string>() }
	const inline = { script: new Set<string>(), style: new Set<string>() }

	const collector = {
		setBase(href: string) {
			if (hasBase) return
			hasBase = true
			try {
				base = resolveBaseUrl(href, documentUrl) ?? documentUrl
			} catch {
				// An unusable first base falls back to the document URL.
			}
		},
		addSource(kind: ResourceKind, value: string) {
			if (!value.trim()) return
			let url: URL
			try {
				url = new URL(value, base)
			} catch {
				return
			}
			if (url.protocol === 'http:' || url.protocol === 'https:') {
				sources[kind].add(
					url.origin === documentUrl.origin ? "'self'" : url.origin
				)
			} else if (url.protocol === 'data:' || url.protocol === 'blob:') {
				sources[kind].add(url.protocol)
			}
		},
		addInline(kind: ResourceKind, content: string) {
			inline[kind].add(content)
		},
		async register(csp: CspRuntime) {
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
	if (externalBase !== undefined) collector.setBase(String(externalBase))
	return collector
}
