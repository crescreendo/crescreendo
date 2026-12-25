// Draw in the same coordinate system as the screen and headline. Measure the
// painted area with the bundled SVG rasterizer and keep the original vectors.
import { createHash } from 'node:crypto'
import sharp from 'sharp'

const tags = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line',
  'defs', 'linearGradient', 'radialGradient', 'stop'])
const attributes = new Set(['id', 'transform', 'd', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry',
  'x1', 'x2', 'y1', 'y2', 'points', 'opacity', 'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width',
  'stroke-dasharray', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform'])
export const element = (tag, attrs, ...children) => ({ tag, attrs, children })
export const group = (transform, ...children) => element('g', { transform }, children)
export const path = (d, fill, attrs) => element('path', { d, fill, ...attrs })
export const stroke = (d, color, width, attrs) => path(d, 'none', {
  stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs,
})
export const circle = (cx, cy, r, fill, attrs) => element('circle', { cx, cy, r, fill, ...attrs })
export const ellipse = (cx, cy, rx, ry, fill, attrs) => element('ellipse', { cx, cy, rx, ry, fill, ...attrs })
export const rect = (x, y, width, height, fill, attrs) => element('rect', { x, y, width, height, fill, ...attrs })
export const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i))

// Reuse authored parts before fitting. New instances get fresh local paint
// references through svgLayer. Never rewrite markup or recolour app pixels.
export function artwork(box,...parts) {
  return ({id,name,palette={},mirrorX=false,mirrorY=false})=>{
    function recolor(node) {
      if (Array.isArray(node)) return node.map(recolor)
      const attrs = {...node.attrs}
      for (const key of ['fill','stroke','stop-color']) {
        const paint = attrs[key]
        if (typeof paint==='string' && paint!=='none' && !paint.startsWith('url(') && Object.hasOwn(palette,paint))
          attrs[key] = palette[paint]
      }
      return element(node.tag,attrs,...node.children.map(recolor))
    }
    const [x,y,w,h] = box
    const dx = mirrorX ? 2*x+w : 0, dy = mirrorY ? 2*y+h : 0
    const transform = 'translate('+dx+' '+dy+') scale('+(mirrorX?-1:1)+' '+(mirrorY?-1:1)+')'
    const pieces = recolor(parts)
    return svgLayer({id,name,box},mirrorX || mirrorY ? group(transform,pieces) : pieces)
  }
}

function markup(id, parts) {
  // Inline layers share the editor DOM. A paint in one part must
  // never silently resolve to the definition with the same name in another.
  const prefix = 'art-' + createHash('sha256').update(id).digest('hex').slice(0, 16) + '-'
  const defined = new Set(), used = new Set()
  function attribute([key, raw]) {
    if (!attributes.has(key)) throw Error('Unsupported SVG attribute: ' + key)
    if (typeof raw !== 'string' && !Number.isFinite(raw)) throw Error('Invalid SVG value for ' + key)
    let value = String(raw)
    const ref = /^url\(#([a-zA-Z_][\w.-]*)\)$/.exec(value)
    if (key === 'id') {
      if (!/^[a-zA-Z_][\w.-]*$/.test(value) || defined.has(value)) throw Error('Invalid or duplicate SVG id: ' + value)
      defined.add(value)
      value = prefix + value
    } else if (ref && ['fill', 'stroke'].includes(key)) {
      used.add(ref[1])
      value = 'url(#' + prefix + ref[1] + ')'
    } else if (value.includes('%') && key !== 'offset') {
      throw Error('Use absolute coordinates or gradient fractions to keep ' + key + ' stable when fitting.')
    } else if (!/^[\w\s.,%#+()-]+$/.test(value) || /url\s*\(/i.test(value)) {
      throw Error('Invalid SVG attribute ' + key + '. Use local url(#id) references.')
    }
    return ' ' + key + '="' + value + '"'
  }
  function render(item) {
    if (Array.isArray(item)) return item.map(render).join('')
    if (item?.tag === 'clipPath' || Object.hasOwn(item?.attrs ?? {}, 'clip-path')) {
      throw Error('The editor drops clip-path. Draw the visible outline as a path instead.')
    }
    if (!tags.has(item?.tag)) throw Error('Expected an illustration element, got ' + (item?.tag ?? typeof item))
    const start = '<' + item.tag + Object.entries(item.attrs ?? {}).map(attribute).join('')
    return item.children.length ? start + '>' + render(item.children) + '</' + item.tag + '>' : start + '/>'
  }
  const body = render(parts)
  for (const ref of used) if (!defined.has(ref)) throw Error('Missing SVG definition: ' + ref)
  return body
}

// Sample alpha, including strokes and transformed groups. A colour-based trim
// would discard art that touches a corner or matches its background.
async function bounds(svg, width, height, id) {
  const { data: alpha, info } = await sharp(Buffer.from(svg)).ensureAlpha()
    .extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
  if (info.width !== width || info.height !== height || info.channels !== 1) throw Error(id + ': SVG measurement size mismatch')
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y++) {
    const offset = y * width
    let x = 0
    while (x < width && !alpha[offset + x]) x++
    if (x === width) continue
    left = Math.min(left, x)
    top = Math.min(top, y)
    bottom = y
    x = width - 1
    while (!alpha[offset + x]) x--
    right = Math.max(right, x)
  }
  if (right < 0) throw Error(id + ': no visible ink inside box. Check coordinates, fills and paths.')
  // Leave two pixels for differences in edge antialiasing at export.
  const x = Math.max(0, left - 2), y = Math.max(0, top - 2)
  return [x, y, Math.min(width, right + 3) - x, Math.min(height, bottom + 3) - y]
}

export async function svgLayer({ id, name = id, box }, ...parts) {
  if (typeof id !== 'string' || !id.trim() || id.length > 160 || typeof name !== 'string' || name.length > 120) {
    throw Error('Supply a layer id (1–160 characters) and a name (up to 120 characters).')
  }
  if (!Array.isArray(box) || box.length !== 4 || ![...box].every(Number.isSafeInteger) || box[2] <= 0 || box[3] <= 0) {
    throw Error('Expected a pixel box [x, y, width, height] with integer coordinates and positive dimensions.')
  }
  const body = markup(id, parts)
  function wrap(view) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + view[2] + '" height="' + view[3] +
      '" viewBox="' + view.join(' ') + '">' + body + '</svg>'
    if (svg.length > 20000) throw Error(id + ': SVG exceeds 20000 characters. Split the drawing into movable parts.')
    return svg
  }
  const [dx, dy, w, h] = await bounds(wrap(box), box[2], box[3], id)
  const x = box[0] + dx, y = box[1] + dy, view = [x, y, w, h]
  return {
    id, name, type: 'VECTOR', frame: { x, y, width: w, height: h },
    rotation: 0, visible: true, locked: false, opacity: 1,
    viewBox: view.join(' '), svg: wrap(view), fills: [], effects: [],
  }
}
