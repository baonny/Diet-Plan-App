// Downloads a one-time copy of the synced data into data.local/ (never committed), for the
// local dev server to load: see dev/localCopy.ts. It only reads from GitHub.
// Run it from the project folder: node dev/pull-copy.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'

const settings = Object.fromEntries(
  (await readFile('.env.local', 'utf8'))
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => [
      line.slice(0, line.indexOf('=')).trim(),
      line.slice(line.indexOf('=') + 1).trim(),
    ]),
)
const { DINNER_PLAN_REPO: repo, DINNER_PLAN_TOKEN: token } = settings
if (!repo || !token) throw new Error('.env.local needs DINNER_PLAN_REPO and DINNER_PLAN_TOKEN.')

async function get(path, accept) {
  const response = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}.`)
  return response
}

const RAW = 'application/vnd.github.raw+json'
const data = await get('data.json', RAW)
if (data === null) throw new Error('The repository has no data.json yet.')
const listing = await get('photos', 'application/vnd.github+json')
const photos = listing === null ? [] : (await listing.json()).map((file) => file.name)

await rm('data.local', { recursive: true, force: true })
await mkdir('data.local/photos', { recursive: true })
await writeFile('data.local/data.json', await data.text())
for (const name of photos) {
  const photo = await get(`photos/${encodeURIComponent(name)}`, RAW)
  if (photo !== null) await writeFile(`data.local/photos/${name}`, await photo.bytes())
}

console.log(`Copied the data and ${photos.length} photo(s) into data.local/.`)
