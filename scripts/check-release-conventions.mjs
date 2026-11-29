import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { recommendRelease } from './release-conventions.mjs'

async function history(t) {
	const cwd = await mkdtemp(join(tmpdir(), 'helmet-release-history-'))
	t.after(() => rm(cwd, { recursive: true, force: true }))
	const git = (...args) =>
		execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
	git('init', '-q', '-b', 'main')
	git('config', 'user.name', 'Release test')
	git('config', 'user.email', 'release@example.test')
	git('config', 'commit.gpgSign', 'false')
	git('config', 'tag.gpgSign', 'false')
	return {
		git,
		commit: (message) => git('commit', '--allow-empty', '-qm', message),
		tag: (version) => git('tag', 'v' + version),
		async expect(branch, version, previousTag, ignoredTag) {
			assert.deepEqual(await recommendRelease(branch, cwd, ignoredTag), {
				version,
				previousTag
			})
		}
	}
}

test('starts at 1.0.0 only after a release-worthy commit', async (t) => {
	const repo = await history(t)
	for (const type of ['docs', 'test', 'ci'])
		repo.commit(`${type}: housekeeping`)
	await repo.expect('main', null)
	await repo.expect('beta', null)
	repo.commit('fix: first change')
	await repo.expect('main', '1.0.0')
	await repo.expect('beta', '1.0.0-beta.1')
	await assert.rejects(recommendRelease('topic'), /Unsupported release branch/)
})

test('uses the stable tag after promotion, ignoring other channels and unreachable releases', async (t) => {
	const repo = await history(t)
	repo.commit('feat: promoted build')
	for (const version of ['2.0.0-beta.1', '2.0.0', '3.0.0-rc.1'])
		repo.tag(version)
	repo.git('checkout', '-qb', 'other')
	repo.commit('feat: unrelated future release')
	repo.tag('9.0.0')
	repo.git('checkout', '-q', 'main')
	await repo.expect('beta', null, 'v2.0.0')
	repo.commit('perf: faster preparation')
	await repo.expect('main', '2.0.1', 'v2.0.0')
	await repo.expect('beta', '2.0.1-beta.1', 'v2.0.0')
})

test('advances beta counters and escalates a breaking change from the stable baseline', async (t) => {
	const repo = await history(t)
	repo.commit('chore: initial release')
	repo.tag('1.2.3')
	repo.commit('feat: add API')
	await repo.expect('beta', '1.3.0-beta.1', 'v1.2.3')
	repo.tag('1.3.0-beta.1')
	repo.commit('docs: describe API')
	await repo.expect('beta', null, 'v1.3.0-beta.1')
	repo.commit('chore: refresh tooling')
	await repo.expect('beta', '1.3.0-beta.2', 'v1.3.0-beta.1')
	repo.tag('1.3.0-beta.2')
	repo.commit('refactor: replace API\n\nBREAKING CHANGE: change arguments')
	await repo.expect('beta', '2.0.0-beta.1', 'v1.3.0-beta.2')
	await repo.expect('main', '2.0.0', 'v1.2.3')
})

test('reconstructs a pending beta from its previous beta after same-commit promotion', async (t) => {
	const repo = await history(t)
	repo.commit('chore: initial release')
	repo.tag('1.0.0')
	repo.commit('feat: opt-in API')
	repo.tag('1.1.0-beta.1')
	repo.commit('fix: follow-up')
	await repo.expect('beta', '1.1.0-beta.2', 'v1.1.0-beta.1')
	repo.tag('1.1.0')
	await repo.expect('beta', null, 'v1.1.0')
	await repo.expect('beta', '1.1.0-beta.2', 'v1.1.0-beta.1', 'v1.1.0')
	repo.tag('1.1.0-beta.2')
	await repo.expect('beta', null, 'v1.1.0-beta.2', 'v1.1.0')
})

test('ignores a reverted unreleased commit and bumps a revert of a released commit', async (t) => {
	const repo = await history(t)
	repo.commit('fix: published change')
	const published = repo.git('rev-parse', 'HEAD')
	repo.tag('1.0.0')
	repo.commit('feat: temporary change')
	const temporary = repo.git('rev-parse', 'HEAD')
	repo.commit(
		`Revert "feat: temporary change"\n\nThis reverts commit ${temporary}.`
	)
	await repo.expect('main', null, 'v1.0.0')
	repo.commit(
		`Revert "fix: published change"\n\nThis reverts commit ${published}.`
	)
	await repo.expect('main', '1.0.1', 'v1.0.0')
})
