import { collectCsp, type CspContext } from './csp.js'

const DEFAULT_CHARSET = { charset: 'UTF-8' }
const DEFAULT_VIEWPORT = {
	name: 'viewport',
	content: 'width=device-width, initial-scale=1'
}

const VALID_PRELOAD_AS_VALUES = new Set([
	'fetch',
	'font',
	'image',
	'script',
	'style',
	'track'
])

const VALID_MODULE_PRELOAD_AS_VALUES = new Set([
	'audioworklet',
	'json',
	'paintworklet',
	'script',
	'serviceworker',
	'sharedworker',
	'style',
	'text',
	'worker'
])

const SCRIPT_LIKE_MODULE_PRELOAD_AS_VALUES = new Set([
	'audioworklet',
	'paintworklet',
	'script',
	'serviceworker',
	'sharedworker',
	'worker'
])

type TagName =
	'title' | 'base' | 'meta' | 'link' | 'style' | 'script' | 'noscript'

type ItemOptions = {
	key?: string
	priority?: number
}

type CustomAttributes = {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	[key: string]: any
}

type BaseItem = ItemOptions & CustomAttributes

type ContentAttributes = {
	innerHTML?: string
	textContent?: string
}

type ContentItem = BaseItem & ContentAttributes

export type HelmetOptions = {
	omitHeadTags?: boolean
	applyPriority?: (tag: Tag) => Tag & { priority: number }
	csp?: boolean
	validate?: boolean | HeadValidationOptions
}

export type CrossOrigin = 'anonymous' | 'use-credentials' | ''

export type FetchPriority = 'high' | 'low' | 'auto'

export type ModulePreloadAs =
	| 'audioworklet'
	| 'json'
	| 'paintworklet'
	| 'script'
	| 'serviceworker'
	| 'sharedworker'
	| 'style'
	| 'text'
	| 'worker'

export type PreloadAs =
	'fetch' | 'font' | 'image' | 'script' | 'style' | 'track'

export type ReferrerPolicy =
	| 'no-referrer'
	| 'no-referrer-when-downgrade'
	| 'origin'
	| 'origin-when-cross-origin'
	| 'same-origin'
	| 'strict-origin'
	| 'strict-origin-when-cross-origin'
	| 'unsafe-url'

export type MetaItem = BaseItem & {
	name?: string
	property?: string
	content?: string | number | boolean
	charset?: string
	'http-equiv'?: string
	media?: string
}

type LinkAttributes = ItemOptions & {
	rel?: string
	href?: string | URL
	as?: string
	type?: string
	crossorigin?: CrossOrigin
	integrity?: string
	media?: string
	fetchpriority?: FetchPriority
	referrerpolicy?: ReferrerPolicy
	imagesrcset?: string
	imagesizes?: string
}

export type LinkItem = BaseItem & LinkAttributes

type ScriptAttributes = ItemOptions &
	ContentAttributes & {
		src?: string | URL
		type?: string
		async?: boolean
		defer?: boolean
		crossorigin?: CrossOrigin
		integrity?: string
		nonce?: string
		referrerpolicy?: ReferrerPolicy
		fetchpriority?: FetchPriority
	}

export type ScriptItem = BaseItem & ScriptAttributes

export type StyleItem = ContentItem & {
	media?: string
	nonce?: string
}

export type NoscriptItem = ContentItem

export type HeadValidationSeverity = 'warning' | 'error'

export type HeadValidationCode =
	| 'missing-title'
	| 'missing-description'
	| 'relative-canonical'
	| 'canonical-with-noindex'
	| 'invalid-url'
	| 'missing-preload-source'
	| 'invalid-preload-as'
	| 'missing-preload-as'
	| 'responsive-image-missing-sizes'
	| 'responsive-image-missing-1x'
	| 'font-preload-missing-crossorigin'
	| 'invalid-modulepreload-as'
	| 'preconnect-missing-href'
	| 'dns-prefetch-missing-href'
	| 'sri-missing-crossorigin'
	| 'missing-sri'
	| 'unsafe-inner-html'
	| 'unsafe-script-text'
	| 'unsafe-event-attribute'
	| 'missing-og-required'
	| 'relative-og-url'
	| 'relative-og-image'
	| 'relative-twitter-image'
	| 'invalid-json-ld'

export type HeadValidationIssue = {
	code: HeadValidationCode
	severity: HeadValidationSeverity
	message: string
	tagName?: TagName | 'jsonLd' | 'title'
	path?: string
}

export type HeadValidationOptions = {
	baseUrl?: string | URL
	requireDescription?: boolean
	requireOpenGraphImage?: boolean
	requireSri?: boolean
	warnOnInnerHTML?: boolean
	warnOnEventAttributes?: boolean
}

// Omit from the known attributes before allowing arbitrary HTML attributes.
// The optional never fields keep positional and helper-owned values unambiguous.
type HelperOptions<Attributes, Fixed extends keyof Attributes> = Omit<
	Attributes,
	Fixed
> & { [K in Fixed]?: never } & CustomAttributes

export type ResourceHintOptions = HelperOptions<
	LinkAttributes,
	'rel' | 'href' | 'as'
>

export type PreloadOptions = HelperOptions<LinkAttributes, 'rel' | 'href'> & {
	as: PreloadAs
}

export type ModulePreloadOptions = HelperOptions<
	LinkAttributes,
	'rel' | 'href'
> & {
	as?: ModulePreloadAs
}

export type PreloadFontOptions = HelperOptions<
	Omit<LinkAttributes, 'crossorigin'>,
	'rel' | 'href' | 'as'
> & {
	crossorigin?: CrossOrigin | false
}

export type PreloadImageOptions = ResourceHintOptions

export type ResponsivePreloadImageOptions = HelperOptions<
	LinkAttributes,
	'rel' | 'as'
> & {
	imagesrcset: string
}

export type StylesheetOptions = HelperOptions<LinkAttributes, 'rel' | 'href'>

export type ExternalScriptOptions = HelperOptions<ScriptAttributes, 'src'>

export type RobotsOptions = {
	index?: boolean
	follow?: boolean
	noarchive?: boolean
	nosnippet?: boolean
	noimageindex?: boolean
	nocache?: boolean
	maxSnippet?: number
	maxImagePreview?: 'none' | 'standard' | 'large'
	maxVideoPreview?: number
	extra?: string | string[]
}

export type SeoImage =
	| string
	| URL
	| {
			url: string | URL
			alt?: string
			width?: number
			height?: number
			type?: string
	  }

export type OpenGraphOptions = {
	title?: string
	description?: string
	type?: string
	url?: string | URL
	siteName?: string
	locale?: string
	image?: SeoImage | SeoImage[]
}

export type TwitterOptions = {
	card?: 'summary' | 'summary_large_image' | 'app' | 'player' | string
	site?: string
	creator?: string
	title?: string
	description?: string
	image?: string | URL
	imageAlt?: string
}

export type AlternateLink = {
	hrefLang: string
	href: string | URL
}

export type SeoHeadOptions = {
	title: string
	titleTemplate?: string | ((title: string) => string)
	description?: string
	canonical?: string | URL
	site?: string | URL
	path?: string
	robots?: string | RobotsOptions
	noindex?: boolean
	nofollow?: boolean
	openGraph?: OpenGraphOptions
	twitter?: TwitterOptions
	alternates?: AlternateLink[]
	jsonLd?: JsonLdItem | JsonLdItem[]
	meta?: MetaItem[]
	link?: LinkItem[]
}

export type Tag = (BaseItem | ContentItem) & {
	tagName: TagName
	priority?: number
}

export type JsonLdItem = {
	'@type': string
	/** Automatically injected — do not provide. */
	'@context'?: never
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	[key: string]: any
}

export type HeadItems = {
	title?: string
	base?: BaseItem[]
	meta?: MetaItem[]
	link?: LinkItem[]
	style?: StyleItem[]
	script?: ScriptItem[]
	noscript?: NoscriptItem[]
	jsonLd?: JsonLdItem | JsonLdItem[]
}

type NormalisedHeadItems = {
	title: string
	base: BaseItem[]
	meta: BaseItem[]
	link: BaseItem[]
	style: ContentItem[]
	script: ContentItem[]
	noscript: ContentItem[]
	jsonLd: JsonLdItem[]
}

const preparedBrand = Symbol.for('astro-helmet/prepared')

export type PreparedHead = {
	readonly [preparedBrand]: true
	readonly html: string
	readonly omitHeadTags: boolean
}

export function isPreparedHead(value: unknown): value is PreparedHead {
	return (
		typeof value === 'object' &&
		value !== null &&
		preparedBrand in value &&
		value[preparedBrand] === true
	)
}

/** Await in the route frontmatter to register CSP before a streaming response starts. */
export async function prepareHead(
	context: CspContext,
	headItems: HeadItems | HeadItems[],
	options: HelmetOptions = {}
): Promise<PreparedHead> {
	const items = resolveHeadItems(headItems)
	const dev = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV
	const validate = options.validate ?? dev
	const jsonLd = items.jsonLd.map(serializeJsonLd)
	if (validate) {
		const validationOptions = typeof validate === 'object' ? validate : {}
		for (const issue of validateResolvedHeadItems(
			items,
			validationOptions,
			jsonLd
		)) {
			console.warn(
				`[astro-helmet] ${issue.code}: ${issue.message}${issue.path ? ` (${issue.path})` : ''}`
			)
		}
	}
	// Astro 5 exposes an experimental getter that throws even on property access.
	// Only read the stable runtime when the application opts in.
	const runtime =
		options.csp && !/^Astro v[45]\./.test(context.generator ?? '')
			? context.csp
			: undefined
	const policy = runtime ? collectCsp(context.url) : undefined
	const html = renderResolvedHead(items, options.applyPriority, policy, jsonLd)
	if (policy && runtime) await policy.register(runtime)
	return Object.freeze({
		[preparedBrand]: true as const,
		html,
		omitHeadTags: options.omitHeadTags ?? false
	})
}

type CspCollector = Pick<
	ReturnType<typeof collectCsp>,
	'setBase' | 'addInline' | 'addSource'
>

export function renderHead(
	headItems: HeadItems | HeadItems[],
	applyPriority?: HelmetOptions['applyPriority'],
	policy?: CspCollector
): string {
	return renderResolvedHead(resolveHeadItems(headItems), applyPriority, policy)
}

function resolveHeadItems(
	headItems: HeadItems | HeadItems[]
): NormalisedHeadItems {
	const items = Array.isArray(headItems)
		? mergeHeadItems(headItems.map((i) => normaliseHeadItems(i)))
		: normaliseHeadItems(headItems)

	items.meta = deduplicateMetaItems(items.meta)
	items.link = deduplicateKeyedItems(items.link, getLinkDeduplicationKey)
	items.style = deduplicateKeyedItems(items.style)
	items.script = deduplicateKeyedItems(items.script)
	items.noscript = deduplicateKeyedItems(items.noscript)
	items.base = items.base.slice(-1)

	return items
}

function renderResolvedHead(
	items: NormalisedHeadItems,
	applyPriority?: HelmetOptions['applyPriority'],
	policy?: CspCollector,
	jsonLd = items.jsonLd.map(serializeJsonLd)
): string {
	if (!items.title.trim()) throw new Error('Missing title tag.')

	const { title: _title, jsonLd: _jsonLd, ...rest } = items
	const tags: Tag[] = Object.entries(rest).flatMap(([tagName, tagItems]) =>
		tagItems.map((item) => ({ ...item, tagName }) as Tag)
	)
	tags.push({ tagName: 'title', innerHTML: escapeHtml(items.title) })
	tags.push(...getDefaultTags(tags))

	for (const item of jsonLd) {
		if ('error' in item) throw item.error
		tags.push({
			tagName: 'script',
			type: 'application/ld+json',
			innerHTML: item.content
		})
	}

	const prioritize = applyPriority ?? applyPriorityDefault
	const ordered = tags.map((tag) => prioritize(tag))
	ordered.sort((a, b) => a.priority - b.priority)
	return ordered
		.map((tag) => {
			const isVoid =
				tag.tagName === 'meta' ||
				tag.tagName === 'link' ||
				tag.tagName === 'base'
			const content = isVoid ? '' : getTagContent(tag)
			if (policy) {
				if (tag.tagName === 'base' && hasAttr(tag, 'href'))
					policy.setBase(String(tag.href))
				if (
					content &&
					(tag.tagName === 'style' ||
						(tag.tagName === 'script' && !hasAttr(tag, 'src')))
				) {
					policy.addInline(tag.tagName, content)
				}
				const external = getExternalResource(tag, tag.tagName)
				if (external) policy.addSource(external.type, external.url)
			}
			const attrs = renderAttrs(tag)
			const start = `<${tag.tagName}${attrs ? ' ' + attrs : ''}>`
			return isVoid ? start : `${start}${content}</${tag.tagName}>`
		})
		.join('\n')
}

type SerializedJsonLd = { content: string } | { error: unknown }

function serializeJsonLd(item: JsonLdItem): SerializedJsonLd {
	try {
		const json = JSON.stringify({ ...item, '@context': 'https://schema.org' })
		return { content: escapeJsonLd(json) }
	} catch (error) {
		return { error }
	}
}

function normaliseHeadItems(items: HeadItems): NormalisedHeadItems {
	return {
		title: items.title || '',
		base: items.base || [],
		meta: items.meta || [],
		link: items.link || [],
		style: items.style || [],
		script: items.script || [],
		noscript: items.noscript || [],
		jsonLd: Array.isArray(items.jsonLd)
			? items.jsonLd
			: items.jsonLd
				? [items.jsonLd]
				: []
	}
}

function mergeHeadItems(items: NormalisedHeadItems[]): NormalisedHeadItems {
	return items.reduce((merged, item) => {
		merged.title = item.title || merged.title
		merged.base.push(...item.base)
		merged.meta.push(...item.meta)
		merged.link.push(...item.link)
		merged.style.push(...item.style)
		merged.script.push(...item.script)
		merged.noscript.push(...item.noscript)
		merged.jsonLd.push(...item.jsonLd)
		return merged
	}, normaliseHeadItems({}))
}

function getDefaultTags(tags: Tag[]): Tag[] {
	const defaultTags: Tag[] = []
	if (
		tags.every(
			(tag) => tag.tagName !== 'meta' || !hasNonEmptyAttr(tag, 'charset')
		)
	)
		defaultTags.push({ ...DEFAULT_CHARSET, tagName: 'meta' })

	if (
		tags.every(
			(tag) => tag.tagName !== 'meta' || !attrEquals(tag.name, 'viewport')
		)
	)
		defaultTags.push({ ...DEFAULT_VIEWPORT, tagName: 'meta' })

	return defaultTags
}

function applyPriorityDefault(tag: Tag): Tag & { priority: number } {
	if (typeof tag.priority === 'number') return tag as Tag & { priority: number }
	let priority: number
	switch (tag.tagName) {
		case 'title':
			priority = 0
			break

		case 'base':
			priority = -2
			break

		case 'meta':
			if (hasNonEmptyAttr(tag, 'charset')) priority = -4
			else if (attrEquals(tag.name, 'viewport')) priority = -3
			else if (hasNonEmptyAttr(tag, 'http-equiv')) priority = -1
			else priority = 100
			break

		case 'link': {
			const rels = getRelTokens(tag)
			if (rels.includes('preconnect')) priority = 10
			else if (rels.includes('dns-prefetch')) priority = 11
			else if (rels.includes('preload') || rels.includes('modulepreload'))
				priority = 60
			else if (rels.includes('prefetch') || rels.includes('prerender'))
				priority = 80
			else if (rels.includes('stylesheet')) priority = 50
			else priority = 90
			break
		}

		case 'style':
			priority = getTagContent(tag).includes('@import') ? 30 : 51
			break

		case 'script': {
			const type = String(tag.type ?? '').toLowerCase()
			if (type === 'application/ld+json') priority = 105
			else if (type === 'importmap') priority = 19
			else if (tag.async) priority = 20
			else if (type === 'module' || tag.defer) priority = 70
			else priority = 40
			break
		}

		default:
			priority = 110
	}
	return { ...tag, priority }
}

function getExternalResource(
	tag: BaseItem,
	tagName: TagName
): { type: 'script' | 'style'; url: string } | undefined {
	if (tagName === 'script' && tag.src)
		return { type: 'script', url: toUrlString(tag.src) }
	if (tagName !== 'link' || !tag.href) return
	const rels = getRelTokens(tag)
	const url = toUrlString(tag.href)
	const as = normaliseAttrValue(tag.as).toLowerCase()
	if (rels.includes('stylesheet')) return { type: 'style', url }
	if (rels.includes('modulepreload')) {
		if (as === 'style') return { type: 'style', url }
		if (!as || SCRIPT_LIKE_MODULE_PRELOAD_AS_VALUES.has(as))
			return { type: 'script', url }
	} else if (rels.includes('preload') && (as === 'script' || as === 'style')) {
		return { type: as, url }
	}
}

export function preconnect(
	href: string | URL,
	options: ResourceHintOptions = {}
): LinkItem {
	return { ...options, rel: 'preconnect', href: toUrlString(href) }
}

export function dnsPrefetch(
	href: string | URL,
	options: ResourceHintOptions = {}
): LinkItem {
	return { ...options, rel: 'dns-prefetch', href: toUrlString(href) }
}

export function preload(href: string | URL, options: PreloadOptions): LinkItem {
	const { as, ...rest } = options
	return { ...rest, rel: 'preload', href: toUrlString(href), as }
}

export function preloadFont(
	href: string | URL,
	options: PreloadFontOptions = {}
): LinkItem {
	const { crossorigin = 'anonymous', type, ...rest } = options
	const link: LinkItem = {
		...rest,
		rel: 'preload',
		href: toUrlString(href),
		as: 'font'
	}
	if (type) link.type = type
	if (crossorigin !== false) link.crossorigin = crossorigin
	return link
}

export function preloadImage(
	href: string | URL,
	options?: PreloadImageOptions
): LinkItem
export function preloadImage(options: ResponsivePreloadImageOptions): LinkItem
export function preloadImage(
	hrefOrOptions: string | URL | ResponsivePreloadImageOptions,
	options: PreloadImageOptions = {}
): LinkItem {
	if (typeof hrefOrOptions === 'string' || hrefOrOptions instanceof URL) {
		return {
			...options,
			rel: 'preload',
			href: toUrlString(hrefOrOptions),
			as: 'image'
		}
	}

	const { href, ...rest } = hrefOrOptions
	const link: LinkItem = { ...rest, rel: 'preload', as: 'image' }
	if (href !== undefined) link.href = toUrlString(href)
	return link
}

export function modulepreload(
	href: string | URL,
	options: ModulePreloadOptions = {}
): LinkItem {
	return { ...options, rel: 'modulepreload', href: toUrlString(href) }
}

export function stylesheet(
	href: string | URL,
	options: StylesheetOptions = {}
): LinkItem {
	return { ...options, rel: 'stylesheet', href: toUrlString(href) }
}

export function externalScript(
	src: string | URL,
	options: ExternalScriptOptions = {}
): ScriptItem {
	return { ...options, src: toUrlString(src) }
}

export function createSeoHead(options: SeoHeadOptions): HeadItems {
	const title = applyTitleTemplate(options.title, options.titleTemplate)
	const canonical =
		options.canonical !== undefined
			? resolveUrlString(options.canonical, options.site)
			: options.site && options.path
				? resolveUrlString(options.path, options.site)
				: undefined

	const meta: MetaItem[] = []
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
		link.push({
			key: `alternate:${alternate.hrefLang}`,
			rel: 'alternate',
			hreflang: alternate.hrefLang,
			href: resolveUrlString(alternate.href, options.site)
		})
	}

	if (options.openGraph) {
		meta.push(
			...createOpenGraphMeta(options.openGraph, {
				title,
				description: options.description,
				url: canonical,
				site: options.site
			})
		)
	}

	if (options.twitter) {
		meta.push(
			...createTwitterMeta(options.twitter, {
				title,
				description: options.description,
				site: options.site
			})
		)
	}

	meta.push(...(options.meta || []))
	link.push(...(options.link || []))

	return {
		title,
		meta,
		link,
		jsonLd: options.jsonLd
	}
}

export function validateHeadItems(
	headItems: HeadItems | HeadItems[],
	options: HeadValidationOptions = {}
): HeadValidationIssue[] {
	return validateResolvedHeadItems(resolveHeadItems(headItems), options)
}

function validateResolvedHeadItems(
	items: NormalisedHeadItems,
	options: HeadValidationOptions,
	jsonLd?: SerializedJsonLd[]
): HeadValidationIssue[] {
	const validationOptions: Required<
		Omit<HeadValidationOptions, 'baseUrl' | 'requireSri'>
	> &
		Pick<HeadValidationOptions, 'baseUrl' | 'requireSri'> = {
		baseUrl: options.baseUrl,
		requireSri: options.requireSri,
		requireDescription: options.requireDescription ?? true,
		requireOpenGraphImage: options.requireOpenGraphImage ?? false,
		warnOnInnerHTML: options.warnOnInnerHTML ?? true,
		warnOnEventAttributes: options.warnOnEventAttributes ?? true
	}
	const issues: HeadValidationIssue[] = []

	if (!items.title.trim()) {
		issues.push({
			code: 'missing-title',
			severity: 'error',
			tagName: 'title',
			path: 'title',
			message: 'At least one non-empty title is required.'
		})
	}

	if (
		validationOptions.requireDescription &&
		!items.meta.some(
			(meta) =>
				attrEquals(meta.name, 'description') && hasNonEmptyAttr(meta, 'content')
		)
	) {
		issues.push({
			code: 'missing-description',
			severity: 'warning',
			tagName: 'meta',
			path: 'meta[name="description"]',
			message: 'Add a meta description for search and sharing previews.'
		})
	}

	const hasNoindex = hasRobotsDirective(items.meta, 'noindex')
	validateMetaItems(items.meta, issues, validationOptions)
	validateLinkItems(items.link, issues, validationOptions, hasNoindex)
	validateScriptItems(items.script, issues, validationOptions)
	validateContentItems(items.style, 'style', issues, validationOptions)
	validateContentItems(items.script, 'script', issues, validationOptions)
	validateContentItems(items.noscript, 'noscript', issues, validationOptions)
	validateJsonLd(items.jsonLd, issues, jsonLd)

	return issues
}

function validateMetaItems(
	metaItems: MetaItem[],
	issues: HeadValidationIssue[],
	options: HeadValidationOptions
): void {
	const ogProperties = new Set<string>()
	const populatedOgProperties = new Set<string>()

	metaItems.forEach((meta, index) => {
		validateUnsafeAttributes(meta, 'meta', `meta[${index}]`, issues, options)
		const property = normaliseAttrValue(meta.property).toLowerCase()
		const name = normaliseAttrValue(meta.name).toLowerCase()
		const content = normaliseAttrValue(meta.content)

		if (property.startsWith('og:')) {
			ogProperties.add(property)
			if (content) populatedOgProperties.add(property)
		}

		const ogUrlValid =
			property === 'og:url'
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues, options)
				: true

		if (property === 'og:url' && ogUrlValid && isRelativeUrl(content)) {
			issues.push({
				code: 'relative-og-url',
				severity: 'warning',
				tagName: 'meta',
				path: `meta[${index}]`,
				message: 'Open Graph URLs should be absolute.'
			})
		}

		const ogImageValid =
			property === 'og:image'
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues, options)
				: true

		if (property === 'og:image' && ogImageValid && isRelativeUrl(content)) {
			issues.push({
				code: 'relative-og-image',
				severity: 'warning',
				tagName: 'meta',
				path: `meta[${index}]`,
				message: 'Open Graph images should use absolute URLs.'
			})
		}

		const twitterImageValid =
			name === 'twitter:image'
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues, options)
				: true

		if (
			name === 'twitter:image' &&
			twitterImageValid &&
			isRelativeUrl(content)
		) {
			issues.push({
				code: 'relative-twitter-image',
				severity: 'warning',
				tagName: 'meta',
				path: `meta[${index}]`,
				message: 'Twitter images should use absolute URLs.'
			})
		}
	})

	const hasActiveOpenGraph =
		ogProperties.size > 1 ||
		[...ogProperties].some((property) => property !== 'og:type') ||
		(ogProperties.has('og:type') && !populatedOgProperties.has('og:type'))

	if (hasActiveOpenGraph) {
		const requiredProperties = [
			'og:title',
			'og:type',
			'og:url',
			...(options.requireOpenGraphImage ? ['og:image'] : [])
		]
		for (const property of requiredProperties) {
			if (!populatedOgProperties.has(property)) {
				issues.push({
					code: 'missing-og-required',
					severity: 'warning',
					tagName: 'meta',
					path: `meta[property="${property}"]`,
					message: `Open Graph metadata is missing ${property}.`
				})
			}
		}
	}
}

function validateLinkItems(
	linkItems: LinkItem[],
	issues: HeadValidationIssue[],
	options: HeadValidationOptions,
	hasNoindex: boolean
): void {
	linkItems.forEach((link, index) => {
		validateUnsafeAttributes(link, 'link', `link[${index}]`, issues, options)
		const rels = getRelTokens(link)
		const href = normaliseAttrValue(link.href)
		const path = `link[${index}]`

		if (rels.includes('canonical')) {
			if (!href) {
				issues.push({
					code: 'invalid-url',
					severity: 'warning',
					tagName: 'link',
					path,
					message: 'Canonical links need a non-empty absolute HTTP(S) URL.'
				})
			} else {
				const hrefValid = validateUrlValue(href, 'link', path, issues, options)
				if (hrefValid && isRelativeUrl(href)) {
					issues.push({
						code: 'relative-canonical',
						severity: 'warning',
						tagName: 'link',
						path,
						message: 'Canonical links should be absolute URLs.'
					})
				} else if (hrefValid && !isAbsoluteHttpUrl(href)) {
					issues.push({
						code: 'invalid-url',
						severity: 'warning',
						tagName: 'link',
						path,
						message: 'Canonical links must use an absolute HTTP(S) URL.'
					})
				}
			}

			if (hasNoindex) {
				issues.push({
					code: 'canonical-with-noindex',
					severity: 'warning',
					tagName: 'link',
					path,
					message: 'Avoid publishing a canonical URL on noindex pages.'
				})
			}
		}

		if (rels.includes('preconnect') && !href) {
			issues.push({
				code: 'preconnect-missing-href',
				severity: 'warning',
				tagName: 'link',
				path,
				message: 'Preconnect links need an href.'
			})
		}

		if (rels.includes('dns-prefetch') && !href) {
			issues.push({
				code: 'dns-prefetch-missing-href',
				severity: 'warning',
				tagName: 'link',
				path,
				message: 'DNS-prefetch links need an href.'
			})
		}

		if (rels.includes('preload')) validatePreload(link, issues, path)

		if (rels.includes('modulepreload') && hasNonEmptyAttr(link, 'as')) {
			const as = normaliseAttrValue(link.as).toLowerCase()
			if (!VALID_MODULE_PRELOAD_AS_VALUES.has(as)) {
				issues.push({
					code: 'invalid-modulepreload-as',
					severity: 'warning',
					tagName: 'link',
					path,
					message: `modulepreload as="${as}" is not a standard destination.`
				})
			}
		}

		validateSubresourceIntegrity(
			link,
			'link',
			path,
			issues,
			options,
			isSriRelevantLink(link)
		)
	})
}

function validatePreload(
	link: LinkItem,
	issues: HeadValidationIssue[],
	path: string
): void {
	const as = normaliseAttrValue(link.as).toLowerCase()
	const href = normaliseAttrValue(link.href)
	const imagesrcset = normaliseAttrValue(link.imagesrcset)
	const hasResponsiveImageSource = as === 'image' && !!imagesrcset

	if (!href && !hasResponsiveImageSource) {
		issues.push({
			code: 'missing-preload-source',
			severity: 'warning',
			tagName: 'link',
			path,
			message:
				'Preload links need an href, except responsive image preloads with imagesrcset.'
		})
	}

	if (!as) {
		issues.push({
			code: 'missing-preload-as',
			severity: 'warning',
			tagName: 'link',
			path,
			message: 'Preload links need an as attribute.'
		})
		return
	}

	if (!VALID_PRELOAD_AS_VALUES.has(as)) {
		issues.push({
			code: 'invalid-preload-as',
			severity: 'warning',
			tagName: 'link',
			path,
			message: `Preload as="${as}" is not a standard destination.`
		})
	}

	if (
		as === 'image' &&
		hasWidthDescriptorImageSrcset(imagesrcset) &&
		!hasNonEmptyAttr(link, 'imagesizes')
	) {
		issues.push({
			code: 'responsive-image-missing-sizes',
			severity: 'warning',
			tagName: 'link',
			path,
			message:
				'Responsive image preloads with width descriptors need imagesizes.'
		})
	}

	if (
		as === 'image' &&
		!href &&
		hasDensityDescriptorImageSrcset(imagesrcset) &&
		!hasOneXImageSrcsetCandidate(imagesrcset)
	) {
		issues.push({
			code: 'responsive-image-missing-1x',
			severity: 'warning',
			tagName: 'link',
			path,
			message:
				'Density-descriptor responsive image preloads should include the rendered image src as an explicit 1x candidate when src provides its fallback.'
		})
	}

	if (as === 'font' && !hasAttr(link, 'crossorigin')) {
		issues.push({
			code: 'font-preload-missing-crossorigin',
			severity: 'warning',
			tagName: 'link',
			path,
			message: 'Font preloads should include crossorigin, usually anonymous.'
		})
	}
}

function validateScriptItems(
	scriptItems: ScriptItem[],
	issues: HeadValidationIssue[],
	options: HeadValidationOptions
): void {
	scriptItems.forEach((script, index) => {
		const path = `script[${index}]`
		validateSubresourceIntegrity(script, 'script', path, issues, options, true)
	})
}

function validateContentItems(
	items: ContentItem[],
	tagName: 'style' | 'script' | 'noscript',
	issues: HeadValidationIssue[],
	options: HeadValidationOptions
): void {
	items.forEach((item, index) => {
		const path = `${tagName}[${index}]`
		validateUnsafeAttributes(item, tagName, path, issues, options)
		if (
			tagName === 'script' &&
			item.textContent !== undefined &&
			hasUnsafeScriptTextContent(String(item.textContent))
		) {
			issues.push({
				code: 'unsafe-script-text',
				severity: 'error',
				tagName,
				path,
				message:
					'script.textContent contains an HTML parser sequence that can consume the rest of the document. Use an external script instead.'
			})
		}
		if (options.warnOnInnerHTML !== false && item.innerHTML !== undefined) {
			issues.push({
				code: 'unsafe-inner-html',
				severity: 'warning',
				tagName,
				path,
				message: `${tagName}.innerHTML is rendered as trusted raw HTML. Prefer textContent where possible.`
			})
		}
	})
}

function validateJsonLd(
	jsonLdItems: JsonLdItem[],
	issues: HeadValidationIssue[],
	serialized = jsonLdItems.map(serializeJsonLd)
): void {
	jsonLdItems.forEach((item, index) => {
		if ('error' in serialized[index]) {
			issues.push({
				code: 'invalid-json-ld',
				severity: 'error',
				tagName: 'jsonLd',
				path: `jsonLd[${index}]`,
				message: 'JSON-LD must be serializable with JSON.stringify().'
			})
		} else if (!normaliseAttrValue(item['@type'])) {
			issues.push({
				code: 'invalid-json-ld',
				severity: 'warning',
				tagName: 'jsonLd',
				path: `jsonLd[${index}].@type`,
				message: 'JSON-LD items should include @type.'
			})
		}
	})
}

function validateUnsafeAttributes(
	item: BaseItem,
	tagName: TagName,
	path: string,
	issues: HeadValidationIssue[],
	options: HeadValidationOptions
): void {
	if (options.warnOnEventAttributes === false) return

	for (const key of Object.keys(item)) {
		if (/^on/i.test(key)) {
			issues.push({
				code: 'unsafe-event-attribute',
				severity: 'warning',
				tagName,
				path: `${path}.${key}`,
				message: `Inline event attribute ${key} is allowed but should only contain trusted code.`
			})
		}
	}
}

function validateSubresourceIntegrity(
	item: BaseItem,
	tagName: 'link' | 'script',
	path: string,
	issues: HeadValidationIssue[],
	options: HeadValidationOptions,
	relevant: boolean
): void {
	if (!relevant) return
	const url = normaliseAttrValue(tagName === 'script' ? item.src : item.href)
	if (!url) return
	validateUrlValue(url, tagName, path, issues, options)
	if (!isExternalHttpUrl(url, options.baseUrl)) return

	if (hasNonEmptyAttr(item, 'integrity') && !hasAttr(item, 'crossorigin')) {
		issues.push({
			code: 'sri-missing-crossorigin',
			severity: 'warning',
			tagName,
			path,
			message: 'Cross-origin SRI resources should include crossorigin.'
		})
	}

	if (options.requireSri && !hasNonEmptyAttr(item, 'integrity')) {
		issues.push({
			code: 'missing-sri',
			severity: 'warning',
			tagName,
			path,
			message:
				'External scripts and stylesheets should include integrity when requireSri is enabled.'
		})
	}
}

function validateUrlValue(
	value: string,
	tagName: 'meta' | 'link' | 'script',
	path: string,
	issues: HeadValidationIssue[],
	options: HeadValidationOptions
): boolean {
	if (!value || value.startsWith('//')) return true
	if (/\s/.test(value)) {
		issues.push({
			code: 'invalid-url',
			severity: 'warning',
			tagName,
			path,
			message: `Invalid URL: ${value}.`
		})
		return false
	}
	try {
		if (isRelativeUrl(value)) {
			if (options.baseUrl) new URL(value, toUrlString(options.baseUrl))
			return true
		}
		const parsed = new URL(value)
		if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return true
		if (parsed.protocol === 'data:' || parsed.protocol === 'blob:') return true
		issues.push({
			code: 'invalid-url',
			severity: 'warning',
			tagName,
			path,
			message: `Unsupported URL protocol in ${value}.`
		})
		return false
	} catch {
		issues.push({
			code: 'invalid-url',
			severity: 'warning',
			tagName,
			path,
			message: `Invalid URL: ${value}.`
		})
		return false
	}
}

function isSriRelevantLink(link: LinkItem): boolean {
	if (hasRel(link, 'stylesheet') || hasRel(link, 'modulepreload')) return true
	if (!hasRel(link, 'preload')) return false
	const as = normaliseAttrValue(link.as).toLowerCase()
	return as === 'script' || as === 'style'
}

function hasWidthDescriptorImageSrcset(imagesrcset: string): boolean {
	return imagesrcset.split(',').some((candidate) => {
		const descriptor = candidate.trim().split(/\s+/).at(-1) || ''
		return /^\d+w$/.test(descriptor)
	})
}

function hasDensityDescriptorImageSrcset(imagesrcset: string): boolean {
	return imagesrcset.split(',').some((candidate) => {
		const descriptor = candidate.trim().split(/\s+/).at(-1) || ''
		return /^\d*\.?\d+x$/.test(descriptor)
	})
}

function hasOneXImageSrcsetCandidate(imagesrcset: string): boolean {
	return imagesrcset.split(',').some((candidate) => {
		const parts = candidate.trim().split(/\s+/)
		const descriptor = parts.at(-1) || ''
		return parts.length === 1 || /^(?:1|1\.0+)x$/.test(descriptor)
	})
}

function hasRobotsDirective(metaItems: MetaItem[], directive: string): boolean {
	return metaItems.some(
		(meta) =>
			attrEquals(meta.name, 'robots') &&
			normaliseAttrValue(meta.content)
				.toLowerCase()
				.split(',')
				.map((token) => token.trim())
				.includes(directive)
	)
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
	if (typeof options.robots === 'string') return options.robots
	const robots: RobotsOptions = {
		...(typeof options.robots === 'object' ? options.robots : {})
	}

	if (options.noindex !== undefined) robots.index = !options.noindex
	if (options.nofollow !== undefined) robots.follow = !options.nofollow

	const tokens: string[] = []
	if (robots.index === false) tokens.push('noindex')
	else if (robots.index === true) tokens.push('index')

	if (robots.follow === false) tokens.push('nofollow')
	else if (robots.follow === true) tokens.push('follow')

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
	if (Array.isArray(robots.extra)) tokens.push(...robots.extra)
	else if (robots.extra) tokens.push(robots.extra)

	return tokens.length ? tokens.join(', ') : undefined
}

const OG_IMAGE_FIELDS = ['alt', 'width', 'height', 'type'] as const

function createOpenGraphMeta(
	openGraph: OpenGraphOptions,
	defaults: {
		title: string
		description?: string
		url?: string
		site?: string | URL
	}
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

	const url = openGraph.url
		? resolveUrlString(openGraph.url, defaults.site)
		: defaults.url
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
	images.forEach((image, index) => {
		const normalised = normaliseSeoImage(image, defaults.site)
		const key = `og:image:${index}`
		meta.push({ key, property: 'og:image', content: normalised.url })
		for (const field of OG_IMAGE_FIELDS) {
			const content = normalised[field]
			if (!content) continue
			meta.push({
				key: `${key}:${field}`,
				property: `og:image:${field}`,
				content
			})
		}
	})

	return meta
}

function createTwitterMeta(
	twitter: TwitterOptions,
	defaults: { title: string; description?: string; site?: string | URL }
): MetaItem[] {
	const meta: MetaItem[] = [
		{
			name: 'twitter:card',
			content:
				twitter.card || (twitter.image ? 'summary_large_image' : 'summary')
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

	if (twitter.image)
		meta.push({
			name: 'twitter:image',
			content: resolveUrlString(twitter.image, defaults.site)
		})

	if (twitter.imageAlt)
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

function normaliseSeoImage(
	image: SeoImage,
	baseUrl?: string | URL
): {
	url: string
	alt?: string
	width?: number
	height?: number
	type?: string
} {
	if (typeof image === 'string' || image instanceof URL)
		return { url: resolveUrlString(image, baseUrl) }

	return {
		...image,
		url: resolveUrlString(image.url, baseUrl)
	}
}

function toUrlString(value: string | URL): string {
	return value instanceof URL ? value.toString() : String(value)
}

function resolveUrlString(value: string | URL, baseUrl?: string | URL): string {
	const url = toUrlString(value)
	if (!baseUrl) return url
	try {
		return new URL(url, toUrlString(baseUrl)).toString()
	} catch {
		return url
	}
}

function isRelativeUrl(value: string): boolean {
	if (!value) return false
	try {
		new URL(value)
		return false
	} catch {
		return true
	}
}

function isAbsoluteHttpUrl(value: string): boolean {
	try {
		const url = new URL(value)
		return url.protocol === 'http:' || url.protocol === 'https:'
	} catch {
		return false
	}
}

function isExternalHttpUrl(value: string, baseUrl?: string | URL): boolean {
	let url: URL
	try {
		url = baseUrl ? new URL(value, toUrlString(baseUrl)) : new URL(value)
	} catch {
		return false
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
	if (!baseUrl) return true

	try {
		return url.origin !== new URL(toUrlString(baseUrl)).origin
	} catch {
		return true
	}
}

function escapeJsonLd(json: string): string {
	return json.replace(/</g, '\\u003c')
}

function deduplicateMetaItems(metaItems: BaseItem[]): BaseItem[] {
	const items = new Map<string | number, BaseItem>()
	const imageSlots = new Set<string>()
	let keylessIndex = 0

	for (const meta of metaItems) {
		const key = getMetaDeduplicationKey(meta) ?? keylessIndex++
		if (
			meta.property === 'og:image' &&
			typeof key === 'string' &&
			/^key:og:image:\d+$/.test(key)
		) {
			const previous = items.get(key)
			if (
				previous?.property === 'og:image' &&
				previous.content !== meta.content
			)
				takeImageFields(items, key)
			imageSlots.add(key)
		}
		items.set(key, meta)
	}

	if (!imageSlots.size) return [...items.values()]
	// Open Graph associates each structured property with the preceding root.
	// A field first supplied by a page must still follow its own image.
	const fieldsByRoot = new Map<BaseItem, BaseItem[]>()
	for (const slot of imageSlots) {
		const root = items.get(slot)!
		if (root.property === 'og:image')
			fieldsByRoot.set(root, takeImageFields(items, slot))
	}

	const result: BaseItem[] = []
	for (const meta of items.values()) {
		result.push(meta)
		const fields = fieldsByRoot.get(meta)
		if (fields) result.push(...fields)
	}
	return result
}

function takeImageFields(
	items: Map<string | number, BaseItem>,
	slot: string
): BaseItem[] {
	const fields: BaseItem[] = []
	for (const field of OG_IMAGE_FIELDS) {
		const key = `${slot}:${field}`
		const meta = items.get(key)
		if (meta?.property === `og:image:${field}`) {
			fields.push(meta)
			items.delete(key)
		}
	}
	return fields
}

function getMetaDeduplicationKey(meta: BaseItem): string | undefined {
	const explicitKey = getExplicitDeduplicationKey(meta)
	if (explicitKey) return explicitKey

	const media = normaliseAttrValue(meta.media)
	if (hasNonEmptyAttr(meta, 'property'))
		return `property:${normaliseAttrValue(meta.property)}:${media}`
	if (hasNonEmptyAttr(meta, 'name'))
		return `name:${normaliseAttrValue(meta.name).toLowerCase()}:${media}`
	if (hasNonEmptyAttr(meta, 'http-equiv'))
		return `http-equiv:${normaliseAttrValue(meta['http-equiv']).toLowerCase()}:${media}`
	if (hasNonEmptyAttr(meta, 'charset')) return `charset::${media}`
}

function deduplicateKeyedItems<T extends BaseItem>(
	items: T[],
	keyFor: (item: T) => string | undefined = getExplicitDeduplicationKey
): T[] {
	const deduplicated: T[] = []
	const itemIndexByKey = new Map<string, number>()

	for (const item of items) {
		const key = keyFor(item)
		if (!key) {
			deduplicated.push(item)
			continue
		}

		const existingIndex = itemIndexByKey.get(key)
		if (existingIndex === undefined) {
			itemIndexByKey.set(key, deduplicated.length)
			deduplicated.push(item)
		} else {
			deduplicated[existingIndex] = item
		}
	}

	return deduplicated
}

function getLinkDeduplicationKey(link: BaseItem): string | undefined {
	const explicitKey = getExplicitDeduplicationKey(link)
	if (explicitKey) return explicitKey

	const rels = getRelTokens(link)
	if (rels.includes('canonical')) return 'canonical'

	const href = normaliseAttrValue(link.href)
	const fields = [rels.join(' '), href]
	const cors = getCrossOriginState(link.crossorigin)
	const preconnect = rels.includes('preconnect')
	if (preconnect) {
		// The document origin may be unknown. Preserve the two possible
		// cross-origin connection pools even when href looks same-origin.
		fields.push(cors === 'anonymous' ? 'anonymous' : 'credentialed')
	}

	const preload = rels.includes('preload')
	const modulepreload = rels.includes('modulepreload')
	if (preload || modulepreload) {
		const as = normaliseAttrValue(link.as).toLowerCase()
		const imagesrcset = normaliseAttrValue(link.imagesrcset)
		if (!href && !(preload && as === 'image' && imagesrcset)) return undefined
		fields.push(
			as || (modulepreload && !preload ? 'script' : ''),
			normaliseAttrValue(link.type).toLowerCase(),
			preload || cors === 'use-credentials' ? cors : 'anonymous',
			normaliseAttrValue(link.media),
			imagesrcset,
			normaliseAttrValue(link.imagesizes)
		)
	} else if (!href || !(preconnect || rels.includes('dns-prefetch'))) {
		return undefined
	}
	return JSON.stringify(fields)
}

function getCrossOriginState(
	value: unknown
): 'absent' | 'anonymous' | 'use-credentials' {
	if (value === undefined || value === null || value === false) return 'absent'
	return String(value).toLowerCase() === 'use-credentials'
		? 'use-credentials'
		: 'anonymous'
}

export function renderAttrs(item: BaseItem | ContentItem): string {
	return Object.entries(item)
		.filter(
			([key]) =>
				!['innerHTML', 'textContent', 'priority', 'tagName', 'key'].includes(
					key
				)
		)
		.filter(([key]) => isValidAttributeName(key))
		.map(([key, value]) => {
			if (typeof value === 'boolean') return value ? key : ''
			else if (value === null || value === undefined) return ''
			else return `${key}="${escapeHtml(String(value))}"`
		})
		.filter((attr) => attr !== '')
		.join(' ')
}

function isValidAttributeName(key: string): boolean {
	return /^[^\s"'<>/=]+$/.test(key)
}

function getTagContent(item: BaseItem | ContentItem): string {
	if ('textContent' in item && item.textContent !== undefined) {
		const content = String(item.textContent)
		if (item.tagName === 'script') return escapeRawText(content, 'script')
		if (item.tagName === 'style') return escapeRawText(content, 'style')
		return escapeHtml(content)
	}

	return 'innerHTML' in item && item.innerHTML !== undefined
		? String(item.innerHTML)
		: ''
}

function escapeRawText(content: string, tagName: 'script' | 'style'): string {
	if (tagName === 'script' && hasUnsafeScriptTextContent(content)) {
		throw new Error(
			'script.textContent contains an HTML parser sequence that can consume the rest of the document. Use an external script or trusted innerHTML instead.'
		)
	}
	return content.replace(new RegExp(`</${tagName}`, 'gi'), `<\\/${tagName}`)
}

function hasUnsafeScriptTextContent(content: string): boolean {
	return /<!--[\s\S]*<script(?=[\t\n\f />])/i.test(content)
}

function hasAttr(item: BaseItem | ContentItem, key: string): boolean {
	return item[key] !== null && item[key] !== undefined
}

function hasNonEmptyAttr(item: BaseItem | ContentItem, key: string): boolean {
	return normaliseAttrValue(item[key]) !== ''
}

function attrEquals(value: unknown, expected: string): boolean {
	return normaliseAttrValue(value).toLowerCase() === expected
}

function hasRel(item: BaseItem | ContentItem, rel: string): boolean {
	return getRelTokens(item).includes(rel)
}

function getRelTokens(item: BaseItem | ContentItem): string[] {
	return normaliseAttrValue(item.rel)
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.sort()
}

function normaliseAttrValue(value: unknown): string {
	return value === null || value === undefined ? '' : String(value).trim()
}

function getExplicitDeduplicationKey(item: BaseItem): string | undefined {
	const key = normaliseAttrValue(item.key)
	return key ? `key:${key}` : undefined
}

function escapeHtml(str: string): string {
	const escapeMap: Record<string, string> = {
		'"': '&quot;',
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;'
	}

	return str.replace(/["&<>]/g, (match) => escapeMap[match])
}
