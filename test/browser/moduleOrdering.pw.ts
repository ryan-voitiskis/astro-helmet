import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
	externalScript,
	modulepreload,
	renderHead,
	validateHeadItems
} from '../../src/main'

test('resolves mapped imports and starts modules and deferred classics in declared order', async ({
	page
}) => {
	const head = renderHead({
		title: 'Module order',
		link: [{ rel: 'modulepreload', href: '/main.mjs' }],
		script: [
			{
				type: 'importmap',
				textContent: JSON.stringify({ imports: { fixture: '/mapped.mjs' } })
			},
			{ defer: true, src: '/setup.js' },
			{ type: 'module', src: '/main.mjs' },
			{ defer: true, src: '/finish.js' },
			{ type: 'module', async: true, src: '/async.mjs' }
		]
	})
	const scripts: Record<string, string> = {
		'/setup.js': 'document.documentElement.dataset.order = "setup"',
		'/mapped.mjs': 'export const name = "mapped"',
		'/main.mjs':
			'import { name } from "fixture"; document.documentElement.dataset.order += "," + name;',
		'/finish.js': 'document.documentElement.dataset.order += ",finish"',
		'/async.mjs':
			'import { name } from "fixture"; document.documentElement.dataset.async = name;'
	}

	await page.route('http://helmet.test/**', async (route) => {
		const path = new URL(route.request().url()).pathname
		if (path === '/') {
			await route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html><head>${head}</head><body></body></html>`
			})
		} else if (path in scripts) {
			await route.fulfill({
				contentType: 'text/javascript',
				body: scripts[path]
			})
		} else {
			await route.fulfill({ status: 404 })
		}
	})
	await page.goto('http://helmet.test/')
	await expect(page.locator('html')).toHaveAttribute(
		'data-order',
		'setup,mapped,finish'
	)
	await expect(page.locator('html')).toHaveAttribute('data-async', 'mapped')
})

test('loads a cross-origin module with integrity and implicit CORS', async ({
	page
}) => {
	const documentUrl = new URL('https://page.example/')
	const url = 'https://cdn.example/app.mjs'
	const body = 'document.documentElement.dataset.module = import.meta.url'
	const integrity =
		'sha384-' + createHash('sha384').update(body).digest('base64')
	const items = {
		title: 'Module integrity',
		link: [modulepreload(url, { integrity })],
		script: [externalScript(url, { type: 'module', integrity })]
	}
	const head = renderHead(items)
	expect(head).not.toContain('crossorigin')
	await page.route(url, (route) =>
		route.fulfill({
			contentType: 'text/javascript',
			headers: { 'Access-Control-Allow-Origin': documentUrl.origin },
			body
		})
	)
	await page.route(documentUrl.href, (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html><head>${head}</head><body></body></html>`
		})
	)
	await page.goto(documentUrl.href)
	for (const tag of ['link[rel="modulepreload"]', 'script[type="module"]'])
		await expect(page.locator(tag)).toHaveAttribute('integrity', integrity)
	await expect(page.locator('html')).toHaveAttribute('data-module', url)
	expect(
		validateHeadItems(items, {
			documentUrl,
			requireDescription: false,
			requireSri: true
		})
	).toEqual([])
})
