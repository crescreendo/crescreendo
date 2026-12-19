// Pose the same two details in every study. Coordinates are flat display pixels.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { spread } from './spread.mjs'

const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const pair = a => Array.isArray(a) && a.length === 2
const centre = ([x, y, w, h]) => [x + w / 2, y + h / 2]
const corners = ([x, y, w, h]) => [[x, y], [x+w, y], [x+w, y+h], [x, y+h]]
const delta = ([x, y], [u, v]) => [u - x, v - y]
const direction = ([x, y]) => Math.atan2(y, x)
function rect(box, [w, h]) {
  if (!numbers(box, 4) || box[0] < 0 || box[1] < 0 || box[2] <= 0 || box[3] <= 0
    || box[0]+box[2] > w || box[1]+box[3] > h) throw Error('Expected a rectangle inside the source')
  return box
}

// Touching edges have no area in common. Test both rectangles' axes.
function overlap(a, b) {
  return [a,b].every(p => [0,1].every(i => {
    const [u,v] = delta(p[i], p[i+1])
    const axis = ([x,y]) => u*x + v*y
    const A = a.map(axis), B = b.map(axis)
    return Math.max(...A) > Math.min(...B) && Math.max(...B) > Math.min(...A)
  }))
}

function pose({ at, width, angle = 0, crop }, detail) {
  const box = rect(crop ?? [0, 0, ...detail.size], detail.size)
  if (!numbers(at, 2) || !Number.isFinite(width) || width <= 0 || !Number.isFinite(angle))
    throw Error('Expected at [x,y], positive width and finite angle')
  const scale = width / box[2], rad = angle * Math.PI / 180
  const c = scale * Math.cos(rad), s = scale * Math.sin(rad)
  const origin = centre(detail.rect)
  function project(point) {
    const [x, y] = delta(origin, point)
    return [at[0] + c*x - s*y, at[1] + s*x + c*y]
  }
  const [x,y] = project(centre(box)), height = box[3]*scale
  const frame = { x:x-width/2, y:y-height/2, width, height }
  if (!Object.values(frame).every(Number.isFinite)) throw Error('Degenerate pose')
  return { box, angle, frame, outline:corners(box).map(project), project }
}

function through(targets, [left, right]) {
  if (!left.hash || left.hash !== right.hash) throw Error('One view needs both details in the same original capture')
  if (!pair(targets) || !targets.every(t => numbers(t,2))) throw Error('Expected two target points')
  const a = delta(centre(left.rect), centre(right.rect)), b = delta(...targets)
  if (!Math.hypot(...a) || !Math.hypot(...b)) throw Error('Choose distinct centres and targets')
  const angle = (direction(b) - direction(a)) * 180 / Math.PI
  return pose({ at:targets[0], width:left.size[0]*Math.hypot(...b)/Math.hypot(...a),
    angle:((angle + 540) % 360) - 180 }, left)
}

export function solve(canvas, details, study) {
  const scene = spread(canvas, 2)
  if (!pair(details)) throw Error('Expected left and right details')
  for (const d of details) {
    if (!numbers(d.size, 2)) throw Error('Expected source size [width,height]')
    rect(d.rect, d.size)
  }
  const { views, via, front = 1 } = study
  if ((via !== undefined) === (views !== undefined) || (views !== undefined && !pair(views))
    || ![0,1].includes(front)) throw Error('Use either via or two views, front index 0 or 1')
  const poses = views ? views.map((v,i) => pose(v, details[i])) : [through(via, details)]
  const marks = details.map((d,i) => {
    const p = poses[i] ?? poses[0], win = scene.windows[i]
    const polygon = corners(d.rect).map(p.project)
    const xs = polygon.map(v=>v[0]), ys = polygon.map(v=>v[1])
    const [x,y,w,h] = p.box
    return { polygon, cropped:corners(d.rect).some(([u,v])=>u<x || u>x+w || v<y || v>y+h),
      margins:[Math.min(...xs)-win.left, Math.min(...ys), win.right-Math.max(...xs), scene.height-Math.max(...ys)],
      covered:!!views && i!==front && overlap(polygon, poses[front].outline) }
  })
  return { name:study.name, poses, marks, front:views ? front : null,
    overlap:!!views && overlap(poses[0].outline, poses[1].outline) }
}

const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function build(file, out) {
  const { canvas, details, studies } = JSON.parse(readFileSync(file,'utf8'))
  if (!pair(details) || !Array.isArray(studies) || !studies.length) throw Error('Expected two details and studies')
  const scene = spread(canvas, 2), images = new Map()
  const sources = details.map(({ file:png, name, copy, rect }) => {
    if (![name,copy].every(s => typeof s==='string' && s.trim())) throw Error('Name the detail and its copy')
    const data = readFileSync(resolve(dirname(file),png))
    if (data.length < 33 || data.toString('hex',0,16)!=='89504e470d0a1a0a0000000d49484452') throw Error('Expected PNG')
    const size = [data.readUInt32BE(16), data.readUInt32BE(20)]
    const hash = createHash('sha256').update(data).digest('hex')
    images.set(hash, `<image id="s${hash}" width="${size[0]}" height="${size[1]}" href="data:image/png;base64,${data.toString('base64')}"/>`)
    return { name, copy, rect, hash, size }
  })
  const results = studies.map(s => solve(canvas,sources,s))
  const originals = sources.map(({hash, size, rect, name}, i) =>
    `<svg viewBox="0 0 ${size.join(' ')}"><title>${escape(name)}</title><use href="#s${hash}"/>
      <polygon points="${corners(rect).join(' ')}" fill="none" stroke="${i?'#ea2979':'#008cfa'}" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
  ).join('')
  function card({ name, poses, marks, front, overlap }, n) {
    const { type, background = '#e5e7ed', ink = '#141b32' } = studies[n]
    if (typeof name!=='string' || !name.trim()) throw Error('Name each study')
    if (!pair(type) || !type.every(a=>numbers(a,3) && a[2]>0)
      || ![background,ink].every(c=>/^#[0-9a-f]{6}$/i.test(c))) throw Error('Expected two type positions and hex colours')
    const layers = (front===null ? [0] : [1-front,front]).map(i=>{
      const {box, angle, frame:f} = poses[i]
      return `<g class="${i===front?'front':'back'}" transform="rotate(${angle} ${f.x+f.width/2} ${f.y+f.height/2})">
        <svg x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" viewBox="${box.join(' ')}" overflow="hidden"><use href="#s${sources[i].hash}"/></svg></g>`
    }).join('')
    const outlines = marks.map(({polygon},i)=>`<polygon class="mark ${front===i?'front':''}" points="${polygon.join(' ')}" fill="none" stroke="${i?'#ea2979':'#008cfa'}" stroke-width="3" vector-effect="non-scaling-stroke"/>`).join('')
    const panels = scene.windows.map((win,i)=>{
      const [x,y,size] = type[i]
      const lines = sources[i].copy.split('\n').map((t,k)=>`<text x="${win.left+x}" y="${y+k*size*1.04}">${escape(t)}</text>`).join('')
      return `<svg viewBox="${win.left} 0 ${canvas.width} ${canvas.height}" style="background:${background}">${layers}<g class="copy" fill="${ink}" font-size="${size}" font-weight="bold">${lines}</g>${outlines}</svg>`
    }).join('')
    const rows = marks.map((m,i)=>`<p>${escape(sources[i].name)} · ${m.margins.map(Math.floor).join(' / ')}${m.cropped?' · source crop':''}${m.covered?' · front overlap':''}</p>`).join('')
    return `<article><h2>${escape(name)}</h2><div>${panels}</div>${rows}<small>${front===null?'One source across both':overlap?'Overlapping views':'Separate views'}</small></article>`
  }
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Composition studies</title>
<style>
body{background:#191b20;color:white;font:15px/1.5 system-ui;margin:20px auto;padding:0 16px;max-width:1450px}
label{margin-right:1em;cursor:pointer}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,345px),1fr));gap:18px}
article{min-width:0;max-width:620px}div{display:flex;gap:6px}div>svg{width:0;flex:1;overflow:hidden}
h2{font-size:16px;overflow-wrap:anywhere}p,small{color:#c6c9d4;font-size:13px;margin:6px 0;overflow-wrap:anywhere}
details{margin-top:20px;max-width:540px}summary{cursor:pointer;margin-bottom:12px}
#join:checked~main div{gap:0}#rear:checked~main .front,#type:checked~main .copy,
#show:not(:checked)~main .mark{display:none}
</style>
<svg width="0" height="0"><defs>${[...images.values()].join('')}</defs></svg>
<input type="checkbox" id="show"><label for="show">Details</label><input type="checkbox" id="join"><label for="join">Close gap</label>
<input type="checkbox" id="rear"><label for="rear">Hide front</label><input type="checkbox" id="type"><label for="type">Hide copy</label>
<p>Flat studies · Detail margins in px, left / top / right / bottom. Negative values extend outside the intended slide. Check type, rims and depth in the export.</p>
<main>${results.map(card).join('')}</main>
<details><summary>Originals and marked details</summary><div>${originals}</div></details></html>`
  writeFileSync(out, page, { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({canvas,sources,results},null,2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, out] = process.argv
  if (!file || !out?.endsWith('.html')) throw Error('Usage: node studies.mjs pair.json new.html')
  build(file,out)
}
