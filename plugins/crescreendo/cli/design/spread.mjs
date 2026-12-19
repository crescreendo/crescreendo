// Work in one coordinate system across neighbouring slides. Only roots change space.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function spread({ width, height, gutter = 0 }, count) {
  if (![width, height, gutter].every(Number.isFinite) || width <= 0 || height <= 0 || gutter < 0
    || !Number.isSafeInteger(count) || count < 1) throw Error('Invalid canvas or panel count')
  const windows = Array.from({ length: count }, (_, i) => {
    const left = i * (width + gutter)
    return { left, right: left + width }
  })
  return {
    width: windows.at(-1).right, height, windows,
    // Intersect horizontal constraints for a rigid translation of the rendered object.
    shiftRange(marks) {
      if (!Array.isArray(marks) || !marks.length) throw Error('Expected projected marks')
      let minDx = -Infinity, maxDx = Infinity, lowerMark, upperMark
      for (const [i, mark] of marks.entries()) {
        const { panel, left, right } = mark ?? {}
        if (!Number.isInteger(panel) || !windows[panel] || ![left, right].every(Number.isFinite)
          || right <= left) throw Error('Invalid projected mark ' + i)
        const lo = windows[panel].left - left
        const hi = windows[panel].right - right
        if (lo > minDx) { minDx = lo; lowerMark = i }
        if (hi < maxDx) { maxDx = hi; upperMark = i }
      }
      return { minDx, maxDx, lowerMark, upperMark, shortfall: Math.max(0, minDx - maxDx) }
    },
    // The input is a top-level layer in spread coordinates. Insert the returned root once.
    // The third argument deliberately overrides only this root's projection.
    on(index, layer, scope) {
      if (!Number.isInteger(index) || !windows[index]) throw Error('Unknown home panel')
      const { frame } = layer
      if (!Number.isFinite(frame?.x)) throw Error('Expected a root with a numeric frame.x')
      const placed = { ...layer, frame: { ...frame, x: frame.x - windows[index].left } }
      if (scope === undefined) return placed
      if (scope !== 'home' && scope !== 'panorama') throw Error('Expected home or panorama')
      placed.extensions = {
        ...layer.extensions,
        crescreendo: { ...layer.extensions?.crescreendo, projectionScope: scope },
      }
      return placed
    },
  }
}

// Include nested layers. Local coordinates and angles exclude their parents' transforms.
function visitLayers(frames, visit) {
  function walk(layers, slide, parents) {
    for (const layer of layers) {
      if (layer.visible === false || layer.opacity === 0) continue
      const { id, type, tilt, rotation = 0, children } = layer
      const anglesXYZ = [tilt?.rotationX ?? 0, tilt?.rotationY ?? 0, rotation]
      visit(layer, { slide, id, type, parents, anglesXYZ })
      if (children) walk(children, slide, [...parents, id])
    }
  }
  for (const frame of frames) walk(frame.children, frame.index + 1, [])
}

// Return a document for local comparison. Keep the binding, crop, box and camera.
export function withoutRotation(document, ids) {
  if (!Array.isArray(ids) || !ids.length) throw Error('Choose layer IDs from rotations')
  const copy = structuredClone(document)
  const pending = new Set(ids)
  visitLayers(copy.frames, (layer, { anglesXYZ }) => {
    if (!anglesXYZ.some(a => a !== 0) || !pending.delete(layer.id)) return
    if (layer.rotation) layer.rotation = 0
    if (layer.tilt?.rotationX) layer.tilt.rotationX = 0
    if (layer.tilt?.rotationY) layer.tilt.rotationY = 0
  })
  if (pending.size) throw Error('No visible rotation for ' + [...pending].join(', '))
  return copy
}

// Hide by identity across the whole strip, including every projection of a panorama.
export function withoutLayers(document, ids) {
  if (!Array.isArray(ids) || !ids.length) throw Error('Choose layer IDs to hide')
  const copy = structuredClone(document)
  const pending = new Set(ids)
  visitLayers(copy.frames, layer => {
    if (pending.delete(layer.id)) layer.visible = false
  })
  if (pending.size) throw Error('No visible layer for ' + [...pending].join(', '))
  return copy
}

export function describe({ canvas, frames, assets = [] }) {
  const { windows } = spread(canvas, frames.length)
  const declared = new Set(assets.map(a => a.id))
  const homes = frames.map(() => new Set())
  const spans = windows.slice(1).map(() => [])
  function collect(layer, sources) {
    if (layer.visible === false || layer.opacity === 0) return
    const add = ref => {
      if (ref) sources.add(declared.has(ref) ? ref : ref.replace(/^asset:/, ''))
    }
    add(layer.assetRef)
    add(layer.screenBinding?.assetRef)
    for (const fill of layer.fills ?? []) {
      if (fill.type === 'IMAGE' && fill.visible !== false && fill.opacity !== 0) add(fill.assetRef)
    }
    for (const child of layer.children ?? []) collect(child, sources)
  }
  const layout = windows.map((_, i) => ({
    slide: i + 1, scope: { home: [], panorama: [] }, text: [], visuals: [], devices: [],
  }))
  const rotations = []
  const roots = []
  for (const slide of frames) {
    const { index, children } = slide
    if (!Number.isInteger(index) || !windows[index]) throw Error('Unknown frame index')
    collect({ fills: slide.fills }, homes[index])
    for (const root of children) {
      if (root.visible === false || root.opacity === 0) continue
      const { id, type, frame, rotation = 0, tilt } = root
      const sources = new Set()
      collect(root, sources)
      for (const source of sources) homes[index].add(source)
      const scope = root.extensions?.crescreendo?.projectionScope ?? 'panorama'
      layout[index].scope[scope].push(id)
      const left = windows[index].left + frame.x
      const right = left + frame.width
      const panels = windows.flatMap((w, i) => left < w.right && right > w.left ? [i + 1] : [])
      if (scope !== 'home') {
        // Consecutive windows intersecting a box share a join after each but the last.
        for (const panel of panels.slice(0, -1)) spans[panel - 1].push({ id, type, sources: [...sources] })
      }
      if (type !== 'MOCKUP' && !root.deviceScene && panels.length === 1 && panels[0] === index + 1) continue
      roots.push({
        id, type, home: index + 1, scope,
        boxX: [left, right], boxPanels: panels,
        offsetFromHomeCentre: frame.x + (frame.width - canvas.width) / 2,
        anglesXYZ: [tilt?.rotationX ?? 0, tilt?.rotationY ?? 0, rotation],
      })
    }
  }
  visitLayers(frames, (layer, pose) => {
    if (pose.anglesXYZ.some(a => a !== 0)) rotations.push(pose)
    const { id, type, parents, slide } = pose
    const row = layout[slide - 1]
    if (type === 'TEXT') {
      const { x, y, width, height } = layer.frame
      // Declared values only. A linked style or a styled range may change the face.
      const { style, textStyleId, styleOverrides, styleRuns } = layer
      const runs = styleRuns?.filter(run => run.style).map(({ start, end, style }) => ({ start, end, style }))
      row.text.push({ id, parents, align: style?.textAlign ?? null,
        style, textStyleId, styleOverrides, ...(runs?.length ? { runs } : {}),
        breaks: (layer.characters ?? '').match(/\r\n?|\n/g)?.length ?? 0, box: [x, y, width, height] })
    } else if (layer.frame) {
      const { x, y, width, height } = layer.frame
      const assetRef = layer.screenBinding?.assetRef ?? layer.assetRef
      row.visuals.push({ id, type, parents, box: [x, y, width, height], ...(assetRef ? { assetRef } : {}) })
    }
    if (type === 'MOCKUP') {
      const { frameStyle, flatStyle, colorway, appearance } = layer.device ?? {}
      row.devices.push({ id, parents, frameStyle, flatStyle, colorway, appearance,
        bezelColor: layer.frameStyle?.bezelColor ?? layer.device?.bezelColor })
    }
  })
  return {
    note: 'One-based panels. Sources by home assignment, not visibility. Spans use root boxes before transforms, effects, clipping and occlusion. Text and visual boxes are local to their parent before transforms. Styles are declarations, breaks count explicit newlines. Check exports.',
    windows, layout,
    joins: spans.map((spanningRoots, i) => ({
      panels: [i + 1, i + 2], leftSources: [...homes[i]], rightSources: [...homes[i + 1]],
      bothHomes: [...homes[i]].filter(s => homes[i + 1].has(s)), spanningRoots,
    })),
    roots, rotations,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, mode, ...ids] = process.argv
  if (!file || ![undefined, '--level', '--hide'].includes(mode)) {
    throw Error('Usage: node spread.mjs document.json [--level layer-id ... | --hide layer-id ...]')
  }
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const doc = data.document ?? data
  const compare = mode === '--hide' ? withoutLayers : withoutRotation
  console.log(JSON.stringify(mode ? compare(doc, ids) : describe(doc), null, 2))
}
