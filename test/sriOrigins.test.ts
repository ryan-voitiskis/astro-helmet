import { describe, expect, it } from 'vitest'
import {
	validateHeadItems,
	type HeadItems,
	type HeadValidationOptions
} from '../src/main'

function issues(head: HeadItems, options: HeadValidationOptions = {}) {
	return validateHeadItems(
		{ title: 'Resources', ...head },
		{
			requireDescription: false,
			requireSri: true,
			...options
		}
	).map(({ code, path }) => [code, path])
}

const documentUrl = 'https://page.example/article/'
const cdn = 'https://cdn.example/static/'
describe('subresource integrity and effective origins', () => {
	it('uses anonymous CORS by default for modules and still checks their integrity', () => {
		const integrity = 'sha384-example'
		expect(
			issues(
				{
					link: [
						{ rel: 'MODULEPRELOAD', href: cdn + 'app.js', integrity },
						{ rel: 'modulepreload', href: cdn + 'unchecked.js' },
						{ rel: 'stylesheet', href: cdn + 'theme.css', integrity },
						{
							rel: 'preload',
							as: 'script',
							href: cdn + 'classic.js',
							integrity
						}
					],
					script: [
						{
							type: 'MODULE',
							src: cdn + 'app.js',
							integrity,
							crossorigin: false
						},
						{ type: 'module', src: cdn + 'unchecked.js' },
						{ src: cdn + 'classic.js', integrity }
					]
				},
				{ documentUrl }
			)
		).toEqual([
			['sri-missing-crossorigin', 'script[2]'],
			['sri-missing-crossorigin', 'link[2]'],
			['missing-sri', 'link[1]'],
			['sri-missing-crossorigin', 'link[3]'],
			['missing-sri', 'script[1]']
		])
	})

	it.each([{ documentUrl }, { baseUrl: documentUrl }])(
		'resolves in fetch order with a known document: %j',
		(origin) => {
			expect(
				issues(
					{
						base: [{ href: '//cdn.example/static/' }],
						link: [
							{ rel: 'stylesheet', href: 'early.css', priority: -10 },
							{
								rel: 'stylesheet',
								href: '/theme.css',
								integrity: 'sha384-example'
							},
							{ rel: 'stylesheet', href: 'https://page.example/site.css' }
						],
						script: [
							{ src: 'app.js' },
							{
								src: 'https://cdn.example/sri.js',
								integrity: 'sha384-example',
								crossorigin: ''
							}
						]
					},
					origin
				)
			).toEqual([
				['missing-sri', 'script[0]'],
				['sri-missing-crossorigin', 'link[1]']
			])
		}
	)

	it('uses an earlier layout base when the document URL is supplied separately', () => {
		expect(
			issues(
				{ base: [{ href: '/local/' }], script: [{ src: 'app.js' }] },
				{ documentUrl, baseUrl: cdn }
			)
		).toEqual([['missing-sri', 'script[0]']])
	})

	it('checks absolute and network-path resources even without a document URL', () => {
		expect(
			issues({
				script: [
					{ src: 'relative.js' },
					{ src: '//cdn.example/script.js' },
					{ src: cdn + 'absolute.js' }
				]
			})
		).toEqual([
			['missing-sri', 'script[1]'],
			['missing-sri', 'script[2]']
		])
		expect(
			issues(
				{
					base: [{ href: cdn }],
					script: [{ src: 'relative.js', integrity: 'sha384-example' }]
				},
				{ requireSri: false }
			)
		).toEqual([['sri-missing-crossorigin', 'script[0]']])
	})

	it.each(['//[', 'data:text/plain,example'])(
		'reports an unusable first base and resolves independent URLs: %s',
		(href) => {
			const head = {
				base: [{ href }],
				script: [
					{ src: 'local.js' },
					{ src: cdn + 'remote.js' },
					{ src: '//[' }
				]
			}
			expect(issues(head, { documentUrl })).toEqual([
				['invalid-url', 'base[0].href'],
				['missing-sri', 'script[1]'],
				['invalid-url', 'script[2]']
			])
		}
	)

	it('reports an invalid manual base or standalone document option at its own path', () => {
		expect(
			issues(
				{ script: [{ src: 'local.js' }] },
				{ documentUrl, baseUrl: 'data:text/plain,base' }
			)
		).toEqual([['invalid-url', 'options.baseUrl']])
		expect(issues({}, { documentUrl: 'relative/' })).toEqual([
			['invalid-url', 'options.documentUrl']
		])
		expect(issues({}, { baseUrl: 'relative/' })).toEqual([
			['invalid-url', 'options.baseUrl']
		])
	})
})
