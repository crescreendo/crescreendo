// Local, read-only measurements. No project URLs, image paths or embedded code are opened.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zoomCrop } from './scene.mjs'

const [file, measurements] = process.argv.slice(2)
if (!file) throw Error('Usage: node inspect.mjs document.json [measurements.json]')
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const input = read(file)
const doc = input.document ?? input
const bindings = new Map()
function collectBindings(layers) {
  for (const layer of layers) {
    if (layer.type === 'MOCKUP') {
      const binding = layer.screenBinding
      const ref = binding?.assetRef ?? (input.manifest?.screenshots ?? input.screenshots)?.[binding?.appImageIndex]
      if (ref) bindings.set(layer.id,ref)
    }
    if (layer.children) collectBindings(layer.children)
  }
}
for (const frame of doc.frames) collectBindings(frame.children)
const declared = new Set((doc.assets ?? []).map(asset => asset.id))
const assetId = ref => declared.has(ref) ? ref : ref.replace(/^asset:/, '')
const { sources = {}, subjects = {}, modelBoxes = {} } = measurements ? read(measurements) : {}
const pending = new Set(Object.keys(subjects))
const pendingBoxes = new Set(Object.keys(modelBoxes))
const crops = [], devices = [], uses = new Map(), placements = new Map()
const round = n => Math.round(n * 1000) / 1000

function tuple(value, length, id) {
  if (!Array.isArray(value) || value.length !== length || !value.every(Number.isFinite)
    || value.some(n => n < 0) || value.slice(-2).some(n => n === 0)) {
    throw Error('Invalid dimensions or bounds for ' + id)
  }
  return value
}

function measure(layer, asset) {
  const { id, frame, crop } = layer
  const entry = { id, asset }
  if (!Object.hasOwn(sources, asset)) return { ...entry, missingSourceSize: true }
  const [W, H] = tuple(sources[asset], 2, asset)
  const [w, h] = tuple([frame.width, frame.height], 2, id)
  const scale = Math.max(w / W, h / H) * (crop?.scale ?? 1)
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('Invalid zoom for ' + id)
  const [left,top,width,height] = layer.presentation?.kind === 'linkedMagnifier'
    ? zoomCrop(layer,[W,H])
    : [(W-w/scale)*(crop?.x ?? 50)/100,(H-h/scale)*(crop?.y ?? 50)/100,w/scale,h/scale]
  const right = left + width, bottom = top + height
  entry.sourceRect = [left, top, width, height].map(round)
  entry.sourcePercent = [100 * Math.min(1, width / W), 100 * Math.min(1, height / H)].map(round)
  if (pending.has(id)) {
    const subject = subjects[id]
    const rect = tuple(Array.isArray(subject) ? subject : subject?.rect, 4, id)
    const [x, y, sw, sh] = rect
    if (x + sw > W || y + sh > H) throw Error('Subject outside source for ' + id)
    // Keep the observer's input next to the calculation. No pixel inspection happens here.
    entry.suppliedSubject = { rect }
    if (typeof subject.edge === 'string' && subject.edge.trim()) entry.suppliedSubject.edge = subject.edge.trim()
    entry.gaps = { left: round(x - left), top: round(y - top),
      right: round(right - x - sw), bottom: round(bottom - y - sh) }
    pending.delete(id)
  }
  return entry
}

// Compare untransformed boxes. A model's body and the display within it differ in aspect.
function measureDevice({ id, device, frame }, slide) {
  const basis = device.frameStyle === 'flat' ? device.flatStyle ?? 'custom' : 'hardware'
  const { width, height } = frame
  const entry = { slide, id, basis, size: [width, height] }
  if (basis === 'custom') return entry
  if (!pendingBoxes.delete(id)) return { ...entry, missingModelBox: true }
  const [w, h] = tuple(modelBoxes[id], 2, id)
  const atWidth = width * h / w
  return { ...entry, suppliedModelBox: [w, h], heightAtWidth: round(atWidth),
    heightDeltaPercent: round(100 * (height / atWidth - 1)) }
}

// Local frames before rotation, camera and clipping. Equal child coordinates
// in differently placed groups do not describe the same layout.
function walk(layers, slide, inScene = false, parents = []) {
  for (const layer of layers) {
    if (layer.visible === false || layer.opacity === 0) continue
    const { id, type, name, frame } = layer
    const box = [frame.x, frame.y, frame.width, frame.height]
    const key = JSON.stringify([type, parents, box])
    if (!placements.has(key)) placements.set(key, { type, parents, box, layers: [] })
    placements.get(key).layers.push({ slide, id })
    const track = key => {
      if (!uses.has(key)) uses.set(key, [])
      uses.get(key).push({ slide, id, name, size: [frame.width, frame.height].map(round) })
    }
    const linked = layer.presentation?.kind === 'linkedMagnifier'
    const ref = linked ? bindings.get(layer.presentation.sourceLayerId) : layer.screenBinding?.assetRef ?? layer.assetRef
    const assets = new Set()
    if (ref) assets.add(assetId(ref))
    for (const fill of layer.fills ?? []) {
      if (fill.type === 'IMAGE' && fill.visible !== false && fill.opacity !== 0) assets.add(assetId(fill.assetRef))
    }
    for (const asset of assets) track('asset:' + asset)
    if (type === 'VECTOR') {
      if (name) track('name:' + name)
      const source = layer.svg || layer.path
      if (source) track('geometry:' + createHash('sha256').update(source).digest('hex'))
    }
    if (linked) {
      const sourceLayerId = layer.presentation.sourceLayerId
      crops.push({slide, sourceLayerId, ...(ref ? measure(layer,assetId(ref)) : {id,missingSourceBinding:true})})
    } else if (type === 'IMAGE' && layer.scaleMode === 'FILL' && !layer.presentation) {
      crops.push({ slide, ...measure(layer, assetId(ref)) })
    }
    if (type === 'MOCKUP' && !inScene) devices.push(measureDevice(layer, slide))
    if (layer.children) walk(layer.children, slide, inScene || Boolean(layer.deviceScene), [...parents, box])
  }
}
doc.frames.forEach((frame, i) => walk(frame.children, i + 1))
if (pending.size) throw Error('No measured FILL image or UI Zoom for ' + [...pending].join(', '))
if (pendingBoxes.size) throw Error('No visible standalone hardware or screen model for ' + [...pendingBoxes].join(', '))
const repeats = Object.fromEntries([...uses].filter(([, entries]) => entries.length > 1))
const sharedBoxes = [...placements.values()].filter(({ layers }) => layers.some(l => l.slide !== layers[0].slide))
console.log(JSON.stringify({ sharedBoxes, crops, repeats, devices }, null, 2))
