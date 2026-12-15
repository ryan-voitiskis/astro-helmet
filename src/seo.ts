import {
	attrEquals,
	deduplicateKeyedItems,
	getExplicitDeduplicationKey,
	hasNonEmptyAttr,
	normaliseAttrValue
} from './attributes.js'
import type {
	BaseItem,
	HeadItems,
	LinkItem,
	MetaItem,
	OpenGraphOptions,
	SeoHeadOptions,
	TwitterOptions
} from './main.js'

export function createSeoHead(options: SeoHeadOptions): HeadItems {
	const title = applyTitleTemplate(options.title, options.titleTemplate)
	const site = normaliseAttrValue(options.site)
	const canonical =
		resolveUrlString(options.canonical, site) ??
		(site ? resolveUrlString(options.path, site) : undefined)

	let meta: MetaItem[] = []
	const link: LinkItem[] = []

	if (options.description)
		meta.push({
			name: 'description',
			content: options.description
		})

	const robots = createRobotsContent(options)
	if (robots) meta.push({ name: 'robots', content: robots })

	if (canonical) link.push({ rel: 'canonical', href: canonical })

	for (const alternate of options.alternates || []) {
		const href = resolveUrlString(alternate.href, site)
		if (!href) continue
		link.push({
			key: `alternate:${alternate.hrefLang}`,
			rel: 'alternate',
			hreflang: alternate.hrefLang,
			href
		})
	}

	const defaults = {
		title,
		description: options.description,
		site,
		url: canonical
	}
	if (options.openGraph)
		meta.push(...createOpenGraphMeta(options.openGraph, defaults))
	if (options.twitter)
		meta.push(...createTwitterMeta(options.twitter, defaults))

	if (options.meta?.some(isUnkeyedImageRoot))
		meta = meta.filter((item) => !isImageProperty(item))
	if (options.meta?.length)
		meta = withoutStaleTwitterAlts([meta, options.meta]).flat()
	link.push(...(options.link || []))

	return {
		title,
		meta,
		link,
		jsonLd: options.jsonLd
	}
}

function applyTitleTemplate(
	title: string,
	template: SeoHeadOptions['titleTemplate']
): string {
	if (!template) return title
	if (typeof template === 'function') return template(title)
	return template.includes('%s')
		? template.replace(/%s/g, () => title)
		: title + template
}

function createRobotsContent(options: SeoHeadOptions): string | undefined {
	const { noindex, nofollow } = options
	const robots =
		options.robots && typeof options.robots === 'object' ? options.robots : {}
	const raw = typeof options.robots === 'string' ? options.robots : undefined
	const hasShortcut = noindex !== undefined || nofollow !== undefined
	if (raw !== undefined && !hasShortcut) return raw

	const index = noindex === undefined ? robots.index : !noindex
	const follow = nofollow === undefined ? robots.follow : !nofollow
	const tokens: string[] = []
	if (index !== undefined) tokens.push(index ? 'index' : 'noindex')
	if (follow !== undefined) tokens.push(follow ? 'follow' : 'nofollow')
	if (robots.noarchive) tokens.push('noarchive')
	if (robots.nosnippet) tokens.push('nosnippet')
	if (robots.noimageindex) tokens.push('noimageindex')
	if (robots.nocache) tokens.push('nocache')
	if (typeof robots.maxSnippet === 'number')
		tokens.push(`max-snippet:${robots.maxSnippet}`)
	if (robots.maxImagePreview)
		tokens.push(`max-image-preview:${robots.maxImagePreview}`)
	if (typeof robots.maxVideoPreview === 'number')
		tokens.push(`max-video-preview:${robots.maxVideoPreview}`)

	const extra = raw ?? robots.extra
	if (extra) {
		let retained = Array.isArray(extra) ? extra : [extra]
		if (hasShortcut) {
			retained = retained
				.flatMap((value) => value.split(','))
				.map((token) => token.trim())
				.flatMap((token) => {
					switch (token.toLowerCase()) {
						case 'none':
							return ['noindex', 'nofollow']
						case 'all':
							return ['index', 'follow']
						default:
							return token ? [token] : []
					}
				})
				.filter((token) => {
					const directive = token.toLowerCase()
					if (directive === 'index' || directive === 'noindex')
						return noindex === undefined
					if (directive === 'follow' || directive === 'nofollow')
						return nofollow === undefined
					return true
				})
		}
		if (raw) tokens.unshift(...retained)
		else tokens.push(...retained)
	}
	return tokens.length ? tokens.join(', ') : undefined
}

const OG_IMAGE_FIELDS = ['alt', 'width', 'height', 'type'] as const

type SocialDefaults = {
	title: string
	description: string | undefined
	site: string
	url: string | undefined
}

function createOpenGraphMeta(
	openGraph: OpenGraphOptions,
	defaults: SocialDefaults
): MetaItem[] {
	const meta: MetaItem[] = [
		{
			property: 'og:title',
			content: openGraph.title || defaults.title
		},
		{
			property: 'og:type',
			content: openGraph.type || 'website'
		}
	]

	const description = openGraph.description || defaults.description
	if (description)
		meta.push({
			property: 'og:description',
			content: description
		})

	const url = resolveUrlString(openGraph.url, defaults.site) ?? defaults.url
	if (url) meta.push({ property: 'og:url', content: url })

	if (openGraph.siteName)
		meta.push({
			property: 'og:site_name',
			content: openGraph.siteName
		})

	if (openGraph.locale)
		meta.push({
			property: 'og:locale',
			content: openGraph.locale
		})

	const images = Array.isArray(openGraph.image)
		? openGraph.image
		: openGraph.image
			? [openGraph.image]
			: []
	for (const image of images) {
		const item =
			typeof image === 'string' || image instanceof URL ? { url: image } : image
		const imageUrl = resolveUrlString(item.url, defaults.site)
		if (!imageUrl) continue
		meta.push({ property: 'og:image', content: imageUrl })
		for (const field of OG_IMAGE_FIELDS) {
			const content = item[field]
			if (!content) continue
			meta.push({
				property: `og:image:${field}`,
				content
			})
		}
	}

	return meta
}

function createTwitterMeta(
	twitter: TwitterOptions,
	defaults: SocialDefaults
): MetaItem[] {
	const image = resolveUrlString(twitter.image, defaults.site)
	const meta: MetaItem[] = [
		{
			name: 'twitter:card',
			content: twitter.card || (image ? 'summary_large_image' : 'summary')
		},
		{
			name: 'twitter:title',
			content: twitter.title || defaults.title
		}
	]

	const description = twitter.description || defaults.description
	if (description)
		meta.push({
			name: 'twitter:description',
			content: description
		})

	if (image) meta.push({ name: 'twitter:image', content: image })

	if (twitter.imageAlt && (image || twitter.image === undefined))
		meta.push({
			name: 'twitter:image:alt',
			content: twitter.imageAlt
		})

	if (twitter.site)
		meta.push({
			name: 'twitter:site',
			content: twitter.site
		})

	if (twitter.creator)
		meta.push({
			name: 'twitter:creator',
			content: twitter.creator
		})

	return meta
}

function resolveUrlString(
	value: string | URL | undefined,
	baseUrl: string
): string | undefined {
	// An empty reference would otherwise resolve to the site URL.
	const url = normaliseAttrValue(value)
	if (!url) return undefined
	if (!baseUrl) return url
	try {
		return new URL(url, baseUrl).toString()
	} catch {
		return url
	}
}

export function canonicalOgProperty(meta: BaseItem): string {
	const property = normaliseAttrValue(meta.property)
	return property === 'og:image:url' ? 'og:image' : property
}

function isImageRoot(meta: BaseItem): boolean {
	return canonicalOgProperty(meta) === 'og:image'
}

function isImageProperty(meta: BaseItem): boolean {
	const property = normaliseAttrValue(meta.property)
	return property === 'og:image' || property.startsWith('og:image:')
}

function isUnkeyedImageRoot(meta: BaseItem): boolean {
	return isImageRoot(meta) && !getExplicitDeduplicationKey(meta)
}

function isUnkeyedName(meta: BaseItem, name: string): boolean {
	return (
		attrEquals(meta.name, name) &&
		!hasNonEmptyAttr(meta, 'property') &&
		!getExplicitDeduplicationKey(meta)
	)
}

function withoutStaleTwitterAlts(sources: BaseItem[][]): BaseItem[][] {
	if (sources.length < 2) return sources
	const images = new Map<string, string>()
	const stale = new Set<string>()
	for (const source of sources) {
		for (const meta of source) {
			if (!isUnkeyedName(meta, 'twitter:image')) continue
			const media = normaliseAttrValue(meta.media)
			const url = normaliseAttrValue(meta.content)
			if (images.has(media) && images.get(media) !== url) stale.add(media)
			images.set(media, url)
		}
		// A replacement alt can precede its image and keeps the original slot.
		if (!stale.size) continue
		for (const meta of source) {
			if (isUnkeyedName(meta, 'twitter:image:alt'))
				stale.delete(normaliseAttrValue(meta.media))
		}
	}

	if (!stale.size) return sources
	return sources.map((source) =>
		source.filter(
			(meta) =>
				!isUnkeyedName(meta, 'twitter:image:alt') ||
				!stale.has(normaliseAttrValue(meta.media))
		)
	)
}

export function deduplicateMetaItems(sources: BaseItem[][]): BaseItem[] {
	sources = withoutStaleTwitterAlts(sources)
	if (!sources.some((source) => source.some(isImageProperty))) {
		const meta =
			sources.length === 1 && sources[0] ? sources[0] : sources.flat()
		return deduplicateKeyedItems(meta, getMetaDeduplicationKey)
	}

	// Each group keeps its original position. Setting a field again replaces it
	// in place, even when different images share the same field name.
	type Group = Map<string | undefined, BaseItem>
	let groups: Group[] = []
	const byKey = new Map<string, Group>()
	let imageGroup: Group | undefined

	function clear(group: Group) {
		for (const key of group.keys()) {
			if (key && byKey.get(key) === group) byKey.delete(key)
		}
		group.clear()
		if (imageGroup !== group) return
		// Later fields extend the last image that survived the replacement.
		imageGroup = undefined
		for (let i = groups.length - 1; i >= 0; i--) {
			const candidate = groups[i]
			const first = candidate?.values().next().value
			if (first && isImageRoot(first)) {
				imageGroup = candidate
				break
			}
		}
	}

	for (const source of sources) {
		// A new unkeyed list replaces inherited images, including their fields.
		if (groups.length && source.some(isUnkeyedImageRoot)) {
			imageGroup = undefined
			groups = groups.filter((group) => {
				const first = group.values().next().value
				if (first && !isImageProperty(first)) return true
				clear(group)
				return false
			})
		}
		for (const meta of source) {
			const property = canonicalOgProperty(meta)
			const root = property === 'og:image'
			const structured = property.startsWith('og:image:')
			let target = structured ? imageGroup : undefined
			// Implicit field keys are local to an image. Explicit keys are global.
			const key =
				root || target
					? getExplicitDeduplicationKey(meta)
					: getMetaDeduplicationKey(meta)
			const existing = key ? byKey.get(key) : undefined
			const previous = existing?.get(key)
			if (existing && previous) {
				if (isImageRoot(previous)) {
					clear(existing)
					target = structured ? imageGroup : existing
				} else if (target === existing || (!target && existing.size === 1)) {
					target = existing
				} else {
					// A keyed field moving to another image must follow its new root.
					existing.delete(key)
				}
			}
			if (!target) {
				target = new Map()
				groups.push(target)
			}
			const localKey = structured && !key ? getMetaDeduplicationKey(meta) : key
			target.set(localKey, meta)
			if (root) imageGroup = target
			if (key) byKey.set(key, target)
		}
	}
	return groups.flatMap((group) => [...group.values()])
}

function getMetaDeduplicationKey(meta: BaseItem): string | undefined {
	const explicitKey = getExplicitDeduplicationKey(meta)
	if (explicitKey) return explicitKey

	const media = normaliseAttrValue(meta.media)
	const property = normaliseAttrValue(meta.property)
	if (property) return `property:${property}:${media}`
	const name = normaliseAttrValue(meta.name)
	if (name) return `name:${name.toLowerCase()}:${media}`
	const httpEquiv = normaliseAttrValue(meta['http-equiv'])
	if (httpEquiv) return `http-equiv:${httpEquiv.toLowerCase()}:${media}`
	if (hasNonEmptyAttr(meta, 'charset')) return `charset::${media}`
	return undefined
}
