// Refuses a build that must not be published: node tools/check-dist.mjs <dir>
// The main risk is a Git LFS pointer (a short text file) in place of a photo.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node tools/check-dist.mjs <dir>')

const signatures = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8,
  png: (b) => b.toString('latin1', 1, 4) === 'PNG',
  mp4: (b) => b.toString('latin1', 4, 8) === 'ftyp',
  pdf: (b) => b.toString('latin1', 0, 4) === '%PDF',
}

const problems = []
const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
let media = 0
for (const file of files) {
  const path = join(file.parentPath, file.name)
  const isMedia = signatures[file.name.split('.').pop().toLowerCase()]
  const bytes = await readFile(path)
  if (bytes.toString('latin1', 0, 40).startsWith('version https://git-lfs')) problems.push(`${path}: Git LFS pointer`)
  else if (isMedia && !isMedia(bytes)) problems.push(`${path}: not a valid file of its type`)
  if (isMedia) media++
}
for (const name of ['index.html', '404.html', 'CNAME', 'version.json']) {
  if (!files.some((f) => f.name === name && f.parentPath === dir)) problems.push(`${name} is missing`)
}
if (!media) problems.push('no photos or videos found')

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${files.length} files, ${media} of them photos, videos or PDFs: all valid`)
