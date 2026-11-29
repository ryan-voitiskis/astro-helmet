import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import staticCsp from '../src/static-csp.mjs'

const charset = '<meta charset="utf-8">'
const policy =
	'<meta http-equiv="content-security-policy" content="style-src &apos;self&apos;">'
const title = '<title>My page</title>'

describe('static-csp build integration', () => {
	let dir
	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'astro-helmet-static-'))
	})
	afterEach(async () => {
		await rm(dir, { recursive: true, force: true })
	})

	async function run(enabled, files) {
		const { hooks } = staticCsp()
		await hooks['astro:config:done']({
			config: { security: { csp: enabled } }
		})
		// Astro may list the same URL for more than one route.
		const urls = files.map((file) => pathToFileURL(join(dir, file)))
		await hooks['astro:build:done']({
			assets: new Map([
				['/a', urls],
				['/b', urls]
			])
		})
	}

	it.each([
		['no policy', title, title],
		[
			'meta with two declarations preserves following content',
			title +
				'<meta charset=utf-8 http-equiv="content-security-policy" content="style-src https:"><meta name=color-scheme content=dark>',
			'<meta charset=utf-8 http-equiv="content-security-policy" content="style-src https:">' +
				title +
				'<meta name=color-scheme content=dark>'
		],
		[
			'HTML character reference in the directive name',
			title +
				'<meta http-equiv="Content-Security-Poli&#99;y" content="style-src https:">',
			'<meta http-equiv="Content-Security-Poli&#99;y" content="style-src https:">' +
				title
		],
		[
			'title with astral characters before the policy',
			'<title>🌊</title>' + policy,
			policy + '<title>🌊</title>'
		],
		['no charset', title + policy, policy + title],
		['charset first', charset + title + policy, charset + policy + title],
		['late charset', title + policy + charset, charset + policy + title],
		[
			'legacy encoding',
			title +
				'<meta HTTP-EQUIV=Content-Type content="text/html;charset=UTF-8">' +
				policy,
			'<meta HTTP-EQUIV=Content-Type content="text/html;charset=UTF-8">' +
				policy +
				title
		],
		[
			'multiple enforced policies',
			title +
				policy +
				'<meta http-equiv=Content-Security-Policy content="default-src https:">',
			policy +
				'<meta http-equiv=Content-Security-Policy content="default-src https:">' +
				title
		],
		[
			'report-only stays in place',
			title + '<meta http-equiv=content-security-policy-report-only>',
			title + '<meta http-equiv=content-security-policy-report-only>'
		],
		[
			'script, comment and template text stay intact',
			'<script>const example = "content-security-policy";\r\n</script><!--' +
				policy +
				'--><template>' +
				policy +
				'</template>' +
				policy,
			policy +
				'<script>const example = "content-security-policy";\r\n</script><!--' +
				policy +
				'--><template>' +
				policy +
				'</template>'
		]
	])('%s', async (_, input, expected) => {
		const file = join(dir, 'page.html')
		const page = (head) =>
			'<!doctype html><html><head>' +
			head +
			'</head><body data-x="𝄞">Body</body></html>'
		await writeFile(file, page(input))
		await run(true, ['page.html'])
		expect(await readFile(file, 'utf8')).toBe(page(expected))
		const first = await stat(file, { bigint: true })
		await run(true, ['page.html'])
		const second = await stat(file, { bigint: true })
		expect(second.mtimeNs).toBe(first.mtimeNs)
	})

	it('uses emitted page URLs, skips non-HTML assets and honors disabled Astro CSP', async () => {
		const files = [
			'index.html',
			'about/index.html',
			'café space.html',
			'copy.txt'
		]
		await mkdir(join(dir, 'about'))
		const html = '<head>' + title + policy + '</head>'
		for (const file of files) await writeFile(join(dir, file), html)
		await run(false, files)
		expect(await readFile(join(dir, 'index.html'), 'utf8')).toBe(html)
		await run(true, files)
		for (const file of files.slice(0, 3))
			expect(await readFile(join(dir, file), 'utf8')).toBe(
				'<head>' + policy + title + '</head>'
			)
		expect(await readFile(join(dir, 'copy.txt'), 'utf8')).toBe(html)
	})
})
