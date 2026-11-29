import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { expect, test } from '@playwright/test'

import { preloadImage, renderHead } from '../../src/main'

const png = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
	'base64'
)

async function listen(server: Server): Promise<string> {
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

test('preserves and reuses image preloads across distinct CORS modes', async ({
	page
}) => {
	const modes: (string | string[] | undefined)[] = []
	const assets = createServer((request, response) => {
		if (request.url !== '/image.png') {
			response.writeHead(404).end()
			return
		}
		modes.push(request.headers['sec-fetch-mode'])
		response.writeHead(200, {
			'Content-Type': 'image/png',
			'Cache-Control': 'no-store',
			'Access-Control-Allow-Origin': '*'
		})
		response.end(png)
	})
	const src = `${await listen(assets)}/image.png`
	const head = renderHead({
		title: 'CORS preloads',
		link: [
			preloadImage(src, { crossorigin: false }),
			preloadImage(src, { crossorigin: '' })
		]
	})
	const documentServer = createServer((_request, response) => {
		response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
		response.end(
			`<!doctype html><html><head>${head}</head><body></body></html>`
		)
	})
	try {
		await page.goto(await listen(documentServer))
		const hints = page.locator('link[rel="preload"]')
		await expect(hints).toHaveCount(2)
		await expect(page.locator('link[rel="preload"][crossorigin]')).toHaveCount(
			1
		)
		// Browsers can preload one or both modes before the consumers exist.
		await expect.poll(() => modes.length).toBeGreaterThan(0)
		await page.evaluate(async (url) => {
			await Promise.all(
				[false, true].map(async (cors) => {
					const image = new Image()
					if (cors) image.crossOrigin = 'anonymous'
					image.src = url
					document.body.append(image)
					await image.decode()
				})
			)
		}, src)
		expect(modes.sort()).toEqual(['cors', 'no-cors'])
	} finally {
		await Promise.all(
			[documentServer, assets].map((server) => {
				server.closeAllConnections()
				return new Promise<void>((resolve, reject) =>
					server.close((error) => (error ? reject(error) : resolve()))
				)
			})
		)
	}
})
