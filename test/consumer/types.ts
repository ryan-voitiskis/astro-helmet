import Helmet, {
	createSeoHead,
	externalScript,
	modulepreload,
	preconnect,
	preload,
	preloadFont,
	preloadImage,
	prepareHead,
	stylesheet,
	validateHeadItems,
	type HeadItems,
	type HeadValidationIssue,
	type HelmetOptions,
	type ModulePreloadOptions,
	type PreparedHead
} from 'astro-helmet'

const options: HelmetOptions = {
	csp: true,
	applyPriority: (tag) => ({ ...tag, priority: 10 }),
	baseUrl: new URL('https://cdn.example/assets/'),
	validate: { requireSri: true, documentUrl: 'https://page.example/' }
}
const head: HeadItems = {
	title: 'Consumer',
	link: [
		preload('/app.js', { as: 'script', crossorigin: false }),
		modulepreload('/theme.css', { as: 'style' }),
		preconnect('https://cdn.example', { crossorigin: '' })
	],
	script: [
		externalScript('/app.js', {
			defer: true,
			crossorigin: false,
			'data-tracker': 'site'
		})
	]
}
const prepared: PreparedHead = await prepareHead(
	{ url: new URL('https://example.com/') },
	head,
	options
)
Helmet({ prepared })
// @ts-expect-error raw strings are not prepared heads
Helmet({ prepared: { html: '<title>Unprepared</title>', omitHeadTags: false } })
Helmet({ headItems: head, options })
// @ts-expect-error options apply when preparing the head
Helmet({ prepared, options })
// @ts-expect-error use one input form
Helmet({ prepared, headItems: head })
// @ts-expect-error defer uses a boolean
externalScript('/app.js', { defer: 'false' })
// @ts-expect-error the string "false" would skip this script in module browsers
externalScript('/app.js', { nomodule: 'false' })
// @ts-expect-error the string "false" would disable this stylesheet
stylesheet('/theme.css', { disabled: 'false' })
for (const value of [true, false, '', 'nomodule', null, undefined] as const)
	externalScript('/legacy.js', { nomodule: value })
for (const value of [true, false, '', 'disabled', null, undefined] as const)
	stylesheet('/theme.css', { disabled: value })
const css = { disabled: '' }
const legacy = { nomodule: 'nomodule' }
stylesheet('/theme.css', css)
externalScript('/legacy.js', legacy)
// @ts-expect-error only valid CORS modes are accepted
preconnect('/origin', { crossorigin: 'sometimes' })
// @ts-expect-error fetchpriority accepts high, low or auto
preload('/cover.jpg', { as: 'image', fetchpriority: 'urgent' })

const headItems: HeadItems = createSeoHead({
	title: 'Typed consumer',
	description: 'Typed consumer description',
	site: 'https://example.com',
	path: '/typed',
	openGraph: {
		image: {
			url: '/og.jpg',
			alt: 'OG image'
		}
	}
})
headItems.link = [
	preconnect('https://cdn.example.com'),
	preloadFont('/Inter.woff2', { type: 'font/woff2' }),
	preloadImage({
		imagesrcset: '/hero-640.jpg 640w, /hero-1280.jpg 1280w',
		imagesizes: '100vw',
		fetchpriority: 'high'
	})
]
// @ts-expect-error href-less responsive image preloads need imagesrcset
preloadImage({ imagesizes: '100vw' })
// Known fields stay typed alongside open-ended HTML attributes.
externalScript('/app.js', { defer: false, nonce: 'abc', 'data-custom': 2 })
interface AppScripts {
	defer: boolean
	'data-mode': string
}
const appScripts: AppScripts = { defer: true, 'data-mode': 'release' }
externalScript('/entry.js', appScripts)
stylesheet('/theme.css', { crossorigin: '', 'data-custom': true })
preconnect('/origin', { fetchpriority: 'high', priority: 2 })
preloadFont('/font.woff2', { crossorigin: false })
preloadImage({ href: '/fallback.jpg', imagesrcset: '/a.jpg 1x' })
// @ts-expect-error the source is positional
externalScript('/app.js', { src: '/other.js' })
// @ts-expect-error crossorigin is an enumerated HTML attribute
stylesheet('/theme.css', { crossorigin: 'sometimes' })
// @ts-expect-error the URL is positional
stylesheet('/theme.css', { href: '/other.css' })
// @ts-expect-error fetchpriority is an enumerated HTML attribute
preconnect('/origin', { fetchpriority: 17 })
// @ts-expect-error the image helper owns the destination
preloadImage('/hero.jpg', { as: 'font' })
// @ts-expect-error the font helper owns the relation
preloadFont('/font.woff2', { rel: 'stylesheet' })
const moduleOptions: ModulePreloadOptions = { as: 'style' }
headItems.link.push(modulepreload('/styles.css', moduleOptions))
// @ts-expect-error image is not a module preload destination
modulepreload('/image.png', { as: 'image' })
// @ts-expect-error video is not a standard preload destination
preload('/movie.mp4', { as: 'video' })
const validationOptions =
	typeof options.validate === 'object' ? options.validate : undefined
const issues: HeadValidationIssue[] = validateHeadItems(
	headItems,
	validationOptions
)
void issues
