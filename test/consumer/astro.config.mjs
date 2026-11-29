import { defineConfig } from 'astro/config'
import staticCsp from 'astro-helmet/static-csp'
import process from 'node:process'

// Consumers on Astro 4/5 build only the static fixture and have no adapter.
const adapterPackage = '@astrojs/node'
const node =
	process.env.HELMET_CONSUMER_SSR === 'true'
		? (await import(adapterPackage)).default
		: undefined

export default defineConfig({
	site: 'https://example.com',
	...(node && { output: 'server', adapter: node({ mode: 'middleware' }) }),
	...(process.env.HELMET_CONSUMER_POLICY && {
		[process.env.HELMET_CONSUMER_POLICY]: { csp: true },
		integrations: [staticCsp()]
	})
})
