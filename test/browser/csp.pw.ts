import { expect, test } from '@playwright/test'
import { createHash } from 'node:crypto'
import { prepareHead } from '../../src/main'

test('applies the registered policy to transformed inline code with CRLF line endings', async ({
	page
}) => {
	const scripts: string[] = []
	const styles: string[] = []
	const url = new URL('https://fixture.example/')
	const head = await prepareHead(
		{
			url,
			csp: {
				insertScriptHash: (hash) => scripts.push(`'${hash}'`),
				insertStyleHash: (hash) => styles.push(`'${hash}'`),
				insertScriptResource() {},
				insertStyleResource() {}
			}
		},
		{
			title: 'CSP',
			script: [
				{
					textContent: 'document.documentElement.dataset.fixture = "original";'
				}
			],
			style: [{ textContent: 'body { color: black; }' }]
		},
		{
			csp: true,
			validate: false,
			applyPriority: (tag) => ({
				...tag,
				priority: 0,
				...(tag.tagName === 'script'
					? {
							textContent:
								'document.documentElement.dataset.fixture =\r\n"transformed";'
						}
					: {}),
				...(tag.tagName === 'style'
					? { textContent: 'body {\r\ncolor: rgb(1, 2, 3);\r}' }
					: {})
			})
		}
	)

	await page.route(url.href, (route) =>
		route.fulfill({
			contentType: 'text/html',
			headers: {
				'Content-Security-Policy': `script-src ${scripts.join(' ')}; style-src ${styles.join(' ')}`
			},
			body: `<!doctype html><html><head>${head.html}</head><body>Fixture</body></html>`
		})
	)
	await page.goto(url.href)
	await expect(page.locator('html')).toHaveAttribute(
		'data-fixture',
		'transformed'
	)
	await expect(page.locator('body')).toHaveCSS('color', 'rgb(1, 2, 3)')
})

test('resolves a layout base and verifies external script integrity under CSP', async ({
	page
}) => {
	const pageUrl = new URL('https://page.example/')
	const baseUrl = 'https://assets.example/files/'
	const accepted = 'document.documentElement.dataset.verified = "yes"'
	const changed = 'document.documentElement.dataset.revised = "yes"'
	const integrity =
		'sha384-' + createHash('sha384').update(accepted).digest('base64')
	const sources: string[] = []
	const head = await prepareHead(
		{
			url: pageUrl,
			csp: {
				insertScriptResource(source) {
					sources.push(source)
				},
				insertStyleResource() {},
				insertScriptHash() {},
				insertStyleHash() {}
			}
		},
		{
			title: 'Integrity',
			base: [{ href: 'https://ignored.example/' }],
			script: [
				{ src: 'verified.js', integrity, crossorigin: 'anonymous' },
				{ src: 'revised.js', integrity, crossorigin: 'anonymous' }
			]
		},
		{ csp: true, baseUrl, validate: false }
	)
	expect(sources).toEqual(['https://assets.example'])
	const requests = new Set<string>()
	await page.route(baseUrl + '*.js', (route) => {
		const path = new URL(route.request().url()).pathname
		requests.add(path)
		return route.fulfill({
			contentType: 'application/javascript',
			headers: { 'Access-Control-Allow-Origin': pageUrl.origin },
			body: path.endsWith('verified.js') ? accepted : changed
		})
	})
	await page.route(pageUrl.href, (route) =>
		route.fulfill({
			contentType: 'text/html',
			headers: { 'Content-Security-Policy': `script-src ${sources.join(' ')}` },
			body: `<!doctype html><html><head><base href="${baseUrl}">${head.html}</head><body>Integrity</body></html>`
		})
	)
	await page.goto(pageUrl.href)
	expect([...requests].sort()).toEqual([
		'/files/revised.js',
		'/files/verified.js'
	])
	await expect(page.locator('html')).toHaveAttribute('data-verified', 'yes')
	await expect(page.locator('html')).not.toHaveAttribute('data-revised', 'yes')
})
