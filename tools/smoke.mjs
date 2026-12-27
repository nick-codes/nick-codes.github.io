// Waits until a site serves this build, then checks every file: node tools/smoke.mjs <dist> <url>
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const [dist, site] = process.argv.slice(2)
if (!site) throw new Error('Usage: node tools/smoke.mjs <dist> <url>')
const minutes = Number(process.env.SMOKE_MINUTES || 15)
const { sha } = JSON.parse(await readFile(join(dist, 'version.json'), 'utf8'))
const url = (path) => `${new URL(path.split('/').map(encodeURIComponent).join('/'), site)}?v=${sha}`
const get = (path, method = 'GET') => fetch(url(path), { method, cache: 'no-store', signal: AbortSignal.timeout(20000) })
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))

async function until(what, check) {
  const deadline = Date.now() + minutes * 60000
  for (;;) {
    let problem
    try {
      problem = await check()
    } catch (error) {
      problem = error.message
    }
    if (!problem) return
    if (Date.now() > deadline) throw new Error(`${what}: ${problem}`)
    console.log(`Waiting (${what}): ${problem}`)
    await wait(15)
  }
}

// A cache-busting address per attempt, since the old version.json may be cached.
let attempt = 0
await until('new version', async () => {
  const response = await fetch(`${new URL('version.json', site)}?check=${sha}-${attempt++}`, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) return `version.json answered ${response.status}`
  const live = await response.json()
  return live.sha === sha ? '' : `still serving ${live.sha}`
})

const entries = await readdir(dist, { recursive: true, withFileTypes: true })
let files = entries
  .filter((f) => f.isFile() && !['.nojekyll', 'CNAME', '404.html'].includes(f.name))
  .map((f) => relative(dist, join(f.parentPath, f.name)))
const total = files.length
await until('files', async () => {
  const failed = []
  for (let i = 0; i < files.length; i += 20) {
    await Promise.all(files.slice(i, i + 20).map(async (path) => {
      const response = await get(path, 'HEAD').catch((error) => ({ status: error.message }))
      if (response.status !== 200) failed.push([path, response.status])
    }))
  }
  files = failed.map(([path]) => path)
  return failed.slice(0, 10).map(([path, status]) => `${path} answered ${status}`).join(', ')
})
console.log(`${site} serves ${sha}, all ${total} files answer`)
