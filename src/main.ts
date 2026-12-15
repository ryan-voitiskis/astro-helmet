import {
	collectCsp,
	resolveBaseUrl,
	resolveResourceUrl,
	type CspContext
} from './csp.js'

const DEFAULT_CHARSET = { charset: 'UTF-8' }
const DEFAULT_VIEWPORT = {
	name: 'viewport',
	content: 'width=device-width, initial-scale=1'
}

// HTML boolean attributes use presence/absence semantics. In particular,
// meta content, data-* and ARIA attributes must preserve boolean values as text.
const BOOLEAN_ATTRIBUTES = new Set([
	'allowfullscreen',
	'async',
	'autofocus',
	'autoplay',
	'checked',
	'controls',
	'default',
	'defer',
	'disabled',
	'formnovalidate',
	'inert',
	'ismap',
	'itemscope',
	'loop',
	'multiple',
	'muted',
	'nomodule',
	'novalidate',
	'open',
	'playsinline',
	'readonly',
	'required',
	'reversed',
	'selected'
])

// Preserve boolean conveniences for presence-like enumerations while allowing
// string values such as hidden="until-found" to serialize unchanged.
const BOOLEAN_CONVENIENCE_ATTRIBUTES = new Set(['hidden', 'crossorigin'])

const PRELOAD_AS_VALUES = [
	'fetch',
	'font',
	'image',
	'script',
	'style',
	'track'
] as const

const SCRIPT_LIKE_DESTINATIONS = [
	'audioworklet',
	'paintworklet',
	'script',
	'serviceworker',
	'sharedworker',
	'worker'
] as const

const MODULE_PRELOAD_AS_VALUES = [
	...SCRIPT_LIKE_DESTINATIONS,
	'json',
	'style',
	'text'
] as const

const VALID_PRELOAD_AS_VALUES = new Set<string>(PRELOAD_AS_VALUES)
const VALID_MODULE_PRELOAD_AS_VALUES = new Set<string>(MODULE_PRELOAD_AS_VALUES)
const SCRIPT_LIKE_MODULES = new Set<string>(SCRIPT_LIKE_DESTINATIONS)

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
	/** The effective first base href when the layout renders it before Helmet. */
	baseUrl?: string | URL
	validate?: boolean | HeadValidationOptions
}

export type CrossOrigin = 'anonymous' | 'use-credentials' | '' | false

export type FetchPriority = 'high' | 'low' | 'auto'

export type ModulePreloadAs = (typeof MODULE_PRELOAD_AS_VALUES)[number]

export type PreloadAs = (typeof PRELOAD_AS_VALUES)[number]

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

// Keep reusable attribute objects (whose strings widen) and omission values valid.
// The helpers below reject a literal 'false', which enables a presence attribute.
type PresenceValue = boolean | string | null | undefined

type LinkAttributes = ItemOptions & {
	rel?: string
	href?: string | URL
	as?: string
	type?: string
	disabled?: PresenceValue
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
		nomodule?: PresenceValue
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
	/** Document URL in the legacy single-option form, or a separate effective base with documentUrl. */
	baseUrl?: string | URL
	/** Page URL whose origin determines whether a resource is cross-origin. */
	documentUrl?: string | URL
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

export type PreloadFontOptions = ResourceHintOptions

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
	type?: 'article' | 'book' | 'profile' | 'website' | (string & {})
	url?: string | URL
	siteName?: string
	locale?: string
	/** Ordered page images. Omitted, empty or all-blank input inherits the layout images. */
	image?: SeoImage | SeoImage[]
}

export type TwitterOptions = {
	card?: 'summary' | 'summary_large_image' | 'app' | 'player' | (string & {})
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
	site?: string | URL | undefined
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
	jsonLd?: JsonLdItem | JsonLdItem[] | undefined
}

type NormalisedHeadItems = Required<Omit<HeadItems, 'jsonLd'>> & {
	jsonLd: JsonLdItem[]
}

const preparedBrand = Symbol.for('astro-helmet/prepared')

export type PreparedHead = {
	readonly [preparedBrand]: true
	readonly html: string
	readonly omitHeadTags: boolean
}

export type HelmetProps =
	| {
			headItems: HeadItems | HeadItems[]
			options?: HelmetOptions
			prepared?: never
	  }
	| { prepared: PreparedHead; headItems?: never; options?: never }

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
	let validation: ResourceValidation | undefined
	if (validate) {
		const { documentUrl, baseUrl, ...rest } =
			typeof validate === 'object' ? validate : {}
		// In the legacy form, a lone validation baseUrl identifies the document.
		const effectiveBase =
			options.baseUrl ?? (documentUrl !== undefined ? baseUrl : undefined)
		const settings = {
			...rest,
			documentUrl: documentUrl ?? baseUrl ?? context.url,
			...(effectiveBase !== undefined && { baseUrl: effectiveBase })
		}
		validation = { options: settings, issues: [] }
		reportIssues(validateResolvedHeadItems(items, settings, jsonLd))
	}
	const runtime = options.csp ? getCspRuntime(context) : undefined
	const policy = runtime ? collectCsp(context.url, options.baseUrl) : undefined
	const html = renderResolvedHead(
		items,
		options.applyPriority,
		policy,
		jsonLd,
		validation
	)
	if (validation) reportIssues(validation.issues)
	if (policy && runtime) {
		try {
			await policy.register(runtime)
		} catch (error) {
			if (!isDisabledExperimentalCsp(context, error)) throw error
		}
	}
	return Object.freeze({
		[preparedBrand]: true as const,
		html,
		omitHeadTags: options.omitHeadTags ?? false
	})
}

function reportIssues(issues: HeadValidationIssue[]) {
	for (const issue of issues) {
		console.warn(
			`[astro-helmet] ${issue.code}: ${issue.message}${issue.path ? ` (${issue.path})` : ''}`
		)
	}
}

function isDisabledExperimentalCsp(context: CspContext, error: unknown) {
	return (
		/^Astro v5\./.test(context.generator ?? '') &&
		error instanceof Error &&
		error.name === 'CspNotEnabled'
	)
}

function getCspRuntime(context: CspContext) {
	if (/^Astro v4\./.test(context.generator ?? '')) return
	try {
		return context.csp
	} catch (error) {
		if (!isDisabledExperimentalCsp(context, error)) throw error
		return undefined
	}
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
	const sources = Array.isArray(headItems) ? headItems : [headItems]
	return {
		title: sources.reduce((title, item) => item.title || title, ''),
		base: sources.flatMap((source) => source.base ?? []).slice(-1),
		// A new image list replaces earlier lists at the source boundary.
		meta: deduplicateMetaItems(sources.map((source) => source.meta ?? [])),
		link: deduplicateKeyedItems(
			sources.flatMap((source) => source.link ?? []),
			getLinkDeduplicationKey
		),
		style: deduplicateKeyedItems(
			sources.flatMap((source) => source.style ?? [])
		),
		script: deduplicateKeyedItems(
			sources.flatMap((source) => source.script ?? [])
		),
		noscript: deduplicateKeyedItems(
			sources.flatMap((source) => source.noscript ?? [])
		),
		jsonLd: sources.flatMap((source) => source.jsonLd ?? [])
	}
}

function renderResolvedHead(
	items: NormalisedHeadItems,
	applyPriority?: HelmetOptions['applyPriority'],
	policy?: CspCollector,
	jsonLd = items.jsonLd.map(serializeJsonLd),
	validation?: ResourceValidation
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
	sortAndCheckResources(ordered, validation)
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
		if (!as || SCRIPT_LIKE_MODULES.has(as)) return { type: 'script', url }
	} else if (rels.includes('preload') && (as === 'script' || as === 'style')) {
		return { type: as, url }
	}
	return undefined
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

export function stylesheet<Disabled extends PresenceValue>(
	href: string | URL,
	options: StylesheetOptions & { disabled?: Exclude<Disabled, 'false'> } = {}
): LinkItem {
	return { ...options, rel: 'stylesheet', href: toUrlString(href) }
}

export function externalScript<NoModule extends PresenceValue>(
	src: string | URL,
	options: ExternalScriptOptions & {
		nomodule?: Exclude<NoModule, 'false'>
	} = {}
): ScriptItem {
	return { ...options, src: toUrlString(src) }
}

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

export function validateHeadItems(
	headItems: HeadItems | HeadItems[],
	options: HeadValidationOptions = {}
): HeadValidationIssue[] {
	const items = resolveHeadItems(headItems)
	const issues = validateResolvedHeadItems(items, options)
	const resources = (['base', 'link', 'script'] as const).flatMap((tagName) =>
		items[tagName].map((item) => applyPriorityDefault({ ...item, tagName }))
	)
	sortAndCheckResources(resources, { options, issues })
	return issues
}

function validateResolvedHeadItems(
	items: NormalisedHeadItems,
	options: HeadValidationOptions,
	jsonLd?: SerializedJsonLd[]
): HeadValidationIssue[] {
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
		options.requireDescription !== false &&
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

	const hasNoindex = hasNoindexDirective(items.meta)
	validateMetaItems(items.meta, issues, options)
	validateLinkItems(items.link, issues, options, hasNoindex)
	validateContentItems(items.style, 'style', issues, options)
	validateContentItems(items.script, 'script', issues, options)
	validateContentItems(items.noscript, 'noscript', issues, options)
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
		const property = canonicalOgProperty(meta)
		const name = normaliseAttrValue(meta.name).toLowerCase()
		const content = normaliseAttrValue(meta.content)

		if (property.startsWith('og:')) {
			ogProperties.add(property)
			if (content) populatedOgProperties.add(property)
		}

		const ogUrlValid =
			property === 'og:url'
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues)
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
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues)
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
				? validateUrlValue(content, 'meta', `meta[${index}]`, issues)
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
				const hrefValid = validateUrlValue(href, 'link', path, issues)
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

		if (rels.includes('modulepreload')) {
			if (!href) {
				issues.push({
					code: 'missing-preload-source',
					severity: 'warning',
					tagName: 'link',
					path,
					message: 'Modulepreload links need an href.'
				})
			}
			const as = normaliseAttrValue(link.as).toLowerCase()
			if (as && !VALID_MODULE_PRELOAD_AS_VALUES.has(as)) {
				issues.push({
					code: 'invalid-modulepreload-as',
					severity: 'warning',
					tagName: 'link',
					path,
					message: `modulepreload as="${as}" is not a standard destination.`
				})
			}
		}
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

	const descriptors = hasResponsiveImageSource
		? imageSrcsetDescriptors(imagesrcset)
		: undefined
	if (descriptors?.width && !hasNonEmptyAttr(link, 'imagesizes')) {
		issues.push({
			code: 'responsive-image-missing-sizes',
			severity: 'warning',
			tagName: 'link',
			path,
			message:
				'Responsive image preloads with width descriptors need imagesizes.'
		})
	}

	if (!href && descriptors?.density && !descriptors.oneX) {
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
	serialized.forEach((entry, index) => {
		if ('error' in entry) {
			issues.push({
				code: 'invalid-json-ld',
				severity: 'error',
				tagName: 'jsonLd',
				path: `jsonLd[${index}]`,
				message: 'JSON-LD must be serializable with JSON.stringify().'
			})
		} else if (!normaliseAttrValue(jsonLdItems[index]?.['@type'])) {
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

type ResourceValidation = {
	options: HeadValidationOptions
	issues: HeadValidationIssue[]
}

function resourcePaths(tags: Tag[]) {
	const paths = new Map<Tag, string>()
	const counts = { base: 0, link: 0, script: 0 }
	for (const tag of tags) {
		const name = tag.tagName
		if (name === 'base' || name === 'link' || name === 'script')
			paths.set(tag, `${name}[${counts[name]++}]`)
	}
	return paths
}

function sortAndCheckResources(
	tags: (Tag & { priority: number })[],
	validation?: ResourceValidation
) {
	// Preserve paths into the merged input before arranging fetches in document order.
	const paths = validation && resourcePaths(tags)
	tags.sort((a, b) => a.priority - b.priority)
	if (!validation || !paths) return
	const { options, issues } = validation
	const page = options.documentUrl ?? options.baseUrl
	let documentUrl: URL | undefined
	if (page !== undefined) {
		try {
			documentUrl = new URL(page)
		} catch {
			issues.push({
				code: 'invalid-url',
				severity: 'warning',
				path:
					options.documentUrl !== undefined
						? 'options.documentUrl'
						: 'options.baseUrl',
				message: 'The document URL must be absolute.'
			})
		}
	}
	let base = documentUrl
	let hasBase = false
	function setBase(href: string, path: string) {
		hasBase = true
		try {
			base = resolveBaseUrl(href, documentUrl) ?? documentUrl
		} catch {
			issues.push({
				code: 'invalid-url',
				severity: 'warning',
				tagName: 'base',
				path,
				message: `Invalid or unsupported base URL: ${href}.`
			})
		}
	}
	if (options.documentUrl !== undefined && options.baseUrl !== undefined)
		setBase(String(options.baseUrl), 'options.baseUrl')
	for (const tag of tags) {
		const name = tag.tagName
		if (name === 'base' && !hasBase && hasAttr(tag, 'href'))
			setBase(String(tag.href), paths.get(tag) + '.href')
		if (name === 'script' || name === 'link') {
			validateSubresourceIntegrity(
				tag,
				name,
				paths.get(tag)!,
				issues,
				options,
				base,
				documentUrl?.origin
			)
		}
	}
}

function validateSubresourceIntegrity(
	item: BaseItem,
	tagName: 'link' | 'script',
	path: string,
	issues: HeadValidationIssue[],
	options: HeadValidationOptions,
	base: URL | undefined,
	documentOrigin: string | undefined
): void {
	const url = normaliseAttrValue(tagName === 'script' ? item.src : item.href)
	if (!url) return
	const cors = getSriCrossOrigin(item, tagName)
	if (cors === undefined) return
	const parsed = validateUrlValue(url, tagName, path, issues, base)
	if (
		!(parsed instanceof URL) ||
		(parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
		parsed.origin === documentOrigin
	)
		return

	const hasIntegrity = hasNonEmptyAttr(item, 'integrity')
	if (hasIntegrity && cors === 'absent') {
		issues.push({
			code: 'sri-missing-crossorigin',
			severity: 'warning',
			tagName,
			path,
			message: 'Cross-origin SRI resources should include crossorigin.'
		})
	}

	if (options.requireSri && !hasIntegrity) {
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
	base?: URL
): URL | boolean {
	if (!value) return true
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
		const parsed = resolveResourceUrl(value, base)
		if (!parsed) return true
		if (parsed.protocol === 'http:' || parsed.protocol === 'https:')
			return parsed
		if (parsed.protocol === 'data:' || parsed.protocol === 'blob:')
			return parsed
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

function getSriCrossOrigin(item: BaseItem, tagName: 'link' | 'script') {
	if (tagName === 'script')
		return getCrossOriginState(item, attrEquals(item.type, 'module'))
	const rels = getRelTokens(item)
	const as = normaliseAttrValue(item.as).toLowerCase()
	if (
		rels.includes('stylesheet') ||
		(rels.includes('preload') && (as === 'script' || as === 'style'))
	)
		return getCrossOriginState(item)
	if (rels.includes('modulepreload')) return getCrossOriginState(item, true)
	return undefined
}

function imageSrcsetDescriptors(imagesrcset: string) {
	const descriptors = { width: false, density: false, oneX: false }
	// A URL can contain commas. A trailing comma ends a descriptorless candidate.
	const urls = /[^\s,]\S*/g
	let url
	while ((url = urls.exec(imagesrcset))) {
		if (url[0].endsWith(',')) {
			descriptors.oneX = true
			continue
		}
		const comma = imagesrcset.indexOf(',', urls.lastIndex)
		const end = comma === -1 ? imagesrcset.length : comma
		const descriptor = imagesrcset.slice(urls.lastIndex, end).trim()
		urls.lastIndex = end
		if (!descriptor) descriptors.oneX = true
		else if (/^\d+w$/.test(descriptor)) descriptors.width = true
		else if (/^(?:\d+|\d*\.\d+)(?:[eE][+-]?\d+)?x$/.test(descriptor)) {
			descriptors.density = true
			if (Number(descriptor.slice(0, -1)) === 1) descriptors.oneX = true
		}
	}
	return descriptors
}

function hasNoindexDirective(metaItems: MetaItem[]): boolean {
	return metaItems.some(
		(meta) =>
			attrEquals(meta.name, 'robots') &&
			normaliseAttrValue(meta.content)
				.toLowerCase()
				.split(',')
				.some((token) => ['noindex', 'none'].includes(token.trim()))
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

function toUrlString(value: string | URL): string {
	return value instanceof URL ? value.toString() : String(value)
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

function escapeJsonLd(json: string): string {
	return json.replace(/</g, '\\u003c')
}

function canonicalOgProperty(meta: BaseItem): string {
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

function deduplicateMetaItems(sources: BaseItem[][]): BaseItem[] {
	sources = withoutStaleTwitterAlts(sources)
	if (!sources.some((source) => source.some(isImageProperty))) {
		const meta =
			sources.length === 1 && sources[0] ? sources[0] : sources.flat()
		return deduplicateKeyedItems(meta, getMetaDeduplicationKey)
	}

	let groups: BaseItem[][] = []
	const byKey = new Map<string, { group: BaseItem[]; item: BaseItem }>()
	let imageGroup: BaseItem[] | undefined

	function forget(item: BaseItem, group: BaseItem[]) {
		const key = getMetaDeduplicationKey(item)
		const entry = key ? byKey.get(key) : undefined
		// The same input object can occur in more than one group.
		if (key && entry?.item === item && entry.group === group) byKey.delete(key)
	}

	function clear(group: BaseItem[]) {
		for (const item of group) forget(item, group)
		group.length = 0
		if (imageGroup === group) {
			imageGroup = undefined
			// Later property-only sources extend the final surviving image. Empty
			// slots and ordinary metadata cannot become a structured-property group.
			for (let index = groups.length - 1; index >= 0; index--) {
				const candidate = groups[index]
				if (candidate?.[0] && isImageRoot(candidate[0])) {
					imageGroup = candidate
					break
				}
			}
		}
	}

	function add(meta: BaseItem) {
		const property = canonicalOgProperty(meta)
		const root = property === 'og:image'
		const structured = property.startsWith('og:image:')
		let target = structured ? imageGroup : undefined
		// Image roots and attached fields need an explicit key to match globally.
		const key =
			root || target
				? getExplicitDeduplicationKey(meta)
				: getMetaDeduplicationKey(meta)
		const implicit = target && !key ? getMetaDeduplicationKey(meta) : undefined
		const local =
			target &&
			implicit &&
			target.find((item) => getMetaDeduplicationKey(item) === implicit)
		const existing = key
			? byKey.get(key)
			: local && target
				? { group: target, item: local }
				: undefined

		if (existing) {
			const { group, item } = existing
			if (isImageRoot(item)) {
				// Replacing a root removes its entire group and updates the
				// current-image pointer. Reuse its output slot for a new root/meta.
				clear(group)
				if (!structured) target = group
				else target = imageGroup
			} else if (group === target || (!target && group.length === 1)) {
				group[group.indexOf(item)] = meta
				// A replacement at the same key and position keeps its map entry.
				existing.item = meta
				if (root) imageGroup = group
				return
			} else {
				// A keyed structured property belongs to its new image, so remove
				// it from the old group rather than changing its meaning in place.
				forget(item, group)
				group.splice(group.indexOf(item), 1)
			}
		}

		if (!target) {
			target = []
			groups.push(target)
		}
		target.push(meta)
		if (root) imageGroup = target
		if (key) byKey.set(key, { group: target, item: meta })
	}
	for (const source of sources) {
		// A new unkeyed list replaces inherited image groups. Already-replaced
		// ordinary metadata stays gone, including entries with shared explicit keys.
		if (groups.length && source.some(isUnkeyedImageRoot)) {
			imageGroup = undefined
			groups = groups.filter((group) => {
				if (group[0] && !isImageProperty(group[0])) return true
				for (const item of group) forget(item, group)
				return false
			})
		}
		for (const meta of source) add(meta)
	}
	return groups.flat()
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
	const fields = [rels.sort().join(' '), href]
	const preconnect = rels.includes('preconnect')
	if (preconnect) {
		// The document origin may be unknown. Preserve the two possible
		// cross-origin connection pools even when href looks same-origin.
		fields.push(
			getCrossOriginState(link) === 'anonymous' ? 'anonymous' : 'credentialed'
		)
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
			getCrossOriginState(link, modulepreload && !preload),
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
	item: BaseItem,
	isModule = false
): 'absent' | 'anonymous' | 'use-credentials' {
	if (!hasAttr(item, 'crossorigin')) return isModule ? 'anonymous' : 'absent'
	return String(item.crossorigin).toLowerCase() === 'use-credentials'
		? 'use-credentials'
		: 'anonymous'
}

const RESERVED_ATTRIBUTES = new Set([
	'innerHTML',
	'textContent',
	'priority',
	'tagName',
	'key'
])

export function renderAttrs(item: BaseItem | ContentItem): string {
	const attributes: string[] = []
	for (const [name, value] of Object.entries(item)) {
		if (
			RESERVED_ATTRIBUTES.has(name) ||
			!isValidAttributeName(name) ||
			value === null ||
			value === undefined
		)
			continue
		if (typeof value === 'boolean' && usesBooleanPresence(name)) {
			if (value) attributes.push(name)
		} else {
			attributes.push(`${name}="${escapeHtml(String(value))}"`)
		}
	}
	return attributes.join(' ')
}

function isValidAttributeName(key: string): boolean {
	return /^[^\s"'<>/=]+$/.test(key)
}

function getTagContent(item: BaseItem | ContentItem): string {
	if ('textContent' in item && item.textContent !== undefined) {
		const content = normalizeHtmlText(String(item.textContent))
		if (item.tagName === 'script') return escapeRawText(content, 'script')
		if (item.tagName === 'style') return escapeRawText(content, 'style')
		return escapeHtml(content)
	}

	return 'innerHTML' in item && item.innerHTML !== undefined
		? normalizeHtmlText(String(item.innerHTML))
		: ''
}

function escapeRawText(content: string, tagName: 'script' | 'style'): string {
	if (tagName === 'script' && hasUnsafeScriptTextContent(content)) {
		throw new Error(
			'script.textContent contains an HTML parser sequence that can consume the rest of the document. Use an external script or trusted innerHTML instead.'
		)
	}
	return content.replace(
		new RegExp(`</${tagName}(?=[\\t\\n\\f />]|$)`, 'gi'),
		(match) => `<\\/${match.slice(2)}`
	)
}

function hasUnsafeScriptTextContent(content: string): boolean {
	const firstComment = content.indexOf('<!--')
	if (firstComment < 0) return false
	let escaped = false
	for (let index = firstComment; index < content.length; index++) {
		if (!escaped && content.startsWith('<!--', index)) escaped = true
		else if (escaped && content.startsWith('-->', index)) escaped = false
		else if (
			escaped &&
			content[index] === '<' &&
			/^<script(?=[\t\n\r\f />])/i.test(content.slice(index, index + 8))
		)
			return true
	}
	return false
}

function normalizeHtmlText(content: string): string {
	// These are the bytes the HTML tokenizer exposes as element text for CSP.
	return content.replace(/\r\n?/g, '\n').replace(/\0/g, '\uFFFD')
}

function hasAttr(item: BaseItem | ContentItem, key: string): boolean {
	return (
		item[key] !== null &&
		item[key] !== undefined &&
		!(item[key] === false && usesBooleanPresence(key))
	)
}

function usesBooleanPresence(key: string): boolean {
	const name = key.toLowerCase()
	return (
		BOOLEAN_ATTRIBUTES.has(name) || BOOLEAN_CONVENIENCE_ATTRIBUTES.has(name)
	)
}

function hasNonEmptyAttr(item: BaseItem | ContentItem, key: string): boolean {
	return normaliseAttrValue(item[key]) !== ''
}

function attrEquals(value: unknown, expected: string): boolean {
	return normaliseAttrValue(value).toLowerCase() === expected
}

function getRelTokens(item: BaseItem | ContentItem): string[] {
	return normaliseAttrValue(item.rel).toLowerCase().split(/\s+/).filter(Boolean)
}

function normaliseAttrValue(value: unknown): string {
	return value === null || value === undefined ? '' : String(value).trim()
}

function getExplicitDeduplicationKey(item: BaseItem): string | undefined {
	const key = normaliseAttrValue(item.key)
	return key ? `key:${key}` : undefined
}

const HTML_ENTITIES: Record<string, string> = {
	'"': '&quot;',
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;'
}

function escapeHtml(str: string): string {
	if (!/["&<>]/.test(str)) return str
	return str.replace(/["&<>]/g, (match) => HTML_ENTITIES[match] ?? match)
}
