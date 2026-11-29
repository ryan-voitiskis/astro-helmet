import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'
import { defineConfig } from 'astro/config'
import node from '@astrojs/node'

const serverMode = process.env.HELMET_FIXTURE_SSR

export default defineConfig({
	...(serverMode && {
		output: 'server',
		adapter: node({
			mode: 'middleware',
			experimentalDisableStreaming: serverMode === 'buffered'
		})
	}),
	security: {
		csp: true
	},
	vite: {
		resolve: {
			alias: {
				'astro-helmet': fileURLToPath(
					new URL('../../../index.ts', import.meta.url)
				)
			}
		}
	}
})
