import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
	isPreparedHead,
	prepareHead,
	type HeadItems,
	type Tag
} from '../src/main'

function context() {
	return {
		url: new URL('http://site.example/article'),
		csp: {
			insertScriptHash: vi.fn(),
			insertStyleHash: vi.fn(),
			insertScriptResource: vi.fn(),
			insertStyleResource: vi.fn()
		}
	}
}

function hash(content: string) {
	return `sha256-${createHash('sha256').update(content).digest('base64')}`
}

describe('prepareHead', () => {
	it('registers the final tag text and resources after applying the callback', async () => {
		const astro = context()
		const input: HeadItems = {
			title: 'Article',
			style: [{ textContent: '.before {}' }],
			script: [{ src: 'https://old.example/a.js' }, { textContent: 'before()' }]
		}
		const applyPriority = vi.fn((tag: Tag) => ({
			...tag,
			...(tag.src ? { src: '//cdn.example/b.js' } : {}),
			...(tag.textContent !== undefined ? { textContent: 'after()\r\n' } : {}),
			priority: 0
		}))
		const head = await prepareHead(astro, input, {
			applyPriority,
			csp: true,
			validate: false,
			omitHeadTags: true
		})
		expect(applyPriority).toHaveBeenCalledTimes(6)
		expect(applyPriority.mock.calls.every((args) => args.length === 1)).toBe(
			true
		)
		expect(head.omitHeadTags).toBe(true)
		expect(head.html).toContain('<script>after()\n</script>')
		expect(head.html).toContain('<style>after()\n</style>')
		expect(head.html).toContain('<script src="//cdn.example/b.js">')
		expect(astro.csp.insertScriptHash.mock.calls).toEqual([[hash('after()\n')]])
		expect(astro.csp.insertStyleHash.mock.calls).toEqual([[hash('after()\n')]])
		expect(astro.csp.insertScriptResource.mock.calls).toEqual([
			['http://cdn.example']
		])
	})

	it('serializes validated JSON-LD once, including when CSP is enabled', async () => {
		const astro = context()
		const toJSON = vi.fn(() => 'Example')
		const prepared = await prepareHead(
			astro,
			{
				title: 'JSON',
				jsonLd: { '@type': 'Thing', name: { toJSON } }
			},
			{ validate: { requireDescription: false }, csp: true }
		)
		const json =
			'{"@type":"Thing","name":"Example","@context":"https://schema.org"}'
		expect(toJSON).toHaveBeenCalledTimes(1)
		expect(prepared.html).toContain(json)
		expect(astro.csp.insertScriptHash.mock.calls).toEqual([[hash(json)]])
	})

	it('registers the browser text of both raw style and script content', async () => {
		const astro = context()
		const original = '/* A\0B\r\nC\rD\u2028E\u2029F */'
		const normalized = '/* A\uFFFDB\nC\nD\u2028E\u2029F */'
		const head = await prepareHead(
			astro,
			{
				title: 'Text preprocessing',
				style: [{ innerHTML: original }],
				script: [{ textContent: original }]
			},
			{ validate: false, csp: true }
		)
		expect(head.html).toContain(`<style>${normalized}</style>`)
		expect(head.html).toContain(`<script>${normalized}</script>`)
		expect(astro.csp.insertScriptHash.mock.calls).toEqual([[hash(normalized)]])
		expect(astro.csp.insertStyleHash.mock.calls).toEqual([[hash(normalized)]])
	})

	it('resolves and deduplicates sources against the effective base in document order', async () => {
		const astro = context()
		await prepareHead(
			astro,
			{
				title: 'Sources',
				base: [{ href: '//assets.example/dir/' }],
				link: [
					{ rel: 'stylesheet', href: '/local.css', priority: -5 },
					{ rel: 'stylesheet', href: '/theme.css' },
					{ rel: 'preload', as: 'style', href: '../more.css' }
				],
				script: [
					{ src: 'app.js', textContent: 'ignored by external scripts' },
					{ src: 'http://site.example/local.js' },
					{ src: '//[' },
					{ src: 'data:text/javascript,void(0)' },
					{ src: 'blob:https://site.example/id' },
					{ src: 'mailto:person@example.com' }
				]
			},
			{ csp: true, validate: false }
		)
		expect(astro.csp.insertStyleResource.mock.calls).toEqual([
			["'self'"],
			['http://assets.example']
		])
		expect(astro.csp.insertScriptResource.mock.calls).toEqual([
			['http://assets.example'],
			["'self'"],
			['data:'],
			['blob:']
		])
		expect(astro.csp.insertScriptHash).not.toHaveBeenCalled()
	})

	it('skips the unavailable CSP getter on Astro 4', async () => {
		const astro = {
			url: new URL('https://example.org'),
			generator: 'Astro v4.16.19',
			get csp(): never {
				throw new Error('CSP getter was read')
			}
		}
		const { html } = await prepareHead(
			astro,
			{ title: 'Legacy Astro' },
			{ csp: true, validate: false }
		)
		expect(html).toContain('<title>Legacy Astro</title>')
	})

	it.each(['getter', 'method'])(
		'tolerates only the disabled experiment error from Astro 5’s %s',
		async (source) => {
			const astro = context()
			const error = Object.assign(new Error('Feature disabled'), {
				name: 'CspNotEnabled'
			})
			const unavailable = () => {
				throw error
			}
			astro.csp.insertScriptResource.mockImplementation(unavailable)
			const legacy = {
				url: astro.url,
				generator: 'Astro v5.18.2',
				get csp() {
					return source === 'getter' ? unavailable() : astro.csp
				}
			}
			const head = { title: 'Page', script: [{ src: '/app.js' }] }
			const options = { csp: true, validate: false }
			expect((await prepareHead(legacy, head, options)).html).toContain(
				'/app.js'
			)
			error.name = 'AnotherError'
			await expect(prepareHead(legacy, head, options)).rejects.toBe(error)
		}
	)

	it('uses a preceding layout base for both CSP and final SRI diagnostics', async () => {
		const astro = context()
		const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			await prepareHead(
				astro,
				{
					title: 'Base',
					base: [{ href: 'https://ignored.example/' }],
					script: [{ src: 'http://site.example/original.js' }],
					link: [{ rel: 'stylesheet', href: 'http://site.example/local.css' }]
				},
				{
					csp: true,
					baseUrl: '//assets.example/shared/',
					validate: { requireSri: true, requireDescription: false },
					applyPriority: (tag) => ({
						...tag,
						...(tag.src && { src: 'updated.js' }),
						priority: 0
					})
				}
			)
			expect(astro.csp.insertScriptResource.mock.calls).toEqual([
				['http://assets.example']
			])
			expect(astro.csp.insertStyleResource.mock.calls).toEqual([["'self'"]])
			expect(warning.mock.calls).toEqual([
				[expect.stringMatching(/missing-sri.*script\[0\]/)]
			])
		} finally {
			warning.mockRestore()
		}
	})

	it('keeps CSP access opt-in and accepts a context from Astro without CSP', async () => {
		const readCsp = vi.fn(() => undefined)
		const astro = {
			url: new URL('https://example.com'),
			get csp() {
				return readCsp()
			}
		}
		const head = { title: 'Title' }
		const off = await prepareHead(astro, head, { validate: false })
		expect(readCsp).not.toHaveBeenCalled()
		expect(
			await prepareHead(astro, head, { csp: true, validate: false })
		).toEqual(off)
		expect(readCsp).toHaveBeenCalledTimes(1)
	})
	it('returns an immutable prepared value and rejects copies from JSON', async () => {
		const prepared = await prepareHead(
			context(),
			{ title: 'Page' },
			{ validate: false }
		)
		expect(Object.isFrozen(prepared)).toBe(true)
		expect(isPreparedHead(prepared)).toBe(true)
		expect(isPreparedHead(JSON.parse(JSON.stringify(prepared)))).toBe(false)
		expect(isPreparedHead(null)).toBe(false)
	})

	it('reports invalid JSON-LD and commits no partial CSP data', async () => {
		const astro = context()
		const failure = new Error('Fixture serialization failure')
		const toJSON = vi.fn(() => {
			throw failure
		})
		const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			await expect(
				prepareHead(
					astro,
					{
						title: 'Page',
						jsonLd: { '@type': 'Thing', entry: { toJSON } },
						script: [{ src: 'https://cdn.example/app.js' }]
					},
					{ validate: { requireDescription: false }, csp: true }
				)
			).rejects.toBe(failure)
			expect(warning).toHaveBeenCalledWith(
				expect.stringContaining('invalid-json-ld')
			)
			expect(astro.csp.insertScriptResource).not.toHaveBeenCalled()
			expect(toJSON).toHaveBeenCalledTimes(1)
		} finally {
			warning.mockRestore()
		}
	})

	it.each(['//[', 'data:text/plain,example'])(
		'falls back to the document for an unusable base %s',
		async (href) => {
			const astro = context()
			await prepareHead(
				astro,
				{
					title: 'Fallback',
					base: [{ href }],
					script: [{ src: '/relevant.js' }, { src: ' ' }]
				},
				{ csp: true, validate: false }
			)
			expect(astro.csp.insertScriptResource.mock.calls).toEqual([["'self'"]])
		}
	)
})
