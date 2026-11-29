import { bench, describe } from 'vitest'
import { prepareHead } from '../src/main'
import { gallery, layered, typical } from './fixtures'

const context = {
	url: new URL('https://example.org/article'),
	csp: {
		insertScriptHash() {},
		insertStyleHash() {},
		insertScriptResource() {},
		insertStyleResource() {}
	}
}

for (const [name, items] of Object.entries({ typical, layered, gallery })) {
	describe(name, () => {
		bench('render', async () => {
			await prepareHead(context, items, { validate: false })
		})
		bench('render and register CSP', async () => {
			await prepareHead(context, items, { csp: true, validate: false })
		})
	})
}
