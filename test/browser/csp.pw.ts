import { expect, test } from '@playwright/test'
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
