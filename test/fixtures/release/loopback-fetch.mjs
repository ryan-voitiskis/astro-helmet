// Loaded only in rehearsal child processes. Octokit's GitHub.com API URL is
// fixed, so route its real requests to the local server and forbid redirects.
import process from 'node:process'
import { URL } from 'node:url'

const local = new URL(process.env.REHEARSAL_ORIGIN)
if (local.hostname !== '127.0.0.1')
	throw new Error('A loopback registry is required')

const fetch = globalThis.fetch
globalThis.fetch = (input, options) => {
	const url = new URL(input)
	if (url.origin === 'https://api.github.com') {
		url.protocol = local.protocol
		url.host = local.host
	} else if (url.origin !== local.origin) {
		throw new Error(
			`Unexpected external request in release rehearsal: ${url.origin}`
		)
	}
	return fetch(url, { ...options, redirect: 'error' })
}
