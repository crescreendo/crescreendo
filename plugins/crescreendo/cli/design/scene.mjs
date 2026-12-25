// Author in spread coordinates. Dependencies are local to the design script,
// independent of paint order. Only ordinary editable layers reach the document.
import { layerBox, outline, projection, rotateXYZ } from './layout.mjs'
import { pin } from './spread.mjs'

export function framePoint(layer, [u,v] = [.5,.5]) {
  const box = layerBox(layer)
  return projection(box)([(u-.5)*box.w,(v-.5)*box.h])
}

// Keep the same material, screen and measured proportions as the original.
// A point on the body can stay fixed as the rest of the composition changes.
export function poseDevice(layer, { at, anchor, width, angles, fov } = {}) {
  const box = layerBox(layer)
  const w = width ?? box.w
  if (layer.type !== 'MOCKUP' || ![w,box.w,box.h].every(positive))
    throw Error('Supply a measured mockup and positive width')
  const ratio = w / box.w
  const next = { ...layer, frame:{...layer.frame, width:w, height:box.h*ratio} }
  if (angles !== undefined) {
    if (!Array.isArray(angles) || angles.length !== 3 || !angles.every(Number.isFinite))
      throw Error('Expected [X,Y,Z] in degrees')
    next.tilt = { rotationX:angles[0], rotationY:angles[1] }
    next.rotation = angles[2]
  }
  if (fov === null) delete next.camera
  else if (fov !== undefined) {
    if (box.flat || !Number.isFinite(fov) || fov < 1 || fov > 60)
      throw Error('Use a physical mockup for a vertical FOV of 1–60 degrees')
    next.camera = { verticalFovDegrees:fov }
  }
  if (box.flat && !layer.device.flatStyle && ratio !== 1) {
    const style = layer.frameStyle
    next.frameStyle = { ...style, bezelWidth:(style?.bezelWidth ?? 3)*ratio }
    if (style?.borderRadius != null) next.frameStyle.borderRadius = style.borderRadius*ratio
  }
  return pin(next, at ?? framePoint(layer,anchor), anchor)
}

// Portrait screen material of each phone as fractions of its visible model. Depth
// is forward from the centre in model heights. Other apertures can be supplied.
const phones = {
  'iphone-17': { left:.0378021229765535, top:.016109688904819564, width:.9246280011603045, height:.9677806860008971,
    depth:.005275166011415422/.14960000268183649, aspect:.0720205008983612/.14960000268183649 },
  'android-phone': { left:0.04060813163147703, top:0.019210688240358265, width:0.9145829297105298, height:0.9614792711653458,
    depth:0.0050299998838454485/0.1509578600525856, aspect:0.0714142844080925/0.1509578600525856 },
}
const phoneOf = type => phones[/^iphone(?:-|$)/.test(type) ? 'iphone-17' : type]

// The measured model and its bare display have different proportions.
export function phoneHeight(width, device) {
  const phone = phones[device.type]
  if (!phone) throw Error('Supply a measured layer for '+device.type)
  const ratio = device.flatStyle === 'screen' ? phone.aspect*phone.width/phone.height : phone.aspect
  return device.orientation === 'landscape' ? width*ratio : width/ratio
}
const full = {left:0,top:0,width:1,height:1,depth:0}
function display(layer,w,h) {
  const {type,frameStyle,flatStyle,orientation} = layer.device
  if (frameStyle==='flat' && flatStyle==='screen') return full
  if (frameStyle==='flat' && !flatStyle) {
    const rim = layer.frameStyle?.bezelWidth ?? 3
    return {left:rim/w,top:rim/h,width:1-2*rim/w,height:1-2*rim/h}
  }
  const phone = phoneOf(type)
  if (!phone) return null
  if (orientation!=='landscape') return phone
  return {left:phone.top,top:1-phone.left-phone.width,width:phone.height,height:phone.width,
    aspect:1/phone.aspect,depth:phone.depth/phone.aspect}
}
const positive = n => Number.isFinite(n) && n > 0

// Map capture pixels through the texture fit, aperture, then the posed device.
// A caller can supply a measured aperture, including for a custom flat frame.
export function screenMap(layer, [W,H], aperture) {
  const box = layerBox(layer)
  const { x,y,w,h,angle,tilt,camera,flat } = box
  if (layer.type !== 'MOCKUP' || ![w,h,W,H].every(positive)) throw Error('Expected a mockup and capture dimensions')
  const a = aperture ?? display(layer,w,h)
  if (!a || ![a.width,a.height,a.aspect ?? w/h].every(positive) || ![a.left,a.top,a.depth ?? 0].every(Number.isFinite))
    throw Error('Supply measured screen aperture for '+layer.id)
  const aspect = w*a.width/(h*a.height)
  const legacy = flat && !layer.device.flatStyle
  const tw = legacy ? Math.max(1,Math.round(w*a.width)) : Math.max(1,Math.round(2048*Math.min(1,aspect)))
  const th = legacy ? Math.max(1,Math.round(h*a.height)) : Math.max(1,Math.round(2048*Math.min(1,1/aspect)))
  const f = layer.screenFraming ?? {}
  const fit = f.fit === 'contain' ? Math.min : Math.max
  const scale = fit(tw/W,th/H)
  const dw = Math.ceil(fit(tw,W*scale)*(f.scaleX ?? f.zoom ?? 1))
  const dh = Math.ceil(fit(th,H*scale)*(f.scaleY ?? f.zoom ?? 1))
  const start = (size,draw,focus=50,offset=0) => Math.round(((size-draw)*focus+size*offset)/100)
  const dx = start(tw,dw,f.focusX,f.offsetX), dy = start(th,dh,f.focusY,f.offsetY)
  const plane = flat && projection(box)
  const turn = rotateXYZ([tilt?.rotationX ?? 0, tilt?.rotationY ?? 0, angle])
  const ratio = a.aspect ?? w/h
  const inv = camera && !flat ? 2*Math.tan(camera.verticalFovDegrees*Math.PI/360) : 0
  function project(u,v) {
    const dx = a.left + a.width*u - .5, dy = a.top + a.height*v - .5
    if (plane) return plane([dx*w,dy*h])
    const [px,py,z] = turn([dx*ratio,dy,a.depth ?? 0])
    const divisor = 1-z*inv
    if (!(divisor>0)) throw Error('Screen crosses camera')
    return [x+w/2+w*px/(ratio*divisor), y+h/2+h*py/divisor]
  }
  return {
    aperture:a, project,
    // Extent of the visible texture window, in original pixels, before corner masks.
    window:[-dx*W/dw,-dy*H/dh,tw*W/dw,th*H/dh],
    point: ([u,v]) => project((dx+dw*u/W)/tw,(dy+dh*v/H)/th),
    pixelScale:[w*a.width*dw/(tw*W),h*a.height*dh/(th*H)],
  }
}

const corners = [[0,0],[1,0],[1,1],[0,1]]

// The frame may have been resized since creation. Derive the visible centre
// crop and its four projected corners from the current source, never the cache.
export function zoomCrop(layer, size) {
  const {width:w,height:h} = layer.frame
  const [W,H] = size
  const r = layer.presentation.sourceRect
  const cx = (r.x+r.width/2)*W/100, cy = (r.y+r.height/2)*H/100
  const scale = Math.min(r.width*W/(100*w),r.height*H/(100*h))
  return [cx-scale*w/2,cy-scale*h/2,scale*w,scale*h]
}

export function zoomSurface(source, layer, size, aperture) {
  const {width:w,height:h,x,y} = layer.frame
  const rect = zoomCrop(layer,size)
  const cx = rect[0]+rect[2]/2, cy = rect[1]+rect[3]/2, scale = rect[2]/w
  const {point,pixelScale} = screenMap(source,size,aperture)
  const center = point([cx,cy])
  const pointAt = ([u,v]) => {
    const p = point([cx+(u-.5)*scale*w,cy+(v-.5)*scale*h])
    return [x+w/2+(p[0]-center[0])/(pixelScale[0]*scale),y+h/2+(p[1]-center[1])/(pixelScale[1]*scale)]
  }
  return {rect,point:pointAt,quad:corners.map(pointAt)}
}

function checkCrop([W,H],[x,y,w,h]) {
  if (![W,H,w,h].every(positive) || ![x,y].every(Number.isFinite) || x<0 || y<0 || x+w>W || y+h>H)
    throw Error('Choose a positive rectangle inside the capture')
}

function image(id,assetRef,width,height,center) {
  if (!positive(width) || !positive(height) || !assetRef || !id) throw Error('Supply a named, bound image with positive dimensions')
  return pin({id,name:id,type:'IMAGE',assetRef,assetKind:'screenshot',
    frame:{x:0,y:0,width,height},rotation:0,visible:true,locked:false,opacity:1,filters:{},effects:[]},center)
}

// A loose piece of UI needs no device, and keeps its own binding.
export function captureCrop(id,ref,[W,H],[x,y,w,h],width,center) {
  checkCrop([W,H],[x,y,w,h])
  return { ...image(id,ref,width,width*h/w,center), scaleMode:'FILL', crop:{
    x:w===W ? 50 : x*100/(W-w), y:h===H ? 50 : y*100/(H-h),
    scale:Math.min(W/w,H/h),
  } }
}

export function screenDetail(source,size,rect,aperture) {
  checkCrop(size,rect)
  const [W,H]=size, [x,y,w,h]=rect
  const map = screenMap(source,size,aperture)
  const {assetRef,appImageIndex} = source.screenBinding ?? {}
  const ref = assetRef ?? (Number.isInteger(appImageIndex) ? 'appImageIndex:'+appImageIndex : null)
  if (!ref) throw Error('Bind the capture on '+source.id)
  const point = ([u,v]=[.5,.5]) => map.point([x+u*w,y+v*h])
  function center([dx,dy]) {
    const [cx,cy] = point()
    return [cx+dx,cy+dy]
  }
  return {
    point,
    zoom(id,width,offset=[0,0]) {
      if (!source.id) throw Error('Name the source mockup before linking')
      return { ...image(id,ref,width,width*h/w,center(offset)), scaleMode:'STRETCH', rotation:source.rotation ?? 0,
        presentation:{kind:'linkedMagnifier',sourceLayerId:source.id,
          sourceRect:{x:x*100/W,y:y*100/H,width:w*100/W,height:h*100/H}} }
    },
    crop(id,width,offset=[0,0]) {
      return captureCrop(id,ref,size,rect,width,center(offset))
    },
  }
}

// Entries either carry a layer or build one from the finished roots named in
// "from". This allows an underlay to depend on an object painted above it.
export async function composeScene(scene, entries) {
  const index = new Map(), ready = new Map(), resolving = new Set()
  for (const entry of entries) {
    const id = entry.layer?.id ?? entry.id
    if (!id || index.has(id) || Boolean(entry.layer) === Boolean(entry.make))
      throw Error('Give each root one unique id and either a layer or a builder: '+id)
    index.set(id,entry)
  }
  async function get(id) {
    if (ready.has(id)) return ready.get(id)
    if (resolving.has(id)) throw Error('Circular placement: '+[...resolving,id].join(' -> '))
    const entry = index.get(id)
    if (!entry) throw Error('Unknown root: '+id)
    resolving.add(id)
    const args = []
    for (const input of entry.from ?? []) args.push(await get(input))
    const layer = entry.layer ?? await entry.make(...args)
    if (!layer?.frame || (layer.id != null && layer.id !== id)) throw Error('Expected layer '+id)
    resolving.delete(id)
    ready.set(id,layer.id ? layer : {...layer,id})
    return ready.get(id)
  }
  const placements = []
  for (const [id,{home,scope}] of index) {
    const layer = await get(id)
    placements.push({home:typeof home==='function' ? home(layer) : home,scope,layer})
  }
  return { placements, rows:scene.arrange(placements), layers:ready }
}

// Which projected bounds contain a mark? Never infer ink coverage from a box.
// Measurements are per source layer, not the inherited zoom's display size.
export function probe(scene, layout, [x,y], screens={}) {
  if (![x,y].every(Number.isFinite)) throw Error('Invalid mark')
  const panel = scene.windows.findIndex(w=>x>=w.left && x<w.right)
  if (panel<0 || y<0 || y>=scene.height) return {panel:null,stack:[]}
  const win = scene.windows[panel], stack=[]
  for (const {home,scope,layer} of layout.placements) {
    const box = layerBox(layer)
    if (layer.visible===false || layer.opacity===0 || (home!==panel && (scope ?? box.scope)==='home')) continue
    let quad = outline(box)
    if (layer.presentation?.kind==='linkedMagnifier') {
      const id = layer.presentation.sourceLayerId
      if (!Object.hasOwn(screens,id)) throw Error('Supply capture dimensions for '+id)
      const {size,aperture} = screens[id]
      quad = zoomSurface(layout.layers.get(id),layer,size,aperture).quad
    }
    const cross = quad.map(([u,v],i)=>{
      const [a,b] = quad[(i+1)%4]
      return (a-u)*(y-v)-(b-v)*(x-u)
    })
    if (cross.some(v=>v!==0) && (cross.every(v=>v>=0) || cross.every(v=>v<=0))) stack.push(layer.id)
  }
  return {panel,edges:{left:x-win.left,right:win.right-x,top:y,bottom:scene.height-y},stack}
}
