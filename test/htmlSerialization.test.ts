import { defaultTreeAdapter, parseFragment } from 'parse5'
import { describe, expect, it } from 'vitest'
import { renderHead, type HeadItems } from '../src/main'

function elements(head: HeadItems) {
	return parseFragment(renderHead(head)).childNodes.filter(
		defaultTreeAdapter.isElementNode
	)
}

describe('HTML serialization', () => {
	it.each([true, false])(
		'preserves %s in metadata, ARIA and data attributes',
		(value) => {
			const nodes = elements({
				title: 'Booleans',
				meta: [
					{
						name: 'flag',
						content: value,
						'aria-hidden': value,
						'data-active': value
					}
				],
				link: [
					{
						rel: 'stylesheet',
						href: '/style.css',
						hidden: value,
						disabled: value
					}
				]
			})
			const meta = nodes.find((node) =>
				node.attrs.some((attr) => attr.value === 'flag')
			)
			for (const key of ['content', 'aria-hidden', 'data-active'])
				expect(meta?.attrs).toContainEqual({ name: key, value: String(value) })
			const link = nodes.find((node) => node.tagName === 'link')
			for (const key of ['disabled', 'hidden'])
				expect(
					link?.attrs.some((attr) => attr.name === key && attr.value === '')
				).toBe(value)
		}
	)

	it('preserves enumerated attribute keywords', () => {
		const nodes = elements({
			title: 'Keywords',
			meta: [{ name: 'flag', hidden: 'until-found', content: false }]
		})
		expect(
			nodes.find((node) => node.attrs.some((attr) => attr.value === 'flag'))
				?.attrs
		).toContainEqual({ name: 'hidden', value: 'until-found' })
	})

	it.each(['script', 'style'] as const)(
		'preserves the case of literal %s names and longer element names',
		(tag) => {
			const name = tag.toUpperCase()
			const code = `/* See </${name}> and </${name}-example>. */`
			const html = renderHead({
				title: 'Syntax guide',
				[tag]: [{ textContent: code }]
			})
			expect(html).toContain(`/* See <\\/${name}> and </${name}-example>. */`)
		}
	)

	it.each(['innerHTML', 'textContent'] as const)(
		'normalizes HTML text in %s exactly as the browser reads it',
		(field) => {
			const value = '/* one\rtwo\r\nthree\nfour\0 */'
			const normalized = '/* one\ntwo\nthree\nfour\uFFFD */'
			const head = {
				title: 'Multiline text',
				style: [{ [field]: value }],
				script: [{ [field]: value }]
			}
			for (const tag of ['script', 'style']) {
				const node = elements(head).find((node) => node.tagName === tag)
				const text = node?.childNodes[0]
				expect(text && defaultTreeAdapter.isTextNode(text) && text.value).toBe(
					normalized
				)
				expect(renderHead(head)).toContain(`<${tag}>${normalized}</${tag}>`)
			}
		}
	)

	it('accepts a closed HTML comment in a script example followed by an element name', () => {
		const code =
			'const caption = "<!-- example -->"; const element = "<script>";'
		expect(
			renderHead({ title: 'Guide', script: [{ textContent: code }] })
		).toContain(code)
	})
})
