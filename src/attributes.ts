import type { BaseItem, ContentItem, Tag } from './main.js'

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

export type ModulePreloadAs = (typeof MODULE_PRELOAD_AS_VALUES)[number]
export type PreloadAs = (typeof PRELOAD_AS_VALUES)[number]

export const VALID_PRELOAD_AS_VALUES = new Set<string>(PRELOAD_AS_VALUES)
export const VALID_MODULE_PRELOAD_AS_VALUES = new Set<string>(
	MODULE_PRELOAD_AS_VALUES
)
export const SCRIPT_LIKE_MODULES = new Set<string>(SCRIPT_LIKE_DESTINATIONS)

export function deduplicateKeyedItems<T extends BaseItem>(
	items: T[],
	keyFor: (item: T) => string | undefined = getExplicitDeduplicationKey
): T[] {
	// Numeric slots are unique to keyless items. All matching keys are strings.
	const ordered = new Map<string | number, T>()
	for (const item of items) ordered.set(keyFor(item) ?? ordered.size, item)
	return [...ordered.values()]
}

export function getCrossOriginState(
	item: BaseItem,
	isModule = false
): 'absent' | 'anonymous' | 'use-credentials' {
	if (!hasAttr(item, 'crossorigin')) return isModule ? 'anonymous' : 'absent'
	return String(item['crossorigin']).toLowerCase() === 'use-credentials'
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

export function getTagContent(item: Tag): string {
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

export function hasUnsafeScriptTextContent(content: string): boolean {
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

export function hasAttr(item: BaseItem | ContentItem, key: string): boolean {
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

export function hasNonEmptyAttr(
	item: BaseItem | ContentItem,
	key: string
): boolean {
	return normaliseAttrValue(item[key]) !== ''
}

export function attrEquals(value: unknown, expected: string): boolean {
	return normaliseAttrValue(value).toLowerCase() === expected
}

export function getRelTokens(item: BaseItem | ContentItem): string[] {
	return normaliseAttrValue(item['rel'])
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
}

export function normaliseAttrValue(value: unknown): string {
	return value === null || value === undefined ? '' : String(value).trim()
}

export function getExplicitDeduplicationKey(
	item: BaseItem
): string | undefined {
	const key = normaliseAttrValue(item.key)
	return key ? `key:${key}` : undefined
}

const HTML_ENTITIES: Record<string, string> = {
	'"': '&quot;',
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;'
}

export function escapeHtml(str: string): string {
	if (!/["&<>]/.test(str)) return str
	return str.replace(/["&<>]/g, (match) => HTML_ENTITIES[match] ?? match)
}
