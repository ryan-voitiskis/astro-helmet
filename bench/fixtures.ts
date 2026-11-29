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
