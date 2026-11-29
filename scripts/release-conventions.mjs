import { execFile } from 'node:child_process'
import process from 'node:process'
import { promisify } from 'node:util'
import { Bumper } from 'conventional-recommended-bump'
import semver from 'semver'

const exec = promisify(execFile)

// The Angular parser identifies breaking footers and Git reverts. Bumper drops
// pairs of commits and their reverts when both fall inside the release range.
function whatBump(commits) {
	let level
	for (const commit of commits) {
		// The existing custom chore rule takes precedence over the preset rules.
		if (commit.type !== 'chore' && commit.notes.length) return { level: 0 }
		if (commit.type === 'feat') level = 1
		else if (commit.revert || ['fix', 'perf', 'chore'].includes(commit.type))
			level ??= 2
	}
	return level === undefined ? null : { level }
}

export async function recommendRelease(
	branch,
	cwd = process.cwd(),
	ignoredTag
) {
	if (branch !== 'main' && branch !== 'beta')
		throw new Error(`Unsupported release branch: ${branch}`)
	const { stdout } = await exec(
		'git',
		['tag', '--merged', 'HEAD', '--list', 'v*'],
		{ cwd }
	)
	const versions = stdout
		.trim()
		.split('\n')
		.filter((tag) => tag !== ignoredTag)
		.map((tag) => tag.slice(1))
		.filter((version) => version && semver.valid(version) === version)
		.sort(semver.rcompare)
	const stable = versions.find((version) => !semver.prerelease(version))
	const previous =
		branch === 'main'
			? stable
			: versions.find((version) => {
					const id = semver.prerelease(version)
					return !id || id[0] === 'beta'
				})
	const previousTag = previous && 'v' + previous
	const bumper = new Bumper(cwd).loadPreset('angular')
	const { releaseType } = await bumper.tag(previousTag ?? '').bump(whatBump)
	if (!releaseType) return { version: null, previousTag }
	if (branch === 'main')
		return {
			version: stable ? semver.inc(stable, releaseType) : '1.0.0',
			previousTag
		}

	// Successive beta fixes increment the counter. A larger change since the
	// last stable release starts the corresponding new version at beta.1.
	const continuingBeta = previous && previous !== stable
	const sinceStable =
		continuingBeta && stable
			? (await bumper.tag('v' + stable).bump(whatBump)).releaseType
			: releaseType
	const target =
		stable && sinceStable ? semver.inc(stable, sinceStable) : '1.0.0'
	const firstBeta = target + '-beta.1'
	const nextBeta = continuingBeta && semver.inc(previous, 'prerelease', 'beta')
	return {
		version: nextBeta && semver.gt(nextBeta, firstBeta) ? nextBeta : firstBeta,
		previousTag
	}
}
