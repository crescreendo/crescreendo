// Local discovery only. Keep the original files, their context and the choice of art with the designer.
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import sharp from 'sharp'

const [source, destination] = process.argv.slice(2)
if (!source || !destination) throw Error('Usage: node app-assets.mjs <source folder> <new review folder>')
const skip = new Set(['node_modules', 'Pods', 'Carthage', 'build', 'DerivedData', 'dist'])
const raster = /\.(png|jpe?g|webp|gif|avif|heic|tiff?)$/i
const artwork = /\.(svg|pdf|lottie|riv|apng|usdz|scn|sketch|psd)$/i
const rows = []

async function walk(dir = '') {
  const entries = await readdir(join(source, dir), { withFileTypes: true })
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
    const file = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!skip.has(entry.name)) await walk(file)
    } else if (entry.isFile() && (raster.test(file) || artwork.test(file) ||
        (/\.json$/i.test(file) && /lottie|animation/i.test(file) && entry.name !== 'Contents.json'))) {
      rows.push({ file })
    }
  }
}

await walk()
await mkdir(dirname(resolve(destination)), { recursive: true, mode: 0o700 })
await mkdir(destination, { mode: 0o700 })
const columns = 5, tile = 184, perPage = columns * 5
const cells = []
let pages = 0
async function flush() {
  const width = columns * tile, height = Math.ceil(cells.length / columns) * tile
  const buffer = await sharp({ create: { width, height, channels: 3, background: '#81858a' } })
    .composite(cells).png().toBuffer()
  await writeFile(join(destination, 'sheet-' + (++pages) + '.png'), buffer, { flag: 'wx' })
  cells.length = 0
}

for (const item of rows) {
  if (!raster.test(item.file)) continue
  const image = sharp(join(source, item.file), { limitInputPixels: 64 * 1024 * 1024 })
  try {
    const { width, height } = await image.metadata()
    Object.assign(item, { width, height })
    const { data, info } = await image.rotate().resize(tile - 16, tile - 16, { fit: 'inside' })
      .png().toBuffer({ resolveWithObject: true })
    const col = cells.length % columns, row = Math.floor(cells.length / columns)
    cells.push({ input: data, left: col * tile + Math.floor((tile - info.width) / 2),
      top: row * tile + Math.floor((tile - info.height) / 2) })
    Object.assign(item, { sheet: 'sheet-' + (pages + 1) + '.png', row: row + 1, column: col + 1 })
  } catch {
    item.previewUnavailable = true
  }
  if (cells.length === perPage) await flush()
}
if (cells.length) await flush()
await writeFile(join(destination, 'index.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' })
console.log(JSON.stringify({ index: resolve(destination, 'index.json'), files: rows.length, sheets: pages,
  withoutPreview: rows.filter(item => !item.sheet).length }))
