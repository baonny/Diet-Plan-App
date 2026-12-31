import * as v from 'valibot'
import type { Id } from '../core/types'
import { RemoteError, type Remote, type RemoteFailure, type SyncSettings } from './ports'

const API_VERSION = '2026-03-10'
const JSON_ANSWER = 'application/vnd.github+json'
/** Asks for a file's bytes exactly as they are. Unlike the JSON answer, it has no 1 MB limit. */
const RAW_ANSWER = 'application/vnd.github.raw+json'

/**
 * How long a call may take, download included. A connection can go quiet without ever
 * failing, and a call that never ends would leave sync stuck on "syncing".
 */
const TIME_LIMIT_MS = 30_000
/** How long a photo upload waits before its one retry. */
const RETRY_WAIT_MS = 1_000

const DATA_FILE = '/contents/data.json'

function photoFile(id: Id): string {
  return `/contents/photos/${encodeURIComponent(id)}.jpg`
}

/** The parts of GitHub's answers that sync relies on. */
const FileAnswer = v.object({ sha: v.string(), content: v.string(), encoding: v.string() })
const WrittenAnswer = v.object({ content: v.object({ sha: v.string() }) })
const ShaAnswer = v.object({ sha: v.string() })
const RepositoryAnswer = v.object({
  private: v.boolean(),
  permissions: v.optional(v.object({ push: v.boolean() })),
})

const MESSAGES: Record<RemoteFailure, string> = {
  offline: 'Could not reach GitHub. Check your internet connection and try again.',
  auth: 'GitHub did not accept the access key. Check that it was copied in full, has not expired, and is allowed to read and write the contents of this repository.',
  'not-found':
    'GitHub could not find that repository. Check the owner and repository names, and that the access key is allowed to use this repository.',
  'not-private':
    'This repository is public, so anyone could see your recipes. Make it private on GitHub, then try again.',
  'rate-limit': 'GitHub is getting too many requests. Wait a few minutes and try again.',
  server: 'GitHub had a problem. Wait a few minutes and try again.',
}

function fail(failure: RemoteFailure): RemoteError {
  return new RemoteError(failure, MESSAGES[failure])
}

/** Reads what went wrong from the status of GitHub's answer. */
function failureOf({ status, headers }: Response): RemoteFailure {
  if (status === 401) return 'auth'
  if (status === 404) return 'not-found'
  if (status === 429) return 'rate-limit'
  if (status === 403) {
    // GitHub answers 403 both when the app has asked too much and when the key may not do this.
    // Only the first comes with one of these two headers.
    const limited = headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')
    return limited ? 'rate-limit' : 'auth'
  }
  return 'server'
}

/** Passes a good answer through and turns any other into the RemoteError that fits it. */
function expectOk(response: Response): Response {
  if (!response.ok) throw fail(failureOf(response))
  return response
}

/** Downloads the rest of an answer. A connection that drops half-way counts as offline. */
async function bytesOf(response: Response): Promise<ArrayBuffer> {
  try {
    return await response.arrayBuffer()
  } catch {
    throw fail('offline')
  }
}

async function textOf(response: Response): Promise<string> {
  return new TextDecoder().decode(await bytesOf(response))
}

/** The value the text stands for, or null when the text is not JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** Reads one of GitHub's JSON answers and checks it has the parts sync relies on. */
async function answerOf<T>(response: Response, schema: v.GenericSchema<unknown, T>): Promise<T> {
  const parsed = v.safeParse(schema, parseJson(await textOf(response)))
  if (!parsed.success) throw fail('server')
  return parsed.output
}

// btoa and atob only handle text, so bytes travel through them as one character each.
// The bytes go in a slice at a time: a whole photo is too much for one function call.
const SLICE = 0x8000

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let start = 0; start < bytes.length; start += SLICE) {
    binary += String.fromCharCode(...bytes.subarray(start, start + SLICE))
  }
  return btoa(binary)
}

/** Also accepts the line breaks GitHub puts in: atob skips them. */
function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Another write can reach the repository at the same moment (409). One more try is enough. */
async function tryTwice(send: () => Promise<Response>): Promise<Response> {
  const response = await send()
  if (response.status !== 409) return response
  await wait(RETRY_WAIT_MS)
  return send()
}

/** The kinds of call sync makes to one repository. Paths start at the repository. */
function repository({ owner, repo, token }: SyncSettings, fetchFn: typeof fetch) {
  const root = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`

  async function send(
    method: 'GET' | 'PUT' | 'DELETE',
    path: string,
    accept: string,
    body?: object,
  ): Promise<Response> {
    // A key with characters that cannot be sent is a wrong key, not a lost connection.
    if (!/^[\x21-\x7e]*$/.test(token)) throw fail('auth')
    try {
      return await fetchFn(root + path, {
        method,
        // GitHub lets browsers reuse an answer for 60 seconds, which would hide a write just made.
        cache: 'no-store',
        signal: AbortSignal.timeout(TIME_LIMIT_MS),
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: accept,
          'X-GitHub-Api-Version': API_VERSION,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      })
    } catch {
      // Running out of time counts as offline too: sync tries again later by itself.
      throw fail('offline')
    }
  }

  return {
    get: (path: string, accept = JSON_ANSWER) => send('GET', path, accept),
    put: (path: string, body: object) => send('PUT', path, JSON_ANSWER, body),
    remove: (path: string, body: object) => send('DELETE', path, JSON_ANSWER, body),
  }
}

/** The synced copy in a private GitHub repository: data.json and photos/<id>.jpg. */
export function createGitHubRemote(settings: SyncSettings, fetchFn: typeof fetch = fetch): Remote {
  const { get, put, remove } = repository(settings, fetchFn)

  return {
    async readData() {
      const response = await get(DATA_FILE)
      if (response.status === 404) return null
      const file = await answerOf(expectOk(response), FileAnswer)
      // Above 1 MB GitHub leaves the content out of its answer, so it is fetched on its own.
      const text =
        file.encoding === 'base64'
          ? new TextDecoder().decode(fromBase64(file.content))
          : await textOf(expectOk(await get(DATA_FILE, RAW_ANSWER)))
      return { json: parseJson(text), sha: file.sha }
    },

    async writeData(doc, previousSha) {
      const response = await put(DATA_FILE, {
        message: 'Sync Dinner Plan data',
        content: toBase64(new TextEncoder().encode(JSON.stringify(doc, null, 2))),
        sha: previousSha ?? undefined,
      })
      // Either status means the repository no longer holds the version that was read.
      if (response.status === 409 || response.status === 422) return 'conflict'
      const written = await answerOf(expectOk(response), WrittenAnswer)
      return { sha: written.content.sha }
    },

    async readPhoto(id) {
      const response = await get(photoFile(id), RAW_ANSWER)
      if (response.status === 404) return null
      return new Blob([await bytesOf(expectOk(response))], { type: 'image/jpeg' })
    },

    async writePhoto(id, photo) {
      const body = {
        message: 'Add a recipe photo',
        content: toBase64(new Uint8Array(await photo.arrayBuffer())),
      }
      const response = await tryTwice(() => put(photoFile(id), body))
      // 422 means the photo is already there, which is all that was wanted.
      if (response.status !== 422) expectOk(response)
    },

    async deletePhoto(id) {
      // GitHub only removes a file when told which version of it is meant.
      const found = await get(photoFile(id))
      // 404, here and below, means the photo is not there, which is all that was wanted.
      if (found.status === 404) return
      const { sha } = await answerOf(expectOk(found), ShaAnswer)
      const body = { message: 'Remove a recipe photo', sha }
      const response = await tryTwice(() => remove(photoFile(id), body))
      if (response.status !== 404) expectOk(response)
    },
  }
}

/**
 * Resolves when the key can save into the repository and the repository is private.
 * Otherwise throws a RemoteError that says why.
 */
export async function checkAccess(
  settings: SyncSettings,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = expectOk(await repository(settings, fetchFn).get(''))
  const { private: isPrivate, permissions } = await answerOf(response, RepositoryAnswer)
  if (!isPrivate) throw fail('not-private')
  if (permissions?.push === false) {
    throw new RemoteError(
      'auth',
      'The access key can open the repository but not save to it. On GitHub, set its Contents permission to "Read and write".',
    )
  }
}
