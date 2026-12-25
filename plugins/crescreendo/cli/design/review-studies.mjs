// Use the same scale for every candidate. The designer judges the composition.
import { readFile, readdir, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { layoutFacts, layoutSvg, summary } from './layout.mjs'
import { spread } from './spread.mjs'
import { proofStrip } from './strip.mjs'

const args = process.argv.slice(2)
const mapped = args[0] === '--pair' || args[0] === '--layout'
const [output, ...files] = args.slice(mapped ? 2 : 0)
if (!output?.endsWith('.png')) {
  throw Error('Usage: node review-studies.mjs [--layout map.json | --pair folder] new.png [preview PNGs, render folders or document JSON files]')
}
// Plain reviews work without the Create catalog or its layout definitions.
const geometry = mapped ? await import('./compositions.mjs') : null
const sources = !mapped ? [] : args[0] === '--pair'
  ? await geometry.readPair(args[1])
  : [JSON.parse(await readFile(args[1], 'utf8'))]
if (files.length < sources.length) throw Error('Supply one render folder or document for each imported layout first')
async function listingPreviews() {
  const entries = await readdir('.', { withFileTypes: true })
  const stem = name => name.slice(0, -'-listing.png'.length)
  return entries.filter(entry => entry.isFile() && /^sketch(?:-.+)?-listing\.png$/.test(entry.name))
    .map(entry => entry.name)
    .sort((a,b) => stem(a).localeCompare(stem(b), 'en', { numeric:true }))
}
const inputs = files.length ? files : await listingPreviews()
if (!inputs.length) throw Error('Supply a preview PNG, render folder or document JSON. No sketch listing previews found.')
const mode = async path => (await stat(path)).isDirectory() ? 'render' : path.endsWith('.json') ? 'plan' : 'png'
const modes = await Promise.all(inputs.map(mode))
if (new Set(modes).size !== 1) throw Error('Use the same input type for all studies')

const rows = [], measured = [], changes = []
if (mapped && modes[0] === 'png') throw Error('Use render folders or document JSONs to compare the imported geometry')
const gap = 20
let width, height, layoutWidth = 0, sheetHeight = 0
for (const [index, file] of inputs.entries()) {
  const source = sources[index]
  let panel, layout
  if (modes[0] === 'png') {
    panel = await readFile(file)
  } else {
    const raw = JSON.parse(await readFile(modes[0] === 'plan' ? file : join(file, 'snapshot.json'), 'utf8'))
    const doc = raw.document ?? raw
    const facts = layoutFacts(doc)
    const count = facts.panels.length
    if (source) {
      if (source.panels.length !== count) throw Error('Match the requested slide count in the source maps')
      changes.push(geometry.traceChanges(source,doc))
    }
    const scene = spread(doc.canvas, count)
    const first = measured[0]
    if (first && (first.panels.length !== count || first.width !== facts.width || first.height !== facts.height)) {
      throw Error('Expected the same canvas and slide count in all studies')
    }
    measured.push(facts)
    if (modes[0] === 'plan') {
      panel = await sharp(layoutSvg(facts, 132, 8)).png().toBuffer()
    } else {
      const images = facts.panels.map((_, i) => join(file, (i + 1) + '.png'))
      panel = (await proofStrip(scene, images)).listing
      layout = layoutSvg(facts, 86, 5)
    }
  }
  const meta = await sharp(panel).metadata()
  if (meta.format !== 'png') throw Error('Expected a PNG preview for ' + file)
  if (width === undefined) {
    width = meta.width
    height = meta.height
  }
  if (meta.width !== width || meta.height !== height) {
    throw Error('Render all studies at the same preview size and spacing. Check ' + file)
  }
  if (modes[0] === 'png') {
    // Without layers, show broad light/dark shapes without guessing what they are.
    const small = await sharp(panel).flatten({ background: '#18181a' })
      .resize(Math.max(1, Math.round(width / 18))).greyscale().png().toBuffer()
    layout = Buffer.from(await sharp(small).resize(Math.ceil(width / 2), Math.ceil(height / 2),
      { fit: 'fill', kernel: 'nearest' }).png().toBuffer())
  }
  if (source) {
    const {width:w,height:h} = measured[index]
    if (layout) {
      const reference = geometry.sourceMap(source,86,5,h/w)
      const dims = await sharp(layout).metadata()
      layout = Buffer.from(await sharp({create:{width:dims.width,height:dims.height*2+6,channels:3,background:'#18181a'}})
        .composite([{input:layout,top:0,left:0},{input:reference,top:dims.height+6,left:0}]).png().toBuffer())
    } else {
      layout = geometry.sourceMap(source,132,8,h/w)
    }
  }
  const map = layout && await sharp(layout).metadata()
  const rowHeight = Math.max(height, map?.height ?? 0)
  const top = sheetHeight + (index ? gap : 0)
  sheetHeight = top + rowHeight
  rows.push({ input: Buffer.from(panel), left: 0, top: top + Math.floor((rowHeight - height) / 2) })
  if (layout) {
    layoutWidth = Math.max(layoutWidth, map.width + gap)
    rows.push({ input: layout, left: width + gap, top: top + Math.floor((rowHeight - map.height) / 2) })
  }
}
const sheet = await sharp({ create: {
  width: width + layoutWidth, height: sheetHeight, channels: 4, background: '#18181a',
} }).composite(rows).png().toBuffer()
await writeFile(output, sheet, { flag: 'wx' })
console.log('Open', output, 'to compare these rows from the top:', ...inputs)
if (measured.length) {
  console.log('Projected root planes. Coral = text, pale = app UI, blue = other (groups included). Bars show solid fills. Screen poses per home slide are [X,Y,Z,vertical FOV] in degrees. Verify thickness and joins in the render.')
  const counts = new Map()
  for (const [i, facts] of measured.entries()) {
    const result = summary(facts)
    console.log(inputs[i], JSON.stringify(result))
    for (const key of result.order) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  console.log('Projected top edges by home slide, across all studies:', JSON.stringify(Object.fromEntries(counts)))
} else {
  console.log('Right: coarse light and dark areas only. For layer positions and frame fills, pass render folders or document JSON files.')
}

if (mapped) {
  console.log('Source maps for', ...inputs.slice(0,sources.length), modes[0] === 'render' ? 'below their rendered boxes.' : 'on the right.')
  console.log('Unlinked = missing slot ID. Judge the visual result from the pictures.')
  console.log('Changes [id, source xywh %, actual xywh %, page, Z, optional before/after [X,Y,Z,FOV]]. Compare the images before judging.')
  for (const row of changes) console.log(JSON.stringify(row))
}
