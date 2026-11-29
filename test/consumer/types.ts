import Helmet, {
	externalScript,
	modulepreload,
	preload,
	preconnect,
	prepareHead,
	type HeadItems,
	type HelmetOptions,
	type PreparedHead
} from 'astro-helmet'

const options: HelmetOptions = {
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
Helmet({ headItems: head, options })
// @ts-expect-error options apply when preparing the head
Helmet({ prepared, options })
// @ts-expect-error use one input form
Helmet({ prepared, headItems: head })
// @ts-expect-error defer uses a boolean
externalScript('/app.js', { defer: 'false' })
// @ts-expect-error only valid CORS modes are accepted
preconnect('/origin', { crossorigin: 'sometimes' })
// @ts-expect-error fetchpriority accepts high, low or auto
preload('/cover.jpg', { as: 'image', fetchpriority: 'urgent' })
