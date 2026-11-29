import { createSeoHead, type HeadItems } from '../src/main'

const article = createSeoHead({
	title: 'Article',
	description: 'A page with social metadata and external assets.',
	site: 'https://example.org',
	path: '/article',
	openGraph: { image: '/share.jpg' }
})

const assets: HeadItems = {
	link: [
		{ rel: 'stylesheet', href: 'https://cdn.example.org/site.css' },
		{ rel: 'preload', as: 'style', href: '/critical.css' },
		{ rel: 'preload', as: 'script', href: '/app.js' },
		{ rel: 'modulepreload', href: '/entry.js' },
		{ rel: 'modulepreload', as: 'style', href: '/theme.css' }
	],
	style: [{ textContent: 'article { color: rebeccapurple; }' }],
	script: [
		{ src: 'https://cdn.example.org/runtime.js' },
		{ textContent: 'window.headReady = true;' }
	],
	jsonLd: { '@type': 'Article', name: 'Article' }
}

export const typical = [article, assets]
export const gallery = [
	{
		title: 'Field notes',
		meta: [
			{ name: 'theme-color', content: '#137062' },
			{ property: 'og:image', content: 'https://example.org/cover.jpg' },
			{ property: 'og:image:alt', content: 'Field notes cover' },
			{ property: 'og:image:width', content: 1200 },
			{ property: 'og:image:height', content: 630 }
		]
	},
	createSeoHead({
		title: 'Coast walk',
		description: 'Looking towards the headland & lighthouse.',
		site: 'https://example.org',
		path: '/coast',
		openGraph: {
			type: 'article',
			image: [
				{ url: '/cape.jpg', alt: 'The cape', width: 1200, height: 630 },
				{ url: '/bay.jpg', alt: 'The bay', width: 900, height: 600 }
			]
		}
	}),
	assets
] satisfies HeadItems[]

export const layered = [
	...Array.from({ length: 8 }, (_, layer) => ({
		title: 'Layout',
		meta: Array.from({ length: 16 }, (_, index) => ({
			name: `field-${index}`,
			content: `layer-${layer}`
		})),
		link: [{ rel: 'canonical', href: `https://example.org/${layer}` }],
		script: [{ key: 'analytics', src: `/analytics-${layer}.js` }]
	})),
	...typical
]
