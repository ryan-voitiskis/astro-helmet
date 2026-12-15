import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import console from 'node:console'
import { once } from 'node:events'
import { cp, mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL, URL } from 'node:url'
import { checkHero, checkSocialImages, testDocs } from './test-docs.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const temp = await mkdtemp(join(tmpdir(), 'astro-helmet-consumer-'))
const app = join(temp, 'app')
const astroVersion = process.argv[2] || process.env.ASTRO_VERSION || '7'
const tsVersion =
	process.env.TYPESCRIPT_VERSION ||
	(parseInt(astroVersion) < 6 ? '5.9.3' : '6.0.3')
const npm = (args, cwd) =>
	execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
		cwd,
		encoding: 'utf8'
	})

function build(astroBin, env, cwd = app) {
	const result = spawnSync(process.execPath, [astroBin, 'build'], {
		cwd,
		env,
		encoding: 'utf8'
	})
	if (result.error) throw result.error
	const output = result.stdout + result.stderr
	assert.equal(result.status, 0, output)
	assert.doesNotMatch(output, /context\.csp|CspNotEnabled/)
	return output
}

function cspHash(content) {
	return 'sha256-' + createHash('sha256').update(content).digest('base64')
}

async function testResponsePolicy() {
	const entry = pathToFileURL(join(app, 'dist/server/entry.mjs')).href
	const { handler } = await import(entry)
	const server = createServer((request, response) =>
		handler(request, response, () => response.writeHead(404).end())
	)
	try {
		server.listen(0, '127.0.0.1')
		await once(server, 'listening')
		const response = await globalThis.fetch(
			`http://127.0.0.1:${server.address().port}/`,
			{
				signal: globalThis.AbortSignal.timeout(30_000)
			}
		)
		const html = await response.text()
		assert.equal(response.status, 200, html)
		assert.ok(html.includes('<title>Consumer fixture</title>'))
		assert.doesNotMatch(html, /http-equiv="content-security-policy"/i)
		const policy = response.headers.get('content-security-policy')
		assert.ok(policy, 'Missing CSP response header on prepared route')
		const directives = new Map(
			policy.split(';').map((directive) => {
				const [name, ...sources] = directive.trim().split(/\s+/)
				return [name, new Set(sources)]
			})
		)
		const scripts = directives.get('script-src')
		const styles = directives.get('style-src')
		assert.ok(
			scripts?.has('https://cdn.example.com'),
			'Missing external script origin'
		)
		assert.ok(
			!scripts.has('https://styles.example.com'),
			'Style origin leaked into script-src'
		)
		assert.ok(
			styles?.has('https://styles.example.com'),
			'Missing modulepreload style origin'
		)
		assert.ok(
			!styles.has('https://cdn.example.com'),
			'Script origin leaked into style-src'
		)

		const script = 'document.title = "Consumer fixture";'
		const style = '.demo { color: green; }'
		assert.ok(html.includes(`<script>${script}</script>`))
		assert.ok(html.includes(`<style>${style}</style>`))
		const jsonLd = html.match(
			/<script type="application\/ld\+json">([\s\S]*?)<\/script>/
		)?.[1]
		assert.ok(jsonLd && JSON.parse(jsonLd).name === 'News < Today')
		for (const [content, expected, other] of [
			[script, scripts, styles],
			[jsonLd, scripts, styles],
			[style, styles, scripts]
		]) {
			const hash = `'${cspHash(content)}'`
			assert.ok(expected.has(hash), 'Missing directive hash for ' + content)
			assert.ok(!other.has(hash), 'Hash in unrelated directive for ' + content)
		}
		const withLayoutBase = await globalThis.fetch(
			new URL('/base/', response.url),
			{
				signal: globalThis.AbortSignal.timeout(30_000)
			}
		)
		assert.equal(withLayoutBase.status, 200)
		await withLayoutBase.text()
		const basePolicy = withLayoutBase.headers.get('content-security-policy')
		assert.ok(basePolicy)
		for (const directive of ['script-src', 'style-src']) {
			assert.match(
				basePolicy,
				new RegExp(directive + '[^;]*http://assets\\.example\\.com')
			)
		}
		assert.doesNotMatch(basePolicy, /ignored\.example\.com/)
	} finally {
		if (server.listening) {
			const closed = new Promise((resolve) => server.close(resolve))
			server.closeAllConnections()
			await closed
		}
	}
}

try {
	const archive = JSON.parse(
		npm(['pack', '--json', '--pack-destination', temp], root)
	)[0].filename
	await mkdir(app)
	await cp(join(root, 'test', 'consumer'), app, { recursive: true })
	npm(
		[
			'install',
			'--no-audit',
			'--no-fund',
			'--save-exact',
			'astro@' + astroVersion,
			'typescript@' + tsVersion,
			join(temp, archive)
		],
		app
	)
	const astroPackage = JSON.parse(
		await readFile(join(app, 'node_modules/astro/package.json'), 'utf8')
	)
	const installed = astroPackage.version
	const [astroMajor, astroMinor] = installed.split('.').map(Number)
	const csp = astroMajor >= 6
	const experimentalCsp = astroMajor === 5 && astroMinor >= 18
	const env = {
		...process.env,
		ASTRO_TELEMETRY_DISABLED: '1',
		HELMET_CONSUMER_CSP: 'true',
		HELMET_CONSUMER_POLICY: csp ? 'security' : ''
	}
	console.log(
		'Testing packed astro-helmet with Astro',
		installed,
		'on',
		process.version
	)
	const astroBin = join(
		app,
		'node_modules/astro',
		typeof astroPackage.bin === 'string'
			? astroPackage.bin
			: astroPackage.bin.astro
	)
	const output = build(astroBin, env)
	assert.match(output, /sri-missing-crossorigin.*script\[0\]/)
	assert.match(output, /missing-sri.*link\[0\]/)
	if (experimentalCsp) {
		const initial = await readFile(join(app, 'dist/index.html'), 'utf8')
		assert.doesNotMatch(initial, /http-equiv="content-security-policy"/i)
		build(astroBin, { ...env, HELMET_CONSUMER_POLICY: 'experimental' })
	}
	const tsc = join(app, 'node_modules/typescript/bin/tsc')
	for (const [module, resolution] of [
		['NodeNext', 'NodeNext'],
		['ESNext', 'Bundler']
	]) {
		execFileSync(
			process.execPath,
			[
				tsc,
				'--noEmit',
				'--module',
				module,
				'--moduleResolution',
				resolution,
				'--target',
				'ES2022',
				'--strict',
				'--noImplicitReturns',
				'--noPropertyAccessFromIndexSignature',
				'--noUncheckedIndexedAccess',
				'--exactOptionalPropertyTypes',
				'types.ts'
			],
			{ cwd: app, stdio: 'inherit' }
		)
	}
	const html = await readFile(join(app, 'dist/index.html'), 'utf8')
	assert.ok(html.includes('<title>Consumer fixture</title>'))
	assert.ok(html.includes('href="https://example.com/"'))
	assert.ok(
		html.includes('name="description" content="Installed from the tarball"')
	)
	checkSocialImages(app, html, [
		['og:image', 'https://example.com/article.jpg']
	])
	const gallery = (slug) =>
		readFile(join(app, 'dist/gallery', slug, 'index.html'), 'utf8')
	const inherited = [
		['og:image', '/cover.jpg'],
		['og:image:alt', 'Layout cover'],
		['og:image:url', '/map.png'],
		['og:image:width', '640']
	]
	for (const slug of ['omitted', 'empty'])
		checkSocialImages(app, await gallery(slug), inherited)
	const blank = await gallery('blank')
	checkSocialImages(app, blank, inherited)
	const article = 'https://example.com/gallery/blank'
	assert.ok(blank.includes(`rel="canonical" href="${article}"`))
	assert.ok(blank.includes(`property="og:url" content="${article}"`))
	assert.ok(
		blank.includes(
			'name="twitter:image" content="https://example.com/article.jpg"'
		)
	)
	assert.doesNotMatch(blank, /twitter:image:alt/)
	checkSocialImages(app, await gallery('ordered'), [
		['og:image', '/article.jpg'],
		['og:image:alt', 'New cover'],
		['og:image', '/map.png']
	])
	checkSocialImages(app, await gallery('keyed'), [
		['og:image', '/article.jpg'],
		['og:image:alt', 'New cover'],
		...inherited.slice(2)
	])
	assert.ok(html.includes('\\u003c Today'))
	assert.ok(html.includes('rel="modulepreload"'))
	const hero = await readFile(join(app, 'dist/hero/index.html'), 'utf8')
	const base = await readFile(join(app, 'dist/base/index.html'), 'utf8')
	checkHero(hero, [320, 640])
	for (const [page, inline] of [
		[html, ['.demo { color: green; }', 'document.title = "Consumer fixture";']],
		[hero, ['img { display: block; }']],
		[base, []]
	]) {
		const policy = page.match(
			/<meta http-equiv="content-security-policy" content="([^"]+)">/i
		)
		if (!csp && !experimentalCsp) {
			assert.equal(policy, null)
			continue
		}
		assert.ok(policy, 'Prerendered page must include a policy')
		if (page === base) {
			assert.match(policy[1], /script-src[^;]*https:\/\/assets\.example\.com/)
			assert.match(policy[1], /style-src[^;]*https:\/\/assets\.example\.com/)
			assert.doesNotMatch(policy[1], /ignored\.example\.com/)
		}
		assert.ok(
			page.indexOf('<meta charset') < policy.index,
			'Keep charset first'
		)
		for (const tag of ['<script', '<style', '<link']) {
			const first = page.indexOf(tag)
			if (first !== -1)
				assert.ok(policy.index < first, 'CSP must precede ' + tag)
		}
		for (const text of inline) {
			assert.ok(page.includes(text), 'Missing fixture content: ' + text)
			assert.ok(policy[1].includes(cspHash(text)), 'Missing hash for ' + text)
		}
	}
	await testDocs(app, (cwd) => build(astroBin, env, cwd), csp)
	if (csp) {
		// Adapter 11.2 needs Astro 7.5. Keep SSR on the same Astro version
		// that npm selected for this Node runtime during the static build.
		const adapter = astroMajor === 6 ? '10' : astroMinor < 5 ? '11.1' : '11'
		npm(['install', '--no-audit', '--no-fund', '@astrojs/node@' + adapter], app)
		build(astroBin, { ...env, HELMET_CONSUMER_SSR: 'true' })
		process.env.HELMET_CONSUMER_CSP = 'true'
		await testResponsePolicy()
		console.log(
			'Prepared route delivered script, style and JSON-LD hashes and sources in its HTTP header.'
		)
	}
	console.log(
		'Documented examples, head output, responsive image and both TypeScript resolution modes passed.'
	)
} finally {
	await rm(temp, { recursive: true, force: true })
}
