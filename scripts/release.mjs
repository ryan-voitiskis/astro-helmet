import { execFile } from 'node:child_process'
import console from 'node:console'
import { readFile, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { text } from 'node:stream/consumers'
import { parseArgs, promisify } from 'node:util'
import { Octokit } from '@octokit/rest'
import { ConventionalChangelog } from 'conventional-changelog'
import { recommendRelease } from './release-conventions.mjs'

const exec = promisify(execFile)
const git = async (...args) => (await exec('git', args)).stdout.trim()
const npm = async (...args) =>
	(await exec(process.execPath, [process.env.npm_execpath, ...args])).stdout

// npm's JSON error code distinguishes a new version from a registry outage.
async function publishedVersion(spec) {
	try {
		return JSON.parse(
			await npm(
				'view',
				spec,
				'version',
				'gitHead',
				'dist-tags.latest',
				'--json',
				'--prefer-online'
			)
		)
	} catch (error) {
		if (error.stdout && JSON.parse(error.stdout).error?.code === 'E404')
			return null
		throw error
	}
}

async function publish(version, channel) {
	const files = ['package.json', 'package-lock.json']
	const originals = await Promise.all(files.map((file) => readFile(file)))
	try {
		await npm(
			'version',
			version,
			'--no-git-tag-version',
			'--allow-same-version',
			'--ignore-scripts'
		)
		console.log(await npm('publish', '--tag', channel))
	} finally {
		await Promise.all(files.map((file, i) => writeFile(file, originals[i])))
	}
}

async function release() {
	const { values } = parseArgs({
		options: { 'dry-run': { type: 'boolean' }, branch: { type: 'string' } }
	})
	const dryRun = values['dry-run']
	const checkout = await git('branch', '--show-current')
	if (values.branch && !dryRun)
		throw new Error('--branch is for release previews.')
	const branch = values.branch ?? checkout
	if (!dryRun) {
		if (
			process.env.GITHUB_EVENT_NAME !== 'push' ||
			process.env.GITHUB_REF !== 'refs/heads/' + branch
		)
			throw new Error(
				'Publish from the Release workflow on a push to main or beta.'
			)
		if (!process.env.GITHUB_REPOSITORY || !process.env.GITHUB_TOKEN)
			throw new Error(
				'The Release workflow requires GITHUB_REPOSITORY and GITHUB_TOKEN.'
			)
		if (await git('status', '--porcelain'))
			throw new Error('The release checkout must be clean.')
		await git('fetch', '--tags', 'origin')
	}
	const plan = await recommendRelease(branch)
	// Promotion can add a stable tag at the same SHA between a beta upload and
	// its GitHub release. Reconstruct only that retry's original beta candidate.
	const recoveryOnly =
		!dryRun &&
		branch === 'beta' &&
		Number(process.env.GITHUB_RUN_ATTEMPT) > 1 &&
		!plan.version &&
		plan.previousTag &&
		!plan.previousTag.includes('-') &&
		(await git('tag', '--points-at', 'HEAD', '--list', plan.previousTag)) ===
			plan.previousTag
	const { version, previousTag } = recoveryOnly
		? await recommendRelease(branch, process.cwd(), plan.previousTag)
		: plan
	if (!version) {
		console.log('No releasable commits on ' + branch + '.')
		return
	}

	const manifest = JSON.parse(await readFile('package.json', 'utf8'))
	const head = await git('rev-parse', 'HEAD')
	const tag = 'v' + version
	const beta = branch === 'beta'
	const channel = beta ? 'beta' : 'latest'
	const notes = await text(
		new ConventionalChangelog()
			.loadPreset('angular')
			.repository(manifest.repository.url)
			.context({ version, previousTag, currentTag: tag })
			.commits({ from: previousTag, to: head })
			// Render one release even when the stable range contains beta tags.
			.writer({ generateOn: () => false, doFlush: true })
			.writeStream()
	)
	console.log(
		`${manifest.name}@${version} (${channel}) at ${head}\n${notes.trim()}`
	)
	if (dryRun) return
	if (head !== process.env.GITHUB_SHA)
		throw new Error('The checked-out commit differs from GITHUB_SHA.')
	if (await git('tag', '--list', tag))
		throw new Error(`Tag ${tag} already exists on a different release line.`)

	// GitHub's built-in token cannot create a release for a commit with new or
	// modified workflows relative to the default branch. Detect this before npm.
	const defaultBranch = process.env.GITHUB_DEFAULT_BRANCH ?? 'main'
	const workflowChanges = await git(
		'diff',
		'--no-renames',
		'--diff-filter=AMT',
		'--name-only',
		'origin/' + defaultBranch,
		head,
		'--',
		'.github/workflows/'
	)
	if (workflowChanges && !process.env.RELEASE_GITHUB_TOKEN)
		throw new Error(
			'Land the changed workflow files on the default branch first, or configure RELEASE_GITHUB_TOKEN with Contents and Workflows write access.'
		)

	const spec = manifest.name + '@' + version
	const published = await publishedVersion(spec)
	if (published) {
		if (published.gitHead !== head || published.version !== version)
			throw new Error(
				`${spec} already exists with a different source commit. Check the earlier release run.`
			)
		console.log(
			`${spec} already exists at this commit. Finishing the GitHub release.`
		)
	} else {
		if (recoveryOnly) {
			console.log('No published beta version to recover at this commit.')
			return
		}
		if ((await git('rev-parse', 'origin/' + branch)) !== head) {
			console.log('A newer push superseded this release run.')
			return
		}
		await publish(version, channel)
	}

	// GitHub creates the tag and release together, including for a beta commit
	// that is not on main. A retry after npm succeeds can finish this step.
	const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/')
	const github = new Octokit({
		auth: process.env.RELEASE_GITHUB_TOKEN || process.env.GITHUB_TOKEN
	})
	const result = await github.rest.repos.createRelease({
		owner,
		repo,
		tag_name: tag,
		target_commitish: head,
		name: tag,
		body: notes.trim(),
		prerelease: beta,
		make_latest: String(
			!beta && (!published || published['dist-tags.latest'] === version)
		)
	})
	console.log(result.data.html_url)
}

await release()
