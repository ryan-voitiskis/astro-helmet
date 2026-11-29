import type { HeadItems, HelmetOptions, PreparedHead } from './src/main.js'

declare const Helmet: (
	props:
		| {
				headItems: HeadItems | HeadItems[]
				options?: HelmetOptions
				prepared?: never
		  }
		| { prepared: PreparedHead; headItems?: never; options?: never }
) => unknown

export default Helmet

export {
	createSeoHead,
	dnsPrefetch,
	externalScript,
	modulepreload,
	preconnect,
	preload,
	preloadFont,
	preloadImage,
	prepareHead,
	stylesheet,
	validateHeadItems
} from './src/main.js'

export type {
	AlternateLink,
	CrossOrigin,
	ExternalScriptOptions,
	FetchPriority,
	HeadItems,
	HeadValidationCode,
	HeadValidationIssue,
	HeadValidationOptions,
	HeadValidationSeverity,
	HelmetOptions,
	JsonLdItem,
	LinkItem,
	MetaItem,
	ModulePreloadAs,
	ModulePreloadOptions,
	NoscriptItem,
	OpenGraphOptions,
	PreloadAs,
	PreloadFontOptions,
	PreloadImageOptions,
	PreloadOptions,
	PreparedHead,
	ReferrerPolicy,
	ResponsivePreloadImageOptions,
	ResourceHintOptions,
	RobotsOptions,
	ScriptItem,
	SeoHeadOptions,
	SeoImage,
	StyleItem,
	StylesheetOptions,
	Tag,
	TwitterOptions
} from './src/main.js'
