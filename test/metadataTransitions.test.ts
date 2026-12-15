import { parse, type DefaultTreeAdapterMap } from 'parse5'
import { describe, expect, it } from 'vitest'
import {
	createSeoHead,
	renderHead,
	validateHeadItems,
	type HeadItems,
	type MetaItem
} from '../src/main'

function metadata(head: HeadItems | HeadItems[]): Record<string, string>[] {
	function visit(
		node: DefaultTreeAdapterMap['node']
	): Record<string, string>[] {
		const attrs =
			'attrs' in node
				? Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
				: {}
		return [
			...('tagName' in node &&
			node.tagName === 'meta' &&
			!('charset' in attrs) &&
			attrs.name !== 'viewport'
				? [attrs]
				: []),
			...('childNodes' in node ? node.childNodes.flatMap(visit) : [])
		]
	}
	return visit(parse(renderHead(head)))
}

const image = (content: string, key?: string): MetaItem => ({
	property: 'og:image',
	content,
	...(key ? { key } : {})
})
const alt = (content: string): MetaItem => ({
	property: 'og:image:alt',
	content
})

describe('Twitter image overrides', () => {
	const layout = createSeoHead({
		title: 'Layout',
		site: 'https://example.com',
		twitter: { image: '/cover.jpg', imageAlt: 'Layout cover' }
	})
	const page = createSeoHead({
		title: 'Page',
		twitter: { image: 'https://example.com/page.jpg' }
	})
	const alts = (...sources: HeadItems[]) =>
		metadata(sources).filter(
			(item) => item.name?.toLowerCase() === 'twitter:image:alt'
		)
	const caption = { name: 'twitter:image:alt', content: 'Page cover' }

	it('drops the old caption on a new URL, with or without Open Graph images', () => {
		const extra = { meta: [image('/keep.jpg'), alt('Keep this')] }
		expect(alts(layout, page)).toEqual([])
		expect(alts(layout, extra, page)).toEqual([])
		expect(metadata([layout, extra, page])).toEqual(
			expect.arrayContaining([
				...extra.meta,
				{ name: 'twitter:image', content: 'https://example.com/page.jpg' }
			])
		)
	})

	it('retains the caption for the same URL and accepts caption-only overrides', () => {
		const same = {
			meta: [
				{ name: 'TWITTER:image', content: 'https://example.com/cover.jpg' }
			]
		}
		const change = createSeoHead({
			title: 'Page',
			twitter: { imageAlt: caption.content }
		})
		expect(alts(layout, same)).toEqual(alts(layout))
		expect(alts(layout, change, same)).toEqual([caption])
		expect(alts(layout, page, change)).toEqual([caption])
	})

	it('keeps explicit keys, media variants and a new caption listed before its image', () => {
		const keyed = { ...caption, key: 'fixed', content: 'Explicit' }
		const print = { ...caption, media: 'print', content: 'Print cover' }
		const extra = { meta: [keyed, print] }
		expect(alts(layout, extra, page)).toEqual([
			{ name: caption.name, content: 'Explicit' },
			print
		])
		const image = { name: 'twitter:image', content: '/page.jpg' }
		expect(alts(layout, { meta: [{ ...image, key: 'other' }] })).toEqual(
			alts(layout)
		)
		expect(alts(layout, extra, { meta: [caption, image] })).toEqual([
			caption,
			{ name: caption.name, content: 'Explicit' },
			print
		])
	})

	it('clears a generated caption when raw metadata replaces the helper image', () => {
		const head = createSeoHead({
			title: 'Page',
			twitter: { image: '/cover.jpg', imageAlt: 'Layout cover' },
			meta: [{ name: 'twitter:image', content: '/replacement.jpg' }]
		})
		expect(alts(head)).toEqual([])
	})
})

describe('Open Graph image composition', () => {
	const layout = createSeoHead({
		title: 'Layout',
		openGraph: {
			image: [
				{ url: '/a.jpg', alt: 'Layout A', width: 1200, height: 630 },
				{ url: '/b.jpg', alt: 'Layout B' }
			]
		}
	})
	const images = (head: HeadItems | HeadItems[]) =>
		metadata(head).filter(({ property }) => property?.startsWith('og:image'))

	it('replaces the whole inherited list, even when an image URL matches', () => {
		const page = createSeoHead({
			title: 'Page',
			openGraph: { image: { url: '/a.jpg', alt: 'Page A' } }
		})
		const serialized = JSON.parse(JSON.stringify([layout, page])) as HeadItems[]
		expect(images(serialized)).toEqual([image('/a.jpg'), alt('Page A')])
	})

	it('preserves multiplicity, page ordering and the fields of each occurrence', () => {
		const page = createSeoHead({
			title: 'Page',
			openGraph: {
				image: [
					{ url: '/b.jpg', alt: 'First B' },
					{ url: '/a.jpg', width: 400 },
					{ url: '/b.jpg', height: 300 }
				]
			}
		})
		expect(images([layout, page])).toEqual([
			image('/b.jpg'),
			alt('First B'),
			image('/a.jpg'),
			{ property: 'og:image:width', content: '400' },
			image('/b.jpg'),
			{ property: 'og:image:height', content: '300' }
		])
	})

	it('inherits omitted and empty gallery inputs', () => {
		const omitted = createSeoHead({
			title: 'Page',
			openGraph: { type: 'article' }
		})
		const empty = createSeoHead({ title: 'Page', openGraph: { image: [] } })
		expect(images([layout, omitted, empty])).toEqual(images(layout))
	})

	it.each([undefined, 'https://site.example/articles/'])(
		'skips blank helper URLs before resolving images against %s',
		(site) => {
			for (const input of [
				'',
				'  ',
				{ url: '', alt: 'No image' },
				{ url: '\t', width: 20 },
				['', { url: '  ', alt: 'No gallery' }]
			]) {
				const page = createSeoHead({
					title: 'Empty',
					site,
					openGraph: { image: input }
				})
				expect(images([layout, page])).toEqual(images(layout))
			}
			const page = createSeoHead({
				title: 'Mixed',
				site,
				openGraph: {
					image: [
						'',
						{ url: 'first.jpg', alt: 'First' },
						{ url: '  ', alt: 'No image', width: 300 },
						new URL('https://cdn.example/second.jpg'),
						'\n'
					]
				}
			})
			expect(images([layout, page])).toEqual([
				image(site ? site + 'first.jpg' : 'first.jpg'),
				alt('First'),
				image('https://cdn.example/second.jpg')
			])
		}
	)

	it('preserves explicitly supplied blank raw image metadata for validation', () => {
		const page = createSeoHead({
			title: 'Page',
			site: 'https://site.example',
			openGraph: { image: '/cover.jpg' },
			meta: [image('')]
		})
		expect(images([layout, page])).toEqual([image('')])
		expect(
			validateHeadItems([layout, page], { requireOpenGraphImage: true })
		).toContainEqual(
			expect.objectContaining({
				code: 'missing-og-required',
				path: 'meta[property="og:image"]'
			})
		)
	})

	it('accepts raw image lists both inside the helper and between layers', () => {
		const raw = {
			meta: [
				{ property: 'og:image:url', content: '/raw.jpg' },
				alt('First'),
				image('/second.jpg'),
				{
					property: 'og:image:secure_url',
					content: 'https://example.com/secure.jpg'
				}
			]
		}
		const inside = createSeoHead({
			title: 'Page',
			openGraph: { image: { url: '/generated.jpg', alt: 'Generated' } },
			meta: raw.meta
		})
		expect(images(inside)).toEqual(raw.meta)
		expect(images([layout, raw])).toEqual(raw.meta)
		expect(images([raw, layout])).toEqual(images(layout))
	})

	it('extends the current image and emits its fields adjacent to its root', () => {
		const description = { name: 'description', content: 'Always visible' }
		const first = {
			title: 'Page',
			meta: [
				image('/a.jpg'),
				alt('First'),
				image('/b.jpg'),
				description,
				alt('Original')
			]
		}
		const second = {
			meta: [alt('Second'), { property: 'og:image:width', content: 500 }]
		}
		expect(metadata([first, second])).toEqual([
			image('/a.jpg'),
			alt('First'),
			image('/b.jpg'),
			alt('Second'),
			{ property: 'og:image:width', content: '500' },
			description
		])
	})

	it('replaces exactly one named group even when the URL is unchanged', () => {
		const first = {
			title: 'Page',
			meta: [
				image('/same.jpg', 'hero'),
				alt('Old'),
				image('/same.jpg'),
				alt('Second')
			]
		}
		const second = {
			meta: [
				image('/same.jpg', 'hero'),
				{ property: 'og:image:type', content: 'image/jpeg' }
			]
		}
		expect(images([first, second])).toEqual([
			image('/same.jpg'),
			{ property: 'og:image:type', content: 'image/jpeg' },
			image('/same.jpg'),
			alt('Second')
		])
	})

	it('moves a named field between image groups and cleans up its former root', () => {
		const previous = {
			title: 'Page',
			meta: [
				image('/old.jpg', 'root'),
				{ ...alt('Old'), key: 'caption' },
				image('/keep.jpg')
			]
		}
		const move = { meta: [{ ...alt('Moved'), key: 'caption' }] }
		expect(images([previous, move])).toEqual([
			image('/old.jpg'),
			image('/keep.jpg'),
			alt('Moved')
		])
		const replace = {
			meta: [
				{ key: 'root', property: 'og:image:width', content: 600 },
				{ key: 'caption', name: 'description', content: 'Page description' }
			]
		}
		expect(metadata([previous, move, replace])).toEqual([
			image('/keep.jpg'),
			{ property: 'og:image:width', content: '600' },
			{ name: 'description', content: 'Page description' }
		])
	})

	it('requires exact image root spellings and preserves case-sensitive vocabulary terms', () => {
		const raw = [
			'og:Image',
			'OG:image',
			'og:Image:url',
			'og:image:URL',
			'custom:Photo',
			'custom:photo'
		].map((property) => ({ property, content: '/raw.jpg' }))
		const head = createSeoHead({
			title: 'Page',
			description: 'Page description',
			canonical: 'https://example.com',
			openGraph: { type: 'website' },
			meta: raw
		})
		const issues = validateHeadItems(head, { requireOpenGraphImage: true })
		expect(issues).toEqual([
			expect.objectContaining({
				code: 'missing-og-required',
				path: 'meta[property="og:image"]'
			})
		])
		const merged = metadata([layout, head])
		expect(merged.filter(({ property }) => property === 'og:image')).toEqual([
			image('/a.jpg'),
			image('/b.jpg')
		])
		for (const entry of raw) expect(merged).toContainEqual(entry)
	})

	it('recognizes og:image:url for both image validation checks', () => {
		const head = createSeoHead({
			title: 'Alias',
			description: 'Page with an image alias',
			canonical: 'https://example.com',
			openGraph: { type: 'website' },
			meta: [
				{ property: 'og:image:url', content: 'https://example.com/image.jpg' }
			]
		})
		expect(validateHeadItems(head, { requireOpenGraphImage: true })).toEqual([])
		head.meta!.at(-1)!.content = '/image.jpg'
		expect(validateHeadItems(head).map(({ code }) => code)).toContain(
			'relative-og-image'
		)
	})
})

describe('image-list replacement after explicit metadata overrides', () => {
	for (const splitSources of [false, true]) {
		it.each(['root', 'property'])(
			`does not revive metadata replaced by an image %s (split sources: ${splitSources})`,
			(kind) => {
				const previous: MetaItem[] = [
					{ key: 'shared', name: 'robots', content: 'noindex' },
					{ name: 'description', content: 'Keep description' }
				]
				const replacement =
					kind === 'root'
						? [image('/old.jpg', 'shared'), alt('Old image')]
						: [image('/old.jpg'), { ...alt('Old image'), key: 'shared' }]
				const sources: HeadItems[] = [
					{
						title: 'Page',
						meta: splitSources ? previous : [...previous, ...replacement]
					},
					...(splitSources ? [{ meta: replacement }] : []),
					{ meta: [image('/new.jpg')] }
				]
				expect(metadata(sources)).toEqual([
					{ name: 'description', content: 'Keep description' },
					{ property: 'og:image', content: '/new.jpg' }
				])
				expect(
					validateHeadItems([
						...sources,
						{ link: [{ rel: 'canonical', href: 'https://site.example/page' }] }
					])
				).not.toContainEqual(
					expect.objectContaining({ code: 'canonical-with-noindex' })
				)
			}
		)
	}

	it('keeps ordinary metadata that superseded an image', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [image('/old.jpg', 'shared'), alt('Remove with old image')]
				},
				{
					meta: [{ key: 'shared', name: 'description', content: 'Replacement' }]
				},
				{ meta: [image('/new.jpg')] }
			])
		).toEqual([
			{ name: 'description', content: 'Replacement' },
			{ property: 'og:image', content: '/new.jpg' }
		])
	})

	it('does not revive any earlier value after repeated key transitions', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [{ key: 'shared', name: 'robots', content: 'noindex' }]
				},
				{ meta: [image('/old.jpg', 'shared')] },
				{
					meta: [
						{ key: 'shared', name: 'description', content: 'Also superseded' }
					]
				},
				{ meta: [image('/newer.jpg', 'shared')] },
				{ meta: [image('/latest.jpg')] }
			])
		).toEqual([{ property: 'og:image', content: '/latest.jpg' }])
	})
})

describe('structured properties after image-root eviction', () => {
	it.each(['og:image:alt', 'og:image:width'])(
		'overrides the surviving image property %s',
		(property) => {
			const originalA = property === 'og:image:width' ? '800' : 'Original A'
			const originalB = property === 'og:image:width' ? '1200' : 'Original B'
			const updated = property === 'og:image:width' ? '600' : 'Updated A'
			expect(
				metadata([
					{
						title: 'Page',
						meta: [
							image('/a.jpg'),
							{ property, content: originalA },
							image('/b.jpg', 'secondary'),
							{ property, content: originalB }
						]
					},
					{
						meta: [
							{ key: 'secondary', name: 'description', content: 'Replacement' }
						]
					},
					{ meta: [{ property, content: updated }] }
				])
			).toEqual([
				{ property: 'og:image', content: '/a.jpg' },
				{ property, content: updated },
				{ name: 'description', content: 'Replacement' }
			])
		}
	)

	it('keeps the current image when another root is removed', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [
						image('/a.jpg', 'first'),
						alt('Original A'),
						image('/b.jpg'),
						alt('Original B')
					]
				},
				{
					meta: [{ key: 'first', name: 'description', content: 'Replacement' }]
				},
				{ meta: [alt('Updated B')] }
			])
		).toEqual([
			{ name: 'description', content: 'Replacement' },
			{ property: 'og:image', content: '/b.jpg' },
			{ property: 'og:image:alt', content: 'Updated B' }
		])
	})

	it('restores the final surviving image after an upsert in an earlier output slot', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [
						image('/a.jpg', 'first'),
						alt('Original A'),
						image('/b.jpg', 'last'),
						alt('Original B')
					]
				},
				{ meta: [image('/a-new.jpg', 'first'), alt('New A')] },
				{
					meta: [{ key: 'first', name: 'description', content: 'Replacement' }]
				},
				{ meta: [alt('Updated B')] }
			])
		).toEqual([
			{ name: 'description', content: 'Replacement' },
			{ property: 'og:image', content: '/b.jpg' },
			{ property: 'og:image:alt', content: 'Updated B' }
		])
	})

	it('skips empty and ordinary groups after consecutive image evictions', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [
						image('/a.jpg'),
						alt('Original A'),
						image('/b.jpg', 'middle'),
						alt('Original B'),
						image('/c.jpg', 'last'),
						alt('Original C')
					]
				},
				{ meta: [{ key: 'last', name: 'theme-color', content: 'red' }] },
				{
					meta: [{ key: 'middle', name: 'description', content: 'Replacement' }]
				},
				{ meta: [alt('Updated A')] }
			])
		).toEqual([
			{ property: 'og:image', content: '/a.jpg' },
			{ property: 'og:image:alt', content: 'Updated A' },
			{ name: 'description', content: 'Replacement' },
			{ name: 'theme-color', content: 'red' }
		])
	})

	it('attaches later properties to a replacement root rather than its fallback', () => {
		expect(
			metadata([
				{
					title: 'Page',
					meta: [
						image('/a.jpg'),
						alt('Original A'),
						image('/b.jpg', 'secondary'),
						alt('Original B')
					]
				},
				{ meta: [image('/b-new.jpg', 'secondary'), alt('Updated B')] },
				{ meta: [{ property: 'og:image:width', content: 600 }] }
			])
		).toEqual([
			{ property: 'og:image', content: '/a.jpg' },
			{ property: 'og:image:alt', content: 'Original A' },
			{ property: 'og:image', content: '/b-new.jpg' },
			{ property: 'og:image:alt', content: 'Updated B' },
			{ property: 'og:image:width', content: '600' }
		])
	})

	it.each([
		{ shared: false, replaceAttached: false },
		{ shared: true, replaceAttached: false },
		{ shared: true, replaceAttached: true }
	])(
		'retains orphan deduplication after cleanup %j',
		({ shared, replaceAttached }) => {
			const orphan = alt('Old orphan')
			const sources: HeadItems[] = [
				{
					title: 'Page',
					meta: [
						orphan,
						image('/old.jpg', 'removed'),
						shared ? orphan : { ...orphan },
						...(replaceAttached ? [alt('Replacement attached value')] : [])
					]
				},
				{
					meta: [
						{ key: 'removed', name: 'description', content: 'Replacement' }
					]
				},
				{ meta: [alt('Updated orphan')] }
			]
			const before = JSON.stringify(sources)
			for (const source of sources) {
				for (const item of source.meta || []) Object.freeze(item)
				Object.freeze(source.meta)
				Object.freeze(source)
			}
			Object.freeze(sources)
			expect(metadata(sources)).toEqual([
				{ property: 'og:image:alt', content: 'Updated orphan' },
				{ name: 'description', content: 'Replacement' }
			])
			expect(JSON.stringify(sources)).toBe(before)
		}
	)
})
