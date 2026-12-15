import {
	attrEquals,
	deduplicateKeyedItems,
	escapeHtml,
	getCrossOriginState,
	getExplicitDeduplicationKey,
	getRelTokens,
	getTagContent,
	hasAttr,
	hasNonEmptyAttr,
	normaliseAttrValue,
	renderAttrs,
	SCRIPT_LIKE_MODULES,
	type PRELOAD_AS_VALUES,
	type MODULE_PRELOAD_AS_VALUES
} from './attributes.js'
import { collectCsp, type CspContext } from './csp.js'
import { deduplicateMetaItems } from './seo.js'
import {
	sortAndCheckResources,
	validateResolvedHeadItems,
	type ResourceValidation
} from './validation.js'

export { renderAttrs }
export { createSeoHead } from './seo.js'

const DEFAULT_CHARSET = { charset: 'UTF-8' }
const DEFAULT_VIEWPORT = {
	name: 'viewport',
	content: 'width=device-width, initial-scale=1'
}

export type TagName =
	'title' | 'base' | 'meta' | 'link' | 'style' | 'script' | 'noscript'

type ItemOptions = {
	key?: string
	priority?: number
}

type CustomAttributes = {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	[key: string]: any
}

export type BaseItem = ItemOptions & CustomAttributes

type ContentAttributes = {
	innerHTML?: string
	textContent?: string
}

export type ContentItem = BaseItem & ContentAttributes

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

export type NormalisedHeadItems = Required<Omit<HeadItems, 'jsonLd'>> & {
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

export type SerializedJsonLd = { content: string } | { error: unknown }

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

export function validateHeadItems(
	headItems: HeadItems | HeadItems[],
	options: HeadValidationOptions = {}
): HeadValidationIssue[] {
	const items = resolveHeadItems(headItems)
	const issues = validateResolvedHeadItems(
		items,
		options,
		items.jsonLd.map(serializeJsonLd)
	)
	const resources = (['base', 'link', 'script'] as const).flatMap((tagName) =>
		items[tagName].map((item) => applyPriorityDefault({ ...item, tagName }))
	)
	sortAndCheckResources(resources, { options, issues })
	return issues
}

function toUrlString(value: string | URL): string {
	return value instanceof URL ? value.toString() : String(value)
}

function escapeJsonLd(json: string): string {
	return json.replace(/</g, '\\u003c')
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
