import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'

const FOLDER = 'data.local'

/**
 * The page at /__copy. It has the dev server download the latest data, then puts that copy
 * straight into this browser's storage, in place of what was there, and forgets any sync
 * settings so the copy stays on this computer.
 */
const PAGE = `<!doctype html>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Load your data</title>
<body style="font: 16px system-ui; max-width: 32rem; margin: 3rem auto; padding: 0 1rem">
  <h1>Load the latest of your data</h1>
  <p>This downloads your data as it is now, replaces everything the local app has saved in
    this browser with it, and switches Sync off here. Your real data is only read, never
    changed.</p>
  <p>Close any other tab that has the local app open first.</p>
  <button id="load" style="font: inherit; padding: 0.5rem 1rem">Fetch the latest and replace the local data</button>
  <p id="status" role="status"></p>
  <script type="module">
    const status = document.getElementById('status')
    const done = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const fetched = async (path) => {
      const response = await fetch('/__copy/' + path)
      if (!response.ok) throw new Error((await response.text()) || 'The copy could not be read.')
      return response
    }

    document.getElementById('load').onclick = async () => {
      try {
        status.textContent = 'Downloading your data…'
        await fetched('refresh')
        status.textContent = 'Loading it into this browser…'
        const doc = await (await fetched('data.json')).json()
        const names = await (await fetched('photos')).json()
        const photos = await Promise.all(
          names.map(async (name) => [
            name.replace(/\\.jpg$/, ''),
            new Blob([await (await fetched('photos/' + name)).arrayBuffer()], { type: 'image/jpeg' }),
          ]),
        )

        const opening = indexedDB.open('dinner-plan', 1)
        opening.onupgradeneeded = () => {
          opening.result.createObjectStore('kv')
          opening.result.createObjectStore('photos')
        }
        const db = await done(opening)
        const tx = db.transaction(['kv', 'photos'], 'readwrite')
        tx.objectStore('kv').put(doc, 'doc')
        tx.objectStore('kv').delete('sync')
        tx.objectStore('photos').clear()
        for (const [id, photo] of photos) tx.objectStore('photos').put(photo, id)
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve
          tx.onerror = () => reject(tx.error)
        })
        db.close()
        location.href = '/'
      } catch (error) {
        status.textContent = error.message
      }
    }
  </script>
</body>`

/** Dev server only: downloads the copy (dev/pull-copy.mjs), serves it and the page that loads it. */
export function localCopy(): Plugin {
  return {
    name: 'local-copy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__copy', (request, response, next) => {
        const path = decodeURIComponent((request.url ?? '/').split('?')[0] ?? '/')
        const send = (type: string, body: string | Buffer) => {
          response.setHeader('Content-Type', type)
          response.setHeader('Cache-Control', 'no-store')
          response.end(body)
        }
        const answer = async () => {
          if (path === '/') return send('text/html', PAGE)
          if (path === '/refresh') {
            await promisify(execFile)(process.execPath, ['dev/pull-copy.mjs'])
            return send('text/plain', 'ok')
          }
          if (path === '/data.json') {
            return send('application/json', await readFile(join(FOLDER, 'data.json')))
          }
          if (path === '/photos') {
            return send('application/json', JSON.stringify(await readdir(join(FOLDER, 'photos'))))
          }
          if (path.startsWith('/photos/')) {
            return send('image/jpeg', await readFile(join(FOLDER, 'photos', basename(path))))
          }
          next()
        }
        answer().catch((error: unknown) => {
          response.statusCode = 404
          // The script's own last line says why, such as "GitHub answered 401 for data.json."
          const reason = error instanceof Error ? /Error: (.+)/.exec(error.message)?.[1] : undefined
          response.end(reason === undefined ? '' : `The download failed: ${reason}`)
        })
      })
    },
  }
}
