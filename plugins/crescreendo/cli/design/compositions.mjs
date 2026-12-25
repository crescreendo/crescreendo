// Import page geometry, not a sample app's pixels, copy or styles.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { layouts } from './create-layouts.mjs'
import { library, sheet } from './references.mjs'
import { spread } from './spread.mjs'
import { layoutSvg } from './layout.mjs'

const fingerprint = deck => createHash('sha256').update(deck.hashes.join(',')).digest('hex')
const compatible = (map, deck) => map.id === deck?.id && map.panels.length === deck.hashes.length && map.fingerprint === fingerprint(deck)
const colors = { title: 'text', phone: 'screen', detail: 'screen', art: 'other' }
const load = async file => JSON.parse(await readFile(file, 'utf8'))

function slots(boxes, slide, side) {
  if (!Array.isArray(boxes) || !boxes.length) throw Error('Missing boxes on slide ' + slide)
  return boxes.map(([role, x, y, w, h, rotation = 0, scope = 'home', pose], j) => {
    if (!Object.hasOwn(colors, role) || ![x,y,w,h,rotation].every(Number.isFinite) ||
        w <= 0 || h <= 0 || !['home','panorama'].includes(scope)) throw Error('Check slot on slide ' + slide)
    const slot = { id: [side,slide,role,j+1].join('-'), role, x, y, w, h, rotation, scope }
    if (pose !== undefined) {
      if (role !== 'phone' || !Array.isArray(pose) || ![2,3].includes(pose.length) ||
          !pose.every(Number.isFinite) || (pose.length === 3 && (pose[2] < 1 || pose[2] > 60)))
        throw Error('Expected phone [rotationX, rotationY, optional FOV 1–60] on slide ' + slide)
      slot.tilt = { rotationX: pose[0], rotationY: pose[1] }
      if (pose.length === 3) slot.camera = { verticalFovDegrees: pose[2] }
    }
    return slot
  })
}

function pickLayout(decks, spec, extra, side) {
  const [id, pages, ...bad] = spec.split(':')
  const deck = decks.find(d => d.id === id)
  if (!deck || bad.length) throw Error('Expected a Create ID with optional colon and page numbers')
  const map = [...extra, ...layouts].find(m => compatible(m, deck))
  if (!map) throw Error('No matching layout for ' + id + '. Run list or trace this capture.')
  const indices = pages === undefined ? map.panels.map((_, k) => k+1) : pages.split(',').map(Number)
  if (!indices.length || indices.some(n => !Number.isInteger(n) || !map.panels[n-1])) throw Error('Choose pages within ' + id)
  const panels = indices.map((source, k) => ({
    source, hash: deck.hashes[source-1], slots: slots(map.panels[source-1], k+1, side),
  }))
  return { side, id, name: deck.name, fingerprint: map.fingerprint, panels }
}

export function pickPair(decks, specs, extra = []) {
  if (specs.length !== 2) throw Error('Choose A and B')
  const pair = specs.map((spec, i) => pickLayout(decks, spec, extra, i ? 'b' : 'a'))
  checkPair(pair)
  return pair
}

function checkPair([a,b]) {
  if (a.id === b.id) throw Error('Choose two distinct Create sets')
  if (a.panels.length !== b.panels.length || !a.panels.length) throw Error('Select the same number of pages for A and B')
  const boxes = map => JSON.stringify(map.panels.map(p => p.slots.map(s => [s.role,s.x,s.y,s.w,s.h,s.scope])))
  if (boxes(a) === boxes(b)) throw Error('These selections load identical boxes. Pick a different sequence.')
}

export async function readPair(folder) {
  const pair = await Promise.all(['a','b'].map(side => load(join(folder, side + '.json'))))
  checkPair(pair)
  return pair
}

// draw receives local coordinates. It may adapt a box, add layers or drop a slot.
// Keep the slot ID on the primary object so a review can compare its real position.
export async function compose(layout, canvas, draw) {
  const scene = spread(canvas, layout.panels.length)
  const placements = []
  for (const [home, panel] of layout.panels.entries()) {
    for (const slot of panel.slots) {
      const { x,y,w,h } = slot
      const frame = { x: x*canvas.width/100, y: y*canvas.height/100, width: w*canvas.width/100, height: h*canvas.height/100 }
      const made = await draw({ ...slot, frame, home, source: panel.source })
      if (!made) continue
      for (const [j, layer] of [made].flat().entries()) {
        const id = j ? slot.id + '-' + (j+1) : slot.id
        const local = layer.frame ?? frame
        const phone = j === 0 && layer.type === 'MOCKUP'
        placements.push({ home, scope: slot.scope, layer: {
          rotation: slot.rotation,
          ...(phone && slot.tilt && { tilt: { ...slot.tilt } }),
          ...(phone && slot.camera && layer.device?.frameStyle !== 'flat' && { camera: { ...slot.camera } }),
          ...layer, id, frame: { ...local, x: local.x + scene.windows[home].left },
        } })
      }
    }
  }
  return scene.arrange(placements)
}

function view(item) {
  return [item.tilt?.rotationX ?? 0, item.tilt?.rotationY ?? 0, item.rotation ?? 0, item.camera?.verticalFovDegrees ?? null]
}

export function traceChanges(map, doc) {
  const layers = new Map(doc.frames.flatMap(f => f.children.map(l => [l.id,{ layer:l, page:f.index }])))
  const {width,height} = doc.canvas
  const pct = (v,d) => Math.round(v * 1000 / d) / 10
  const changes = []
  for (const [page,panel] of map.panels.entries()) for (const s of panel.slots) {
    const found = layers.get(s.id)
    if (!found) { changes.push([s.id,'unlinked']); continue }
    const {x,y,width:w,height:h} = found.layer.frame
    const actual = [pct(x,width),pct(y,height),pct(w,width),pct(h,height)]
    const from = [s.x,s.y,s.w,s.h]
    const before = view(s), after = view(found.layer)
    const changedView = before.some((v,i) => v !== after[i])
    if (from.some((v,i) => v !== actual[i]) || found.page !== page || changedView)
      changes.push([s.id, from, actual, found.page+1, after[2], ...(changedView ? [{before,after}] : [])])
  }
  return { source:map.id, pages:map.panels.map(p=>p.source), changes }
}

export function sourceMap(layout, panelWidth, gap, aspect) {
  const panels = layout.panels.map(p => ({
    boxes: p.slots.map(s => ({ ...s, role:colors[s.role], y:s.y*aspect, h:s.h*aspect, angle:s.rotation })),
  }))
  return layoutSvg({width:100,height:100*aspect,panels}, panelWidth, gap)
}

async function main(args) {
  const online = args[0] === '--online'
  if (online) args.shift()
  const [action, ...params] = args
  const decks = await library(online)
  const available = layouts.filter(m => decks.some(d => compatible(m,d)))
  if (action === 'list') {
    for (const m of available) console.log(m.id, m.name, m.panels.length, 'pages —', m.description)
    if (!available.length) throw Error('No matching layouts. Use trace for a capture from this index.')
    return
  }
  if (action === 'trace' && params.length === 2) {
    const [file,id] = params
    const deck = decks.find(d => d.id === id)
    if (!deck) throw Error('Unknown Create ID')
    await writeFile(file, JSON.stringify({id, fingerprint:fingerprint(deck), panels:deck.hashes.map(()=>[])},null,2), {flag:'wx'})
    return
  }
  const count = action === 'single' ? 1 : action === 'pair' ? 2 : 0
  if (!count || params.length < count + 1 || params.length > count * 2 + 1)
    throw Error('Use list, trace file.json ID, single new-folder ID:1,2 [trace.json], or pair new-folder A:1,2 B:2,3 [trace.json ...]')
  const [folder, ...values] = params
  const specs = values.slice(0, count)
  const extra = await Promise.all(values.slice(count).map(load))
  const selected = count === 1 ? [pickLayout(decks, specs[0], extra, 'a')] : pickPair(decks, specs, extra)
  const rows = []
  let top = 0
  for (const layout of selected) {
    const image = await sheet([{hashes:layout.panels.map(p=>p.hash)}],[],online)
    const {width,height} = await sharp(image).metadata()
    const map = await sharp(sourceMap(layout,164,6,height/164)).png().toBuffer()
    rows.push({ input:image,top,left:0 },{ input:map,top:top+height+6,left:0 })
    top += height*2+40
    console.log(layout.side,layout.name,layout.panels.map(p=>p.source),width,height)
  }
  const {width} = await sharp(rows[0].input).metadata()
  const board = await sharp({create:{width,height:top,channels:3,background:'#18181a'}}).composite(rows).png().toBuffer()
  await mkdir(folder)
  await writeFile(join(folder,'sources.png'),board,{flag:'wx'})
  for (const map of selected) await writeFile(join(folder,map.side+'.json'),JSON.stringify(map,null,2),{flag:'wx'})
  console.log('Open', join(folder, 'sources.png'), 'and use compose() with', ...selected.map(m => join(folder, m.side + '.json')))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1 })
}
