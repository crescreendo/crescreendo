// Compare declared layer bounds, independent of the font, copy and UI pixels.
// A group is one object here. Do not compare its child coordinates with roots.
const visible = item => item.visible !== false && item.opacity !== 0
const paint = { text: '#ff9187', screen: '#dfebfc', other: '#79a5ff' }

// Design coordinates are right, down, towards the viewer. Model Euler XYZ turns Z first.
export function rotateXYZ([x,y,z]) {
  const rad = Math.PI / 180
  const rx = x * rad, ry = y * rad, rz = z * rad
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry)
  const cz = Math.cos(rz), sz = Math.sin(rz)
  return ([u,v,w]) => {
    const a = u*cz - v*sz, b = v*cz + u*sz
    const depth = w*cy - a*sy
    return [a*cy + w*sy, b*cx - depth*sx, b*sx + depth*cx]
  }
}

// Approximate the centre plane only. The export owns the bezel, depth and shadows.
// A flat image rotates Z after its orthographic tilt.
export function projection({ x, y, w, h, angle = 0, tilt, camera, flat }) {
  const turn = rotateXYZ([tilt?.rotationX ?? 0, tilt?.rotationY ?? 0, flat ? 0 : angle])
  const cz = Math.cos(angle*Math.PI/180), sz = Math.sin(angle*Math.PI/180)
  const invDistance = camera && !flat ? 2 * Math.tan(camera.verticalFovDegrees * Math.PI / 360) / h : 0
  return ([u,v]) => {
    const [a,b,z] = turn([u,v,0])
    const scale = 1 - z * invDistance
    if (!(scale > 0)) throw Error('Plane crosses camera')
    const dx = a / scale, dy = b / scale
    const point = [x + w/2 + (flat ? dx*cz - dy*sz : dx), y + h/2 + (flat ? dx*sz + dy*cz : dy)]
    if (!point.every(Number.isFinite)) throw Error('Invalid projected point')
    return point
  }
}

export function outline(box) {
  const { w,h } = box
  return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(projection(box))
}

export function layerBox(layer) {
  const { x, y, width: w, height: h } = layer.frame
  const angle = layer.rotation ?? 0
  if (![x, y, w, h, angle].every(Number.isFinite)) throw Error('Invalid bounds for ' + layer.id)
  const flat = layer.type === 'IMAGE' || layer.device?.frameStyle === 'flat'
  const ext = layer.extensions?.crescreendo
  return { x, y, w, h, angle, tilt:layer.tilt, camera:layer.camera, flat,
    scope:ext?.projectionScope ?? 'panorama', rank:ext?.panoramaPaintIndex }
}

export function layoutFacts({ canvas, frames, assets = [] }, projectedQuad) {
  const { width, height } = canvas
  if (![width, height].every(n => Number.isFinite(n) && n > 0) || !frames.length) {
    throw Error('Expected a canvas with dimensions and at least one frame')
  }
  const screens = new Set(assets.filter(a => a.kind === 'screenshot').map(a => a.id))
  const role = l => {
    if (l.type === 'TEXT') return 'text'
    if (l.type === 'MOCKUP' || (l.type === 'IMAGE' && (l.assetKind === 'screenshot'
      || screens.has(l.assetRef) || screens.has(l.assetRef?.replace(/^asset:/, ''))))) return 'screen'
    return 'other'
  }
  const panels = [...frames].sort((a, b) => a.index - b.index).map((frame, i) => {
    if (frame.index !== i) throw Error('Check the slide order')
    const boxes = frame.children.filter(visible).map(l => {
      const quad = typeof projectedQuad==='function' && projectedQuad(l,i)
      return {role:role(l), ...layerBox(l), ...(quad ? {quad} : {})}
    })
    const first = kind => {
      const starts = boxes.filter(b => b.role === kind).flatMap(b => (b.quad ?? outline(b)).map(p => p[1]))
      return starts.length ? Math.min(...starts) : null
    }
    const text = first('text'), screen = first('screen')
    const order = text === null || screen === null ? 'unpaired' :
      text === screen ? 'equal' : text < screen ? 'text first' : 'screen first'
    const fills = (frame.fills ?? []).filter(visible)
    const color = fills.length === 1 && fills[0].type === 'SOLID' ? fills[0].color : null
    return { boxes, text, screen, order, color }
  })
  return { width, height, gutter:canvas.gutter ?? 0, panels }
}

export function summary({ panels, height }) {
  const start = key => panels.map(p => p[key] === null ? '-' : Math.round(1000 * p[key] / height) / 10)
  return {
    order: panels.map(p => p.order), textTopPercent: start('text'), screenTopPercent: start('screen'),
    solidFills: panels.map(p => p.color),
    screensXYZFov: panels.map(p => p.boxes.filter(b => b.role === 'screen').map(b =>
      [b.tilt?.rotationX ?? 0,b.tilt?.rotationY ?? 0,b.angle,b.camera?.verticalFovDegrees ?? null])),
  }
}

// Draw only fixed colours and numeric coordinates. Never embed a document's SVG or links.
export function layoutSvg({ width, height, panels, gutter = 0 }, panelWidth, gap) {
  const panelHeight = Math.round(panelWidth * height / width)
  const span = panels.length * (panelWidth + gap) - gap
  const shapes = panels.flatMap(({boxes}, home) => boxes.map(box => ({
    home, box, points: box.quad ?? outline(box),
  })))
  if (shapes.every(s => Number.isFinite(s.box.rank))) shapes.sort((a,b) => a.box.rank - b.box.rank)
  const tiles = panels.map(({ color }, i) => {
    const rects = shapes.map(({home,box,points}) => {
      if (home !== i && box.scope !== 'panorama') return ''
      const dx = (home - i) * (width + gutter)
      if (points.every(([x]) => x+dx <= 0) || points.every(([x]) => x+dx >= width)) return ''
      const polygon = points.map(([x,y]) => [x+dx,y].join(',')).join(' ')
      return `<polygon points="${polygon}" fill="${paint[box.role]}" opacity="${box.role === 'other' ? 0.52 : 0.94}"/>`
    }).join('')
    const swatch = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#18181a'
    const left = i * (panelWidth + gap)
    return `<svg x="${left}" width="${panelWidth}" height="${panelHeight}" viewBox="0 0 ${width} ${height}" overflow="hidden"><rect width="${width}" height="${height}" fill="#303238"/>${rects}</svg>` +
      `<rect x="${left}" y="${panelHeight + 4}" width="${panelWidth}" height="10" fill="${swatch}"/>`
  })
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${span}" height="${panelHeight + 14}">${tiles.join('')}</svg>`)
}
