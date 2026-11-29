import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const execFileAsync = promisify(execFile)
const tscBin = fileURLToPath(
	new URL('../node_modules/typescript/bin/tsc', import.meta.url)
)

function parseNamedRuntimeExports(source: string): string[] {
	const match = source.match(/export\s*\{([\s\S]*?)\}\s*from\s*'\.\/src\/main'/)
	if (!match) return []
	return match[1]
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean)
}

function parseNamedTypeExports(source: string): string[] {
	const match = source.match(
		/export\s+type\s*\{([\s\S]*?)\}\s*from\s*'\.\/src\/main'/
	)
	if (!match) return []
	return match[1]
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean)
}

function hasNamedExport(source: string, exportName: string): boolean {
	const exportBlocks = source.matchAll(/export(?:\s+type)?\s*\{([\s\S]*?)\}/g)
	for (const match of exportBlocks) {
		const names = match[1]
			.split(',')
			.map((name) => name.trim())
			.filter(Boolean)
		if (names.includes(exportName)) return true
	}
	return false
}

describe('public declarations', () => {
	it('Declares every named runtime and type export from the package entrypoint', async () => {
		const [entrypoint, declarations] = await Promise.all([
			readFile(new URL('../index.ts', import.meta.url), 'utf8'),
			readFile(new URL('../index.d.ts', import.meta.url), 'utf8')
		])

		for (const exportName of parseNamedRuntimeExports(entrypoint)) {
			expect(hasNamedExport(declarations, exportName), exportName).toBe(true)
		}

		for (const exportName of parseNamedTypeExports(entrypoint)) {
			expect(hasNamedExport(declarations, exportName), exportName).toBe(true)
		}
	})

	it('Keeps the package root fixture path valid for type parity checks', () => {
		expect(rootDir).toContain('astro-helmet')
	})

	it('Type-checks a small public API consumer against index.d.ts', async () => {
		const tmp = await mkdtemp(join(tmpdir(), 'astro-helmet-types-'))
		try {
			const consumerPath = join(tmp, 'consumer.ts')
			const tsconfigPath = join(tmp, 'tsconfig.json')
			await writeFile(
				consumerPath,
				`
					import Helmet, {
							prepareHead,
							type PreparedHead,
						createSeoHead,
						externalScript,
						modulepreload,
						preconnect,
						preload,
						preloadFont,
						preloadImage,
						stylesheet,
						validateHeadItems,
						type HeadItems,
						type HeadValidationIssue,
						type HelmetOptions,
						type ModulePreloadOptions
					} from 'astro-helmet'

					async function preparedConsumer() {
							const head = await prepareHead({ url: new URL('https://example.com') }, { title: 'Consumer' }, { csp: true, applyPriority: tag => ({ ...tag, priority: 10 }) })
							const checked: PreparedHead = head
							Helmet({ prepared: checked })
							// @ts-expect-error raw strings are not prepared heads
							Helmet({ prepared: { html: '<title>Unprepared</title>', omitHeadTags: false } })
							// @ts-expect-error pass headItems or prepared, not both
							Helmet({ headItems: { title: 'Other' }, prepared: checked })
							// @ts-expect-error prepared heads already include their options
							Helmet({ prepared: head, options: { csp: true } })
						}
						void preparedConsumer
						const headItems: HeadItems = createSeoHead({
						title: 'Typed consumer',
						description: 'Typed consumer description',
						site: 'https://example.com',
						path: '/typed',
						openGraph: {
							image: {
								url: '/og.jpg',
								alt: 'OG image'
							}
						}
					})
					headItems.link = [
						preconnect('https://cdn.example.com'),
						preloadFont('/Inter.woff2', { type: 'font/woff2' }),
						preloadImage({
							imagesrcset: '/hero-640.jpg 640w, /hero-1280.jpg 1280w',
							imagesizes: '100vw',
							fetchpriority: 'high'
						})
					]
					// @ts-expect-error href-less responsive image preloads need imagesrcset
					preloadImage({ imagesizes: '100vw' })
					// Known fields stay typed alongside open-ended HTML attributes.
					externalScript('/app.js', { defer: false, nonce: 'abc', 'data-custom': 2 })
					interface AppScripts { defer: boolean; 'data-mode': string }
					const appScripts: AppScripts = { defer: true, 'data-mode': 'release' }
					externalScript('/entry.js', appScripts)
					stylesheet('/theme.css', { crossorigin: '', 'data-custom': true })
					preconnect('/origin', { fetchpriority: 'high', priority: 2 })
					preloadFont('/font.woff2', { crossorigin: false })
					preloadImage({ href: '/fallback.jpg', imagesrcset: '/a.jpg 1x' })
					// @ts-expect-error quoted false would enable a boolean HTML attribute
					externalScript('/app.js', { defer: 'false' })
					// @ts-expect-error the source is positional
					externalScript('/app.js', { src: '/other.js' })
					// @ts-expect-error crossorigin is an enumerated HTML attribute
					stylesheet('/theme.css', { crossorigin: 'sometimes' })
					// @ts-expect-error the URL is positional
					stylesheet('/theme.css', { href: '/other.css' })
					// @ts-expect-error fetchpriority is an enumerated HTML attribute
					preconnect('/origin', { fetchpriority: 17 })
					// @ts-expect-error the image helper owns the destination
					preloadImage('/hero.jpg', { as: 'font' })
					// @ts-expect-error the font helper owns the relation
					preloadFont('/font.woff2', { rel: 'stylesheet' })
					const options: HelmetOptions = {
						validate: {
							baseUrl: 'https://example.com',
							requireSri: true
						}
					}
					const moduleOptions: ModulePreloadOptions = { as: 'style' }
					headItems.link.push(modulepreload('/styles.css', moduleOptions))
					// @ts-expect-error image is not a module preload destination
					modulepreload('/image.png', { as: 'image' })
					// @ts-expect-error video is not a standard preload destination
					preload('/movie.mp4', { as: 'video' })
					const validationOptions = typeof options.validate === 'object' ? options.validate : undefined
					const issues: HeadValidationIssue[] = validateHeadItems(headItems, validationOptions)
					void issues
				`
			)
			await writeFile(
				tsconfigPath,
				JSON.stringify({
					compilerOptions: {
						baseUrl: rootDir,
						ignoreDeprecations: '6.0',
						module: 'NodeNext',
						moduleResolution: 'NodeNext',
						noEmit: true,
						paths: {
							'astro-helmet': ['./index.d.ts']
						},
						strict: true,
						target: 'ES2022'
					},
					files: [consumerPath]
				})
			)

			await execFileAsync(process.execPath, [tscBin, '-p', tsconfigPath], {
				cwd: rootDir,
				timeout: 30_000,
				maxBuffer: 1024 * 1024
			})
		} finally {
			await rm(tmp, { recursive: true, force: true })
		}
	})
})
