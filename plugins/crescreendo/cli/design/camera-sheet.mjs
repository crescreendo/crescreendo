// Fast mockup studies, drawn from the fitted editable poses. Use real captures
// explicitly supplied by layer ID. No project paths, remote assets or fonts.
import sharp from 'sharp'
import { layerBox, outline, rotateXYZ } from './layout.mjs'
import { proofStrip } from './strip.mjs'

function draw(pixels, {width,height}, scene, {layer,home,scope}, texture) {
  if (layer.visible === false || layer.opacity === 0) return
  const box = layerBox(layer)
  const {x,y,w,h,tilt,angle,camera} = box
  const scale = width / scene.width
  const window = scene.windows[home]
  if (!window) throw Error('Unknown home panel')
  const local = (scope ?? box.scope) === 'home'
  const quad = outline(box)
  const xs = quad.map(p => p[0]*scale), ys = quad.map(p => p[1]*scale)
  const start = Math.max(0,Math.floor(Math.min(...xs)),local ? Math.round(window.left*scale) : 0)
  const end = Math.min(width,Math.ceil(Math.max(...xs)),local ? Math.round(window.right*scale) : width)
  const first = Math.max(0,Math.floor(Math.min(...ys))), last = Math.min(height,Math.ceil(Math.max(...ys)))
  const turn = rotateXYZ([tilt.rotationX,tilt.rotationY,angle])
  const [a,b,c] = turn([1,0,0]), [d,e,f] = turn([0,1,0])
  const inv = camera ? 2*Math.tan(camera.verticalFovDegrees*Math.PI/360)/h : 0
  const size = Math.min(w,h), rim = .025*size, radius = .13*size
  const front = a*e-b*d > 0
  for (let j=first; j<last; j++) for (let i=start; i<end; i++) {
    // Invert the two screen-plane equations at this pixel. Parallel rays
    // (including an exactly edge-on device) have no unique intersection.
    const dx = (i+.5)/scale-x-w/2, dy = (j+.5)/scale-y-h/2
    const det = (a+dx*c*inv)*(e+dy*f*inv) - (b+dy*c*inv)*(d+dx*f*inv)
    if (Math.abs(det) < 1e-12) continue
    const u = (dx*e-dy*d)/det, v = (dy*a-dx*b)/det
    const edge = radius - Math.hypot(Math.max(0,Math.abs(u)-w/2+radius),Math.max(0,Math.abs(v)-h/2+radius))
    if (edge < 0) continue
    const dst = (j*width+i)*3
    if (!front || edge < rim) {
      pixels.fill(!front ? 100 : edge < rim/3 ? 170 : 17,dst,dst+3)
      continue
    }
    const {data,info} = texture
    const zoom = Math.max((w-2*rim)/info.width,(h-2*rim)/info.height)
    const tx = Math.floor(u/zoom+info.width/2), ty = Math.floor(v/zoom+info.height/2)
    const src = 3*(ty*info.width+tx)
    pixels[dst] = data[src]
    pixels[dst+1] = data[src+1]
    pixels[dst+2] = data[src+2]
  }
}

// The same count, crop and listing gaps for every camera. Keep the complete
// spread as well as the separated frames. Callers select the view themselves.
export async function cameraSheet(scene, views, screens, { panelWidth=180, gap=8, background='#303238' }={}) {
  if (!views.length || !Number.isSafeInteger(panelWidth) || panelWidth <= 0 ||
      !Number.isSafeInteger(gap) || gap < 0) throw Error('Expected views and valid thumbnail sizes')
  const width = Math.round(2*panelWidth*scene.width/scene.windows[0].right)
  const height = Math.round(width*scene.height/scene.width)
  const base = await sharp({create:{width,height,channels:3,background}}).raw().toBuffer()
  const textures = new Map(), rows = []
  for (const view of views) {
    const pixels = Buffer.from(base)
    for (const item of view.placements) {
      const id = item.layer.id
      if (!textures.has(id)) {
        if (!Object.hasOwn(screens,id)) throw Error('Supply the capture for ' + id)
        const {data,info} = await sharp(screens[id]).resize({width:3*panelWidth,withoutEnlargement:true})
          .toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true})
        textures.set(id,{data:Buffer.from(data),info})
      }
      draw(pixels,{width,height},scene,item,textures.get(id))
    }
    const png = await sharp(pixels,{raw:{width,height,channels:3}}).png().toBuffer()
    rows.push(await proofStrip(scene,png,{panelWidth,gap}))
  }
  const meta = await sharp(rows[0].listing).metadata()
  const create = {width:meta.width,height:rows.length*(meta.height+gap)-gap,channels:3,background:'#18181a'}
  const image = await sharp({create}).composite(rows.map((row,i) =>
    ({ input:row.listing, top:i*(meta.height+gap), left:0 }))).png().toBuffer()
  return { image:Buffer.from(image), rows }
}
