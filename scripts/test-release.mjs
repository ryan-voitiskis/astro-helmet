import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFile } from 'node:child_process'
import console from 'node:console'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
	appendFile,
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	rm,
	symlink,
	writeFile
} from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL, URL } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const temp = await mkdtemp(join(tmpdir(), 'astro-helmet-release-'))
const repo = join(temp, 'checkout')
const remote = join(temp, 'fixture', 'astro-helmet.git')
const tags = {}
const versions = {}
const tarballs = new Map()
const releases = new Map()
let expectedHead
let simulateOutage = false
let publishedUploads = 0
let registryReads = 0
let releaseRequests = 0
let githubLatest

async function requestBody(request) {
	const chunks = []
	for await (const chunk of request) chunks.push(chunk)
	return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

// Only the small subset of GitHub and npm HTTP endpoints used by a release.
const registry = createServer(async (request, response) => {
	const json = (status, value) => {
		response
			.writeHead(status, { 'Content-Type': 'application/json' })
			.end(JSON.stringify(value))
	}
	try {
		const path = new URL(request.url, 'http://127.0.0.1').pathname
		if (
			request.method === 'POST' &&
			path === '/repos/fixture/astro-helmet/releases'
		) {
			++releaseRequests
			assert.match(
				request.headers.authorization,
				/^(?:bearer|token) local-github-rehearsal$/i
			)
			const event = await requestBody(request)
			assert.equal(
				event.target_commitish,
				expectedHead,
				'GitHub must tag the triggering commit'
			)
			if (simulateOutage) {
				json(403, { message: 'Simulated GitHub release outage' })
				return
			}
			assert.ok(
				!releases.has(event.tag_name),
				`Duplicate GitHub release ${event.tag_name}`
			)
			await exec('git', [
				'--git-dir',
				remote,
				'update-ref',
				`refs/tags/${event.tag_name}`,
				expectedHead,
				'0'.repeat(40)
			])
			releases.set(event.tag_name, event)
			if (event.make_latest === 'true') githubLatest = event.tag_name
			json(201, {
				id: releases.size,
				html_url: `http://127.0.0.1/releases/${event.tag_name}`
			})
		} else if (request.method === 'GET' && tarballs.has(path)) {
			response
				.writeHead(200, { 'Content-Type': 'application/octet-stream' })
				.end(tarballs.get(path))
		} else if (
			path === `/${manifest.name}` &&
			request.method === 'GET' &&
			Object.keys(versions).length
		) {
			++registryReads
			json(200, { name: manifest.name, versions, 'dist-tags': tags })
		} else if (path === `/${manifest.name}` && request.method === 'PUT') {
			assert.equal(request.headers.authorization, 'Bearer local-rehearsal')
			++publishedUploads
			const pkg = await requestBody(request)
			assert.equal(pkg.name, manifest.name)
			const entries = Object.entries(pkg.versions)
			assert.equal(entries.length, 1)
			const [[version, published]] = entries
			assert.ok(!versions[version], `Previously published version ${version}`)
			const [attachment] = Object.values(pkg._attachments)
			const bytes = Buffer.from(attachment.data, 'base64')
			assert.equal(attachment.length, bytes.length)
			assert.equal(
				published.dist.integrity,
				`sha512-${createHash('sha512').update(bytes).digest('base64')}`
			)
			tarballs.set(new URL(published.dist.tarball).pathname, bytes)
			versions[version] = published
			Object.assign(tags, pkg['dist-tags'])
			json(201, { ok: true })
		} else {
			json(404, { error: 'not found' })
		}
	} catch (error) {
		json(400, { error: error.message })
	}
})

try {
	registry.listen(0, '127.0.0.1')
	await once(registry, 'listening')
	const address = `http://127.0.0.1:${registry.address().port}/`
	const npmrc = join(temp, 'user.npmrc')
	await writeFile(
		npmrc,
		`registry=${address}\n//${new URL(address).host}/:_authToken=local-rehearsal\n`
	)
	// Pass a clean child environment. Git can only use file:// remotes and npm
	// gets only the dummy credential for the registry listening on loopback.
	const env = {
		PATH: [
			join(root, 'node_modules/.bin'),
			dirname(process.execPath),
			process.env.PATH
		].join(delimiter),
		TMPDIR: temp,
		NODE_OPTIONS: `--import=${new URL('../test/fixtures/release/loopback-fetch.mjs', import.meta.url).href}`,
		REHEARSAL_ORIGIN: address,
		GITHUB_ACTIONS: 'true',
		GITHUB_DEFAULT_BRANCH: 'main',
		GITHUB_EVENT_NAME: 'push',
		GITHUB_REPOSITORY: 'fixture/astro-helmet',
		GITHUB_TOKEN: 'local-github-rehearsal',
		GIT_CONFIG_GLOBAL: join(temp, 'gitconfig'),
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_ALLOW_PROTOCOL: 'file',
		GIT_AUTHOR_NAME: 'Release rehearsal',
		GIT_COMMITTER_NAME: 'Release rehearsal',
		GIT_AUTHOR_EMAIL: 'rehearsal@example.invalid',
		GIT_COMMITTER_EMAIL: 'rehearsal@example.invalid',
		NPM_CONFIG_REGISTRY: address,
		NPM_CONFIG_USERCONFIG: npmrc,
		NPM_CONFIG_GLOBALCONFIG: join(temp, 'global.npmrc'),
		NPM_CONFIG_CACHE: join(temp, 'npm-cache'),
		NPM_CONFIG_FETCH_RETRIES: '0',
		NPM_CONFIG_AUDIT: 'false',
		NPM_CONFIG_PROVENANCE: 'false',
		NPM_CONFIG_UPDATE_NOTIFIER: 'false'
	}
	const run = async (bin, args, cwd = repo, overrides = {}) => {
		try {
			const { stdout } = await exec(bin, args, {
				cwd,
				env: { ...env, ...overrides },
				timeout: 90_000,
				maxBuffer: 4 * 1024 * 1024
			})
			return stdout.trim()
		} catch (error) {
			throw new Error(
				`${bin} ${args.join(' ')} failed\n${error.stdout}\n${error.stderr}`,
				{ cause: error }
			)
		}
	}
	const git = (...args) => run('git', args)
	const release = async (runAttempt = 1) => {
		expectedHead = await git('rev-parse', 'HEAD')
		const branch = await git('branch', '--show-current')
		return run('npm', ['run', 'release'], repo, {
			GITHUB_REF: `refs/heads/${branch}`,
			GITHUB_REF_NAME: branch,
			GITHUB_RUN_ATTEMPT: String(runAttempt),
			GITHUB_SHA: expectedHead
		})
	}

	// Copy the current publishable files, including pending working-tree edits.
	const [pack] = JSON.parse(
		await run('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], root)
	)
	await mkdir(repo)
	for (const file of [
		...pack.files.map(({ path }) => path),
		'package-lock.json',
		'CHANGELOG.md',
		'.gitignore',
		'.github/workflows/release.yml',
		'scripts/release.mjs',
		'scripts/release-conventions.mjs'
	]) {
		await mkdir(dirname(join(repo, file)), { recursive: true })
		await copyFile(join(root, file), join(repo, file))
	}
	assert.ok(
		!manifest.publishConfig?.registry,
		'A package-specific registry would override the rehearsal registry'
	)
	// The last stable release used the correct published version while its Git
	// commit still carried an older manifest. Seed the same migration state.
	await run('npm', [
		'version',
		'1.4.0',
		'--no-git-tag-version',
		'--allow-same-version'
	])
	await run('npm', ['publish', '--tag', 'latest'])
	assert.deepEqual(tags, { latest: '1.4.0' })
	for (const file of ['package.json', 'package-lock.json']) {
		await copyFile(join(root, file), join(repo, file))
	}
	await run('git', ['init', '--bare', '--initial-branch=main', remote], temp)
	async function linkDependencies() {
		await appendFile(join(repo, '.git/info/exclude'), '\n/node_modules\n')
		await symlink(join(root, 'node_modules'), join(repo, 'node_modules'), 'dir')
	}
	await git('init', '--initial-branch=main')
	await linkDependencies()
	await git('add', '.')
	await git('commit', '-m', 'chore: seed the release rehearsal')
	await git('tag', 'v1.4.0')
	const remoteUrl = pathToFileURL(remote)
	await git('remote', 'add', 'origin', remoteUrl.href)
	await git('push', '-u', 'origin', 'main', '--tags')
	async function freshCheckout(branch) {
		await rm(repo, { recursive: true, force: true })
		await run('git', ['clone', '--branch', branch, remoteUrl.href, repo], temp)
		await linkDependencies()
	}

	async function checkRelease(
		version,
		channel,
		{ retainedLatest, runAttempt } = {}
	) {
		const output = await release(runAttempt)
		assert.equal(tags[channel], retainedLatest ?? version, output)
		const event = releases.get(`v${version}`)
		assert.ok(event, `Missing GitHub release for ${version}`)
		assert.equal(event.prerelease, channel === 'beta')
		assert.equal(
			event.make_latest,
			String(channel === 'latest' && !retainedLatest)
		)
		assert.equal(event.draft ?? false, false)
		assert.equal(typeof event.body, 'string')
		assert.ok(event.body.trim(), 'GitHub release notes should be nonempty')
		const head = await git('rev-parse', 'HEAD')
		const remoteCommit = await run(
			'git',
			['--git-dir', remote, 'rev-parse', `v${version}^{commit}`],
			temp
		)
		assert.equal(remoteCommit, head)
		// Consumers can fetch a superseded stable release only by version.
		const [fetched] = JSON.parse(
			await run(
				'npm',
				[
					'pack',
					`${manifest.name}@${retainedLatest ? version : channel}`,
					'--pack-destination',
					temp,
					'--json'
				],
				temp
			)
		)
		const archive = join(temp, fetched.filename)
		const unpacked = join(temp, version)
		await mkdir(unpacked)
		await run('tar', ['-xzf', archive, '-C', unpacked], temp)
		const packedDir = join(unpacked, 'package')
		const packaged = JSON.parse(
			await readFile(join(packedDir, 'package.json'), 'utf8')
		)
		for (const { path } of pack.files) {
			if (path !== 'package.json') {
				assert.deepEqual(
					await readFile(join(packedDir, path)),
					await readFile(join(repo, path)),
					path
				)
			}
		}
		assert.equal(packaged.name, manifest.name)
		assert.equal(packaged.version, version)
		assert.deepEqual(packaged.exports, manifest.exports)
		assert.deepEqual(packaged.dependencies, manifest.dependencies)
		const files = (await run('tar', ['-tzf', archive], temp)).split('\n')
		assert.deepEqual(
			files.sort(),
			pack.files.map(({ path }) => 'package/' + path).sort()
		)
		console.log(`Verified v${version}, ${files.length} tarball files`)
		return event
	}

	async function commit(branch, message) {
		await git('commit', '--allow-empty', '-m', message)
		await git('push', '-u', 'origin', branch)
	}
	async function checkNoRelease(runAttempt) {
		const before = await git('ls-remote', '--tags', 'origin')
		const published = Object.keys(versions)
		const events = [...releases.keys()]
		const attempts = [publishedUploads, releaseRequests]
		const output = await release(runAttempt)
		assert.deepEqual([publishedUploads, releaseRequests], attempts)
		assert.deepEqual([...releases.keys()], events)
		assert.deepEqual(Object.keys(versions), published)
		assert.equal(await git('ls-remote', '--tags', 'origin'), before)
		return output
	}
	async function checkRejected(reason, { beforeNpm = false } = {}) {
		const uploads = publishedUploads
		const posts = releaseRequests
		const reads = registryReads
		await assert.rejects(release, reason)
		assert.equal(publishedUploads, uploads)
		assert.equal(releaseRequests, posts)
		if (beforeNpm) assert.equal(registryReads, reads)
	}

	await commit('main', 'docs: clarify usage without publishing')
	await checkNoRelease()
	await git('checkout', '-b', 'beta')
	const workflowFile = '.github/workflows/release.yml'
	await appendFile(
		join(repo, workflowFile),
		'\n# Rehearsal-only workflow edit.\n'
	)
	await git('add', workflowFile)
	await commit('beta', 'feat: change the beta workflow')
	await checkRejected(/workflow files/, { beforeNpm: true })
	await git('revert', '--no-edit', 'HEAD')
	await commit('beta', 'feat: exercise the prerelease channel')
	simulateOutage = true
	await assert.rejects(release, /Simulated GitHub release outage/)
	assert.equal(
		tags.beta,
		'1.5.0-beta.1',
		'npm must have finished before creating the GitHub release'
	)
	assert.equal(releases.size, 0)
	assert.equal(
		await git('ls-remote', '--tags', 'origin', 'refs/tags/v1.5.0-beta.1'),
		''
	)
	simulateOutage = false
	const previousUploads = publishedUploads
	// A retry in CI starts in a clean checkout; only the Git and registry state survive.
	await freshCheckout('beta')
	const uploadedBeta = versions[tags.beta]
	const originalHead = uploadedBeta.gitHead
	assert.equal(originalHead, await git('rev-parse', 'HEAD'))
	uploadedBeta.gitHead = '0'.repeat(40)
	await checkRejected(/different source commit/)
	delete uploadedBeta.gitHead
	await checkRejected(/different source commit/)
	uploadedBeta.gitHead = originalHead
	const feature = await checkRelease('1.5.0-beta.1', 'beta', { runAttempt: 2 })
	assert.equal(
		publishedUploads,
		previousUploads,
		'A retry must reuse the already-published tarball'
	)
	assert.match(feature.body, /exercise the prerelease channel/)
	assert.equal(tags.latest, '1.4.0')
	await commit('beta', 'fix: correct the prerelease fixture')
	const fix = await checkRelease('1.5.0-beta.2', 'beta')
	assert.match(fix.body, /correct the prerelease fixture/)
	assert.equal(tags.latest, '1.4.0')
	await checkNoRelease()

	await git('checkout', 'main')
	await git('merge', '--ff-only', 'beta')
	await git('push', 'origin', 'main')
	const promoted = await checkRelease('1.5.0', 'latest')
	assert.match(promoted.body, /exercise the prerelease channel/)
	assert.match(promoted.body, /correct the prerelease fixture/)
	assert.match(promoted.body, /compare\/v1\.4\.0\.\.\.v1\.5\.0/)
	await commit('main', 'chore: exercise the patch release rule')
	await checkRelease('1.5.1', 'latest')
	await checkNoRelease()
	await commit('main', 'fix: retry this earlier patch')
	const olderHead = await git('rev-parse', 'HEAD')
	simulateOutage = true
	await assert.rejects(release, /Simulated GitHub release outage/)
	simulateOutage = false
	assert.equal(tags.latest, '1.5.2')
	assert.ok(!releases.has('v1.5.2'))
	await commit('main', 'feat: ship a newer stable release')
	await checkRelease('1.6.0', 'latest')
	assert.equal(githubLatest, 'v1.6.0')
	const newerHead = await git('rev-parse', 'HEAD')
	const beforeBackfill = publishedUploads
	// An old workflow rerun checks out its triggering SHA. The remote branch
	// and the public latest designation must still point at the newer release.
	await git('reset', '--hard', olderHead)
	await checkRelease('1.5.2', 'latest', {
		retainedLatest: '1.6.0',
		runAttempt: 2
	})
	assert.equal(githubLatest, 'v1.6.0')
	assert.equal(publishedUploads, beforeBackfill)
	assert.equal(await git('rev-parse', 'origin/main'), newerHead)
	await checkNoRelease(3)
	assert.deepEqual(tags, { latest: '1.6.0', beta: '1.5.0-beta.2' })

	// A stable release may land on the very same SHA while its beta is still
	// waiting for GitHub. Only an actual, matching npm upload can be recovered.
	await git('checkout', 'beta')
	await git('merge', '--ff-only', 'origin/main')
	await commit('beta', 'feat: promote before retrying the beta release')
	simulateOutage = true
	await assert.rejects(release, /Simulated GitHub release outage/)
	simulateOutage = false
	assert.equal(tags.beta, '1.7.0-beta.1')
	assert.ok(!releases.has('v1.7.0-beta.1'))
	await git('checkout', 'main')
	await git('merge', '--ff-only', 'beta')
	await git('push', 'origin', 'main')
	await checkRelease('1.7.0', 'latest')
	await freshCheckout('beta')
	await checkNoRelease(1)
	const beforeBetaRetry = publishedUploads
	await checkRelease('1.7.0-beta.1', 'beta', { runAttempt: 2 })
	assert.equal(publishedUploads, beforeBetaRetry)
	assert.equal(githubLatest, 'v1.7.0')
	assert.equal(tags.latest, '1.7.0')
	await checkNoRelease(3)

	await git('checkout', 'main')
	await commit('main', 'fix: release a patch directly to stable')
	await checkRelease('1.7.1', 'latest')
	await git('checkout', 'beta')
	await git('merge', '--ff-only', 'main')
	await git('push', 'origin', 'beta')
	assert.match(await checkNoRelease(2), /No published beta version to recover/)
	assert.deepEqual(tags, { latest: '1.7.1', beta: '1.7.0-beta.1' })
	assert.equal(githubLatest, 'v1.7.1')
	assert.deepEqual(Object.keys(versions), [
		'1.4.0',
		'1.5.0-beta.1',
		'1.5.0-beta.2',
		'1.5.0',
		'1.5.1',
		'1.5.2',
		'1.6.0',
		'1.7.0-beta.1',
		'1.7.0',
		'1.7.1'
	])
} finally {
	if (registry.listening) {
		const closed = once(registry, 'close')
		registry.close()
		registry.closeAllConnections()
		await closed
	}
	await rm(temp, { recursive: true, force: true })
}
