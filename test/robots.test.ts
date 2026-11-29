import { describe, expect, it } from 'vitest'
import { createSeoHead, validateHeadItems } from '../src/main'

describe('robots shortcuts', () => {
	it.each([
		'max-image-preview:large',
		'INDEX, FOLLOW, max-snippet:100',
		'all, max-snippet:100'
	])('applies exclusion shortcuts to string directives %s', (robots) => {
		const head = createSeoHead({
			title: 'Private',
			robots,
			noindex: true,
			nofollow: true
		})
		const content = String(
			head.meta?.find((meta) => meta.name === 'robots')?.content
		)
		expect(content.split(', ')).toContain('noindex')
		expect(content.split(', ')).toContain('nofollow')
		expect(content.toLowerCase().split(', ')).not.toContain('index')
		expect(content.toLowerCase().split(', ')).not.toContain('follow')
		expect(content.toLowerCase().split(', ')).not.toContain('all')
	})

	it('retains unrelated directives and resolves explicit opt-in against none', () => {
		const content = createSeoHead({
			title: 'Public',
			robots: 'none, max-snippet:50',
			noindex: false
		}).meta?.[0].content
		expect(content).toBe('nofollow, max-snippet:50, index')
	})

	it('keeps restrictive indexing directives when only following is overridden', () => {
		const content = createSeoHead({
			title: 'Conflict',
			robots: 'index, noindex, max-snippet:50',
			nofollow: true
		}).meta?.[0].content
		expect(content).toBe('index, noindex, max-snippet:50, nofollow')
	})

	it('applies an explicit shortcut to directives in robots.extra', () => {
		const { meta } = createSeoHead({
			title: 'Article',
			robots: { maxSnippet: 40, extra: ['NONE', 'max-image-preview:large'] },
			noindex: false
		})
		expect(meta?.[0].content).toBe(
			'index, max-snippet:40, nofollow, max-image-preview:large'
		)
	})

	it('recognizes the none shorthand during canonical validation without rewriting it', () => {
		const head = createSeoHead({
			title: 'Article',
			robots: 'NONE',
			canonical: 'https://example.com/article'
		})
		expect(head.meta?.[0].content).toBe('NONE')
		expect(validateHeadItems(head)).toContainEqual(
			expect.objectContaining({ code: 'canonical-with-noindex' })
		)
	})

	it('preserves a string exactly when no shortcut is supplied', () => {
		expect(
			createSeoHead({ title: 'Page', robots: 'INDEX, follow' }).meta?.[0]
				.content
		).toBe('INDEX, follow')
	})
})
