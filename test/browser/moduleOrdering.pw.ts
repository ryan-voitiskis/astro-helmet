import { expect, test } from '@playwright/test'
import { renderHead } from '../../src/main'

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
