import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const execFileAsync = promisify(execFile)
const rootDir = fileURLToPath(new URL('..', import.meta.url))
const fixtureDir = fileURLToPath(new URL('fixtures/astro-v7/', import.meta.url))
const astroBin = join(rootDir, 'node_modules/astro/bin/astro.mjs')
const fixtureAstroDir = join(fixtureDir, '.astro')
const fixtureNodeModulesDir = join(fixtureDir, 'node_modules')

async function buildFixture(
	outDir: string,
	serverMode?: 'streamed' | 'buffered'
) {
	await execFileAsync(
		process.execPath,
		[astroBin, 'build', '--force', '--outDir', outDir],
		{
			cwd: fixtureDir,
			env: {
				...process.env,
				ASTRO_TELEMETRY_DISABLED: '1',
				HELMET_FIXTURE_SSR: serverMode ?? ''
			},
			maxBuffer: 1024 * 1024,
			timeout: 60_000
		}
	)
}

function sha256CspHash(content: string): string {
	return `sha256-${createHash('sha256').update(content).digest('base64')}`
}

describe('Astro 7 build fixture', () => {
	it('renders Helmet output and registers CSP resources during build', async () => {
		const fixtureDist = await mkdtemp(join(tmpdir(), 'astro-helmet-v7-'))
		await rm(fixtureAstroDir, { recursive: true, force: true })
		await rm(fixtureNodeModulesDir, { recursive: true, force: true })

		try {
			await buildFixture(fixtureDist)
			await execFileAsync(process.execPath, [astroBin, 'check'], {
				cwd: fixtureDir,
				env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
				timeout: 60_000
			})
			for (const wrapper of ['full', 'fragment']) {
				const html = await readFile(
					join(fixtureDist, 'prepared', wrapper, 'index.html'),
					'utf8'
				)
				expect(html.match(/<head>/g)).toHaveLength(1)
				expect(html).toContain('<title>Astro Helmet Fixture</title>')
				expect(html).toContain(sha256CspHash('window.__helmetFixture = true;'))
			}

			const html = await readFile(join(fixtureDist, 'index.html'), 'utf8')
			const inlineScript = 'window.__helmetFixture = true;'
			const inlineStyle = '.fixture-title { color: rebeccapurple; }'
			const jsonLd =
				'{"@type":"WebSite","name":"Fixture \\u003c/script>","@context":"https://schema.org"}'

			expect(html).toContain('<title>Astro Helmet Fixture</title>')
			expect(html).toContain(
				'<meta name="description" content="Astro 7 fixture page">'
			)
			expect(html).toContain(
				'<meta property="og:url" content="https://example.com/fixture">'
			)
			expect(html).toContain(
				'<meta property="og:image" content="https://cdn.example.com/fixture.jpg">'
			)
			expect(html).toContain(`<style>${inlineStyle}</style>`)
			expect(html).toContain(`<script>${inlineScript}</script>`)
			expect(html).toContain(
				`<script type="application/ld+json">${jsonLd}</script>`
			)
			expect(html).toContain('http-equiv="content-security-policy"')

			for (const renderedResource of [
				'https://cdn.example.com/site.css',
				'https://cdn.example.com/critical.css',
				'https://cdn.example.com/runtime.js',
				'https://cdn.example.com/app.js',
				'https://cdn.example.com/module.js',
				'https://modules.example.com/theme.css'
			]) {
				expect(html).toContain(renderedResource)
			}

			const cspContent = html.match(
				/<meta http-equiv="content-security-policy" content="([^"]+)"/
			)?.[1]
			expect(cspContent).toContain('script-src https://cdn.example.com')
			expect(cspContent).toContain('style-src https://cdn.example.com')
			expect(cspContent).toContain('https://modules.example.com')
			expect(cspContent?.match(/script-src[^;]*/)?.[0]).not.toContain(
				'https://modules.example.com'
			)
			expect(cspContent).not.toContain('https://cdn.example.com/runtime.js')
			expect(cspContent).not.toContain('https://cdn.example.com/site.css')
			expect(cspContent).not.toContain('https://cdn.example.com/module.js')

			for (const hash of [
				sha256CspHash(inlineStyle),
				sha256CspHash(inlineScript),
				sha256CspHash(jsonLd)
			]) {
				expect(html).toContain(hash)
			}
		} finally {
			await rm(fixtureDist, { recursive: true, force: true })
			await rm(fixtureAstroDir, { recursive: true, force: true })
			await rm(fixtureNodeModulesDir, { recursive: true, force: true })
		}
	}, 60_000)
})

// Exercise the Node adapter via HTTP. The response header is finalized before
// nested components run on a streamed page.
describe('on-demand CSP registration', () => {
	it.each(['streamed', 'buffered'] as const)(
		'delivers the complete %s response policy',
		async (mode) => {
			// SSR output imports external packages, so build beneath the project's node_modules.
			const fixtureDist = await mkdtemp(
				join(rootDir, 'node_modules', '.helmet-ssr-')
			)
			try {
				await buildFixture(fixtureDist, mode)
				const entry = pathToFileURL(join(fixtureDist, 'server/entry.mjs')).href
				const { handler } = await import(/* @vite-ignore */ entry)
				const server = createServer((req, res) =>
					handler(req, res, () => {
						res.writeHead(404).end()
					})
				)
				try {
					server.listen(0, '127.0.0.1')
					await once(server, 'listening')
					const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
					// Buffered rendering supports the original component-level registration too.
					const paths = ['/prepared/full', '/prepared/fragment']
					if (mode === 'buffered') paths.push('/')
					for (const path of paths) {
						const response = await fetch(new URL(path, root))
						expect(response.status).toBe(200)
						const html = await response.text()
						expect(html.match(/<head>/g)).toHaveLength(1)
						expect(html).not.toContain('http-equiv="content-security-policy"')
						expect(html).toContain('<title>Astro Helmet Fixture</title>')
						const policy = response.headers.get('content-security-policy')
						expect(policy).toBeTruthy()
						const script = policy?.match(/(?:^|;\s*)script-src ([^;]*)/)?.[1]
						const style = policy?.match(/(?:^|;\s*)style-src ([^;]*)/)?.[1]
						expect(script).toContain('https://cdn.example.com')
						expect(style).toContain('https://modules.example.com')
						expect(script).not.toContain('https://modules.example.com')
						for (const match of html.matchAll(
							/<(script|style)(?: [^>]*)?>([^<]+)<\/\1>/g
						)) {
							expect(match[1] === 'script' ? script : style).toContain(
								sha256CspHash(match[2])
							)
						}
						expect(script).toContain(
							sha256CspHash('window.__helmetFixture = true;')
						)
						expect(style).toContain(
							sha256CspHash('.fixture-title { color: rebeccapurple; }')
						)
					}
				} finally {
					server.closeAllConnections()
					await new Promise<void>((resolve) => server.close(() => resolve()))
				}
			} finally {
				await rm(fixtureDist, { recursive: true, force: true })
				await rm(fixtureAstroDir, { recursive: true, force: true })
				await rm(fixtureNodeModulesDir, { recursive: true, force: true })
			}
		},
		60_000
	)
})
