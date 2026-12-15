import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { expect, test } from '@playwright/test'

import { preloadImage, renderHead, validateHeadItems } from '../../src/main'

const transparentPng = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
	'base64'
)
const density = '/hero.png 1x, /hero@2x.png 2x'
const cdnImage = '/cdn/w_1280,q_auto/hero.png'
const cdnDensity = `/hero.png 1x, ${cdnImage} 2x`
const width = '/small.png 320w, /large.png 640w'

for (const scenario of [
	{
		name: 'density at DPR 1',
		dpr: 1,
		hint: density,
		image: density,
		early: '/hero.png',
		selected: '/hero.png'
	},
	{
		name: 'density at DPR 2',
		dpr: 2,
		hint: density,
		image: density,
		early: '/hero@2x.png',
		selected: '/hero@2x.png'
	},
	{
		name: 'a comma in a CDN path without a 1x candidate',
		dpr: 1,
		hint: `${cdnImage} 2x`,
		image: `${cdnImage} 2x`,
		early: cdnImage,
		selected: '/hero.png',
		warnings: ['responsive-image-missing-1x']
	},
	{
		name: 'a comma in a CDN path with the 1x fallback included',
		dpr: 1,
		hint: cdnDensity,
		image: cdnDensity,
		early: '/hero.png',
		selected: '/hero.png'
	},
	{
		name: 'width descriptors with sizes',
		dpr: 2,
		hint: width,
		image: width,
		sizes: '320px',
		early: '/large.png',
		selected: '/large.png'
	},
	{
		name: 'a mismatching source set',
		dpr: 1,
		hint: density,
		image: '/other.png 1x',
		early: '/hero.png',
		selected: '/other.png'
	},
	{
		name: 'an image without a preload',
		dpr: 1,
		image: density,
		selected: '/hero.png'
	}
]) {
	test.describe(scenario.name, () => {
		test.use({ deviceScaleFactor: scenario.dpr })

		test('discovers the expected image before and after body delivery', async ({
			page
		}) => {
			const { hint, image, sizes, early, selected } = scenario
			const items = {
				title: 'Responsive preload',
				link: hint
					? [preloadImage({ imagesrcset: hint, imagesizes: sizes })]
					: []
			}
			const head = renderHead(items)
			const requests: string[] = []
			let earlyRequest: string | undefined
			let documentResponse: ServerResponse | undefined

			function finishDocument() {
				documentResponse?.end(
					`<body><img id="hero" src="/hero.png" srcset="${image}" ${sizes ? `sizes="${sizes}"` : ''} alt=""></body></html>`
				)
				documentResponse = undefined
			}

			const server = createServer((request, response) => {
				const path = request.url
				if (path === '/') {
					documentResponse = response
					response.writeHead(200, {
						'Content-Type': 'text/html; charset=utf-8',
						'X-Content-Type-Options': 'nosniff'
					})
					// Flush enough HTML to start all parsers while the body is withheld.
					// The control page signals that its head was parsed without an image.
					response.write(
						`<!doctype html><html><head>${head}${hint ? '' : '<script>fetch("/release")</script>'}</head>${' '.repeat(2048)}`
					)
				} else if (path?.endsWith('.png')) {
					requests.push(path)
					if (documentResponse) {
						earlyRequest = path
						finishDocument()
					}
					response.writeHead(200, {
						'Content-Type': 'image/png',
						'Cache-Control': 'no-store'
					})
					response.end(transparentPng)
				} else if (path === '/release') {
					finishDocument()
					response.writeHead(204).end()
				} else {
					response.writeHead(404).end()
				}
			})
			await new Promise<void>((resolve) =>
				server.listen(0, '127.0.0.1', resolve)
			)
			const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
			try {
				await page.goto(origin, { timeout: 10_000 })
				expect(earlyRequest).toBe(early)
				const loaded = await page
					.locator('#hero')
					.evaluate(async (img: HTMLImageElement) => {
						await img.decode()
						return img.currentSrc
					})
				expect(loaded).toBe(origin + selected)
				expect(requests).toEqual(
					early && early !== selected ? [early, selected] : [selected]
				)
				const issues = validateHeadItems(items, { requireDescription: false })
				expect(issues.map(({ code }) => code)).toEqual(scenario.warnings ?? [])
			} finally {
				server.closeAllConnections()
				await new Promise<void>((resolve, reject) =>
					server.close((error) => (error ? reject(error) : resolve()))
				)
			}
		})
	})
}
