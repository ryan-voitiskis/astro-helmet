import {
	attrEquals,
	getCrossOriginState,
	getRelTokens,
	hasAttr,
	hasNonEmptyAttr,
	hasUnsafeScriptTextContent,
	normaliseAttrValue,
	VALID_MODULE_PRELOAD_AS_VALUES,
	VALID_PRELOAD_AS_VALUES
} from './attributes.js'
import { resolveBaseUrl, resolveResourceUrl } from './csp.js'
import { canonicalOgProperty } from './seo.js'
import type {
	BaseItem,
	ContentItem,
	HeadValidationIssue,
	HeadValidationOptions,
	JsonLdItem,
	LinkItem,
	MetaItem,
	NormalisedHeadItems,
	SerializedJsonLd,
	Tag,
	TagName
} from './main.js'

export function validateResolvedHeadItems(
	items: NormalisedHeadItems,
	options: HeadValidationOptions,
	jsonLd: SerializedJsonLd[]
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
	serialized: SerializedJsonLd[]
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

export type ResourceValidation = {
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

export function sortAndCheckResources(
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
			setBase(String(tag['href']), paths.get(tag) + '.href')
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
	const url = normaliseAttrValue(item[tagName === 'script' ? 'src' : 'href'])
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
		return getCrossOriginState(item, attrEquals(item['type'], 'module'))
	const rels = getRelTokens(item)
	const as = normaliseAttrValue(item['as']).toLowerCase()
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
