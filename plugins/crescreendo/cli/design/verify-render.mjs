// Read-only check of one complete saved export. Only fixed file names are read;
// never follow links, URLs or resource paths from the document or render result.
import { createHash } from 'node:crypto'
import { readFile, readdir, lstat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import sharp from 'sharp'
import { describe } from './spread.mjs'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
async function read(path) {
  if (!(await lstat(path)).isFile()) throw Error('Expected a regular file')
  return readFile(path)
}

function checkDocument(snapshot, input, errors) {
  const { document, manifest } = snapshot
  const { width, height } = document.canvas
  if (![width, height].every(n => Number.isInteger(n) && n > 0) || !document.frames?.length)
    throw Error('Expected a saved canvas with indexed frames')
  if (input) {
    if (!isDeepStrictEqual(input.document, document)) errors.push('Saved document differs from in.json')
    if (input.screenshots && !isDeepStrictEqual(input.screenshots, manifest?.screenshots))
      errors.push('Saved screenshot order differs from in.json')
  }
  const layers = new Map()
  function visit(layer) {
    if (!layer.id || !layer.type) errors.push('Missing layer ID or type')
    layers.set(layer.type, (layers.get(layer.type) ?? 0) + 1)
    for (const child of layer.children ?? []) visit(child)
  }
  for (const [i, frame] of document.frames.entries()) {
    if (frame.index !== i) errors.push('Unexpected saved index for frame ' + (i + 1))
    frame.children.forEach(visit)
  }
  return Object.fromEntries(layers)
}

function diagnostics(frame, errors, notes) {
  const { readiness, captureQuality } = frame.diagnostics ?? {}
  if (!readiness || !captureQuality) notes.push('Incomplete renderer diagnostics')
  for (const report of [readiness, captureQuality]) {
    if (report?.ok === false) errors.push('Renderer check failed')
    for (const issue of report?.issues ?? []) {
      const label = [issue.code ?? 'renderer issue', issue.elementId].filter(Boolean).join(' ')
      const target = issue.severity === 'error' ? errors : notes
      target.push(label)
    }
  }
  if (readiness?.textOverflowCount) errors.push('Text overflow: ' + readiness.textOverflowCount)
  for (const text of readiness?.textMeasurements ?? []) {
    if (text.exactTextFontReady === false) errors.push('Font unavailable: ' + text.elementId)
  }
  return {
    textOverflowCount: readiness?.textOverflowCount ?? null,
    textOutsideSafeMarginCount: readiness?.textOutsideSafeMarginCount ?? null,
    fonts: readiness?.textMeasurements?.map(t => ({
      layer: t.elementId, exact: t.exactTextFontReady ?? null,
    })) ?? null,
  }
}

export async function verifyRender(folder) {
  const root = resolve(folder)
  const files = await readdir(root)
  const json = async file => JSON.parse(await read(resolve(root, file)))
  const snapshot = await json('snapshot.json')
  const receipt = await json('receipt.json')
  const errors = [], notes = [], frames = []
  const local = Array.isArray(receipt.results)
  const results = local ? receipt.results : receipt.frames
  const input = local && files.includes('in.json') ? await json('in.json') : undefined
  const layers = checkDocument(snapshot, input, errors)
  const { document, revision, manifest } = snapshot
  const { width, height } = document.canvas
  if (!Array.isArray(results)) throw Error('Missing render results')
  if (local) {
    if (!input) notes.push('No in.json for comparison')
    if (manifest?.document?.sha256 && manifest.document.sha256 !== sha(JSON.stringify(document)))
      errors.push('Saved document hash mismatch')
    if (!files.includes('row.png')) notes.push('No listing preview')
  } else {
    if (receipt.status !== 'succeeded' || receipt.ok !== true) errors.push('Render job did not succeed')
    if (!Number.isInteger(revision?.revision) || !revision?.documentHash ||
        receipt.revision?.revision !== revision.revision || receipt.revision?.documentHash !== revision.documentHash)
      errors.push('Project and render revisions do not match')
  }
  const count = document.frames.length
  const indexed = new Map()
  for (const frame of results) {
    if (!Number.isInteger(frame.index) || frame.index < 0 || frame.index >= count || indexed.has(frame.index))
      errors.push('Unexpected or duplicate result index: ' + frame.index)
    else indexed.set(frame.index, frame)
  }
  const names = new Set(document.frames.map((_, i) => (i + 1) + '.png'))
  for (const file of files) if (/^\d+\.png$/.test(file) && !names.has(file)) errors.push('Unexpected export: ' + file)
  // Decode sequentially to keep peak memory independent of slide count.
  for (let i = 0; i < count; i++) {
    const file = (i + 1) + '.png'
    const frame = indexed.get(i)
    if (!frame) { errors.push('Missing result for ' + file); continue }
    const issues = [], observations = []
    if (frame.ok !== true) issues.push('Render failed')
    const text = diagnostics(frame, issues, observations)
    try {
      const bytes = await read(resolve(root, file))
      if (sha(bytes) !== frame.sha256) issues.push('PNG hash mismatch')
      if (frame.bytes != null && frame.bytes !== bytes.length) issues.push('Byte count mismatch')
      const image = sharp(bytes, { failOn: 'warning' })
      const meta = await image.metadata()
      if (meta.format !== 'png' || meta.width !== width || meta.height !== height)
        issues.push('Expected ' + width + 'x' + height + ' PNG')
      else {
        const opaque = (await image.stats()).isOpaque
        frames.push({ file, alpha: meta.hasAlpha, opaque, ...text })
      }
    } catch (e) {
      issues.push(e.code === 'ENOENT' ? 'Missing file' : 'Cannot read or decode image')
    }
    for (const issue of issues) errors.push(file + ': ' + issue)
    for (const note of observations) notes.push(file + ': ' + note)
  }
  // A neighbouring digest list is optional. Never open arbitrary paths from it.
  let preserved
  if (local) {
    const lock = await read(root + '.lock').catch(e => { if (e.code !== 'ENOENT') throw e })
    if (lock) {
      const expected = JSON.parse(lock)
      const allowed = new Set([...names, 'snapshot.json', 'receipt.json', 'in.json', 'row.png'])
      preserved = true
      for (const name of allowed) {
        if (!files.includes(name) || sha(await read(resolve(root, name))) !== expected[name]) {
          errors.push('Preserved file missing or changed: ' + name)
          preserved = false
        }
      }
    }
  }
  const joins = describe(document).joins.map(({ panels, projectedRoots }) => ({ panels, projectedRoots }))
    .filter(join => join.projectedRoots.length)
  return { ok: !errors.length, errors, notes, width, height, frames, layers, preserved, joins }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length < 3) throw Error('Usage: node verify-render.mjs <export-folder> [...]')
  for (const folder of process.argv.slice(2)) {
    try {
      const report = await verifyRender(folder)
      console.log(JSON.stringify({ folder, ...report }))
      if (!report.ok) process.exitCode = 1
    } catch (error) {
      console.error(JSON.stringify({ folder, ok:false, error: error instanceof SyntaxError ? 'Invalid JSON' : error.message }))
      process.exitCode = 1
    }
  }
}
