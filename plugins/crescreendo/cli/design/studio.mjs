// One material set, many local studies. No path lookups or network access.
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import sharp from 'sharp'
import { spread, pin } from './spread.mjs'
import { captureCrop, composeScene, framePoint, phoneHeight, poseDevice, probe, screenDetail, screenMap, zoomSurface } from './scene.mjs'
import { layoutFacts, summary } from './layout.mjs'
import { scenePreview, sceneSheet } from './scene-preview.mjs'
import { discover } from './discover.mjs'
import { compareStudies } from './study-changes.mjs'
import { sketcher } from './sketch.mjs'
import { explore } from './explore.mjs'

export { shoot } from './camera.mjs'
export { poseDevice, framePoint } from './scene.mjs'
export { artwork, svgLayer } from './illustration.mjs'

const paints = color => [{type:'SOLID',color,opacity:1}]
const positive = n => Number.isFinite(n) && n>0
const defaults = id => ({id,name:id,visible:true,locked:false,opacity:1,rotation:0,effects:[]})

// Place a piece of art by its own bounds, including the tight box of svgLayer.
export function place(layer,{at,anchor,width=layer.frame.width,rotation=layer.rotation ?? 0}) {
  const f = layer.frame
  if (![width,f.width,f.height].every(positive)) throw Error('Invalid dimensions for '+layer.id)
  if (layer.type==='MOCKUP') return poseDevice({...layer,rotation},{at,anchor,width})
  if (layer.presentation?.kind==='linkedMagnifier') throw Error('Position a linked zoom from its source')
  return pin({...layer,rotation,frame:{...f,width,height:f.height*width/f.width}},at,anchor)
}

export function text(id,characters,{width,height,at,anchor,rotation,color,style}) {
  if (!style?.fontFamily || !positive(style.fontSize) || !positive(height) || !color)
    throw Error('Supply text height, colour, font family and size for '+id)
  return place({...defaults(id),type:'TEXT',characters,frame:{x:0,y:0,width,height},
    style:{fontWeight:400,lineHeight:1.2,letterSpacing:0,textAlign:'left',verticalAlign:'top',...style},
    fills:paints(color),textAutoResize:'NONE'}, {at,anchor,rotation})
}

async function register([id,input]) {
  const {bytes,kind='screenshot',origin='user'} = input instanceof Uint8Array ? {bytes:input} : input
  if (!id || !(bytes instanceof Uint8Array)) throw Error('Supply image bytes for '+id)
  const body = Buffer.from(bytes)
  const {width,height,format} = await sharp(body).metadata()
  if (!['jpeg','png','webp'].includes(format) || !width || !height) throw Error('Expected PNG, JPEG or WebP for '+id)
  const sha256 = createHash('sha256').update(body).digest('hex')
  return ['asset:'+id,{bytes:body,size:[width,height],asset:{id,kind,origin,sha256}}]
}

// A device placed before its screen exists. The user adds the capture in the editor.
const awaitsScreen = layer => layer.type==='MOCKUP' && layer.screenBinding && !Object.keys(layer.screenBinding).length

function collectDocument(canvas,view,colors,materials,material,faces) {
  const used = new Set(), selected = new Set(), ids = new Set()
  function font(style) {
    const weight = Number(style.fontWeight) || (style.fontWeight==='bold' ? 700 : 400)
    const matches = faces.filter(f=>f.family===style.fontFamily && f.style===(style.fontStyle ?? 'normal') &&
      (Array.isArray(f.weight) ? weight>=f.weight[0] && weight<=f.weight[1] : weight===f.weight))
    if (matches.length!==1) throw Error('Supply one matching face for '+style.fontFamily+' '+weight)
    selected.add(matches[0])
  }
  function collect(layer) {
    if (!layer.id || ids.has(layer.id)) throw Error('Duplicate or missing id '+layer.id)
    ids.add(layer.id)
    if (layer.type==='TEXT') {
      font(layer.style)
      for (const run of layer.styleRuns ?? []) font({...layer.style,...run.style})
    }
    if (layer.assetRef) used.add(material(layer.assetRef))
    if (layer.type==='MOCKUP' && !awaitsScreen(layer)) used.add(material(layer.screenBinding?.assetRef))
    for (const paint of [...(layer.fills ?? []),...(layer.strokes ?? []),...(layer.frameStyle?.bezelFills ?? [])])
      if (paint.type==='IMAGE') used.add(material(paint.assetRef))
    layer.children?.forEach(collect)
  }
  const frames = view.rows.map((children,index)=>({type:'FRAME',id:'slide-'+(index+1),index,
    fills:paints(colors[index]),children}))
  frames.forEach(collect)
  const assets = [...materials.values()].filter(m=>used.has(m)).map(m=>m.asset)
  const screenshots = assets.filter(a=>a.kind==='screenshot').map(a=>a.id)
  function bind(layer) {
    if (layer.type==='MOCKUP' && !awaitsScreen(layer)) {
      const index = screenshots.indexOf(material(layer.screenBinding.assetRef).asset.id)
      if (index<0) throw Error('Expected a screenshot for '+layer.id)
      layer.screenBinding.appImageIndex = index
    }
    layer.children?.forEach(bind)
  }
  frames.forEach(bind)
  const document = structuredClone({schemaVersion:2,canvas,frames,assets})
  return {document,screenshots,used,selected}
}

export async function createStudio({canvas,count,images={},fonts=[]}) {
  canvas = {...canvas}
  const scene = spread(canvas,count)
  const materials = new Map(await Promise.all(Object.entries(images).map(register)))
  const faces = fonts.map(({id,family,style='normal',weight,bytes})=>{
    if (!id || !family || !weight || !(bytes instanceof Uint8Array)) throw Error('Supply a named font face and bytes')
    return {id,family,style,weight,bytes:Buffer.from(bytes)}
  })
  if (new Set(faces.map(f=>f.id)).size!==faces.length) throw Error('Give each face a unique id')
  function material(ref) {
    const found = materials.get(ref)
    if (!found) throw Error('Unknown image '+ref)
    return found
  }
  const sizeOf = layer => material(layer.screenBinding?.assetRef ?? layer.assetRef).size

  function screen(id,key,{device:type='iphone-17',surface='model',at,anchor,width,angles=[0,0,0],fov,crop,cutout='none',
    orientation,look={},frameStyle={},screenFraming,effects=[]}) {
    const waits = key===null, ref = 'asset:'+key, {size,asset} = waits ? {asset:{kind:'screenshot'}} : material(ref)
    if (waits && (surface==='image' || surface==='flat')) throw Error('Use a phone surface while '+id+' has no capture')
    if (!positive(width)) throw Error('Give '+id+' a positive width')
    if (surface==='image') {
      if (fov != null) throw Error('Use a physical mockup for perspective on '+id)
      if (!Array.isArray(angles) || angles.length!==3 || !angles.every(Number.isFinite) ||
        Math.abs(angles[0])>60 || Math.abs(angles[1])>60) throw Error('Expected image [X,Y,Z] with X/Y between -60 and 60')
      const piece = captureCrop(id,ref,size,crop ?? [0,0,...size],width,[0,0])
      if (angles[0] || angles[1]) piece.tilt = {rotationX:angles[0],rotationY:angles[1]}
      return place({...piece,effects,assetKind:asset.kind},{at,anchor,rotation:angles[2]})
    }
    if (crop || asset.kind!=='screenshot') throw Error('Use surface image for a loose crop or artwork')
    if (!['model','flat','hardware','screen'].includes(surface)) throw Error('Unknown surface '+surface)
    // The body's own look: colorway, appearance and bezelColor, as the document names them.
    const unknown = Object.keys(look).filter(name => !['colorway','appearance','bezelColor'].includes(name))
    if (unknown.length) throw Error('Unknown look '+unknown)
    if (surface==='flat' && Object.keys(look).length) throw Error('A custom rim takes its colours from frameStyle')
    const device = {type,frameStyle:surface==='model'?'mockup':'flat',cutout,...look}
    if (surface==='hardware' || surface==='screen') device.flatStyle = surface
    if (orientation) {
      if (surface==='flat') throw Error('A custom rim follows the capture orientation')
      device.orientation = orientation
    }
    const rim = frameStyle.bezelWidth ?? 3
    const height = surface==='flat' ? (width-2*rim)*size[1]/size[0]+2*rim : phoneHeight(width,device)
    if (surface==='flat' && width<=2*rim) throw Error('Bezel leaves no visible display on '+id)
    return poseDevice({...defaults(id),type:'MOCKUP',frame:{x:0,y:0,width,height},device,
      screenBinding:waits ? {} : {assetRef:ref},...(screenFraming ? {screenFraming} : {}),frameStyle,
      shadow:{enabled:false},effects},{at,anchor,angles,fov})
  }

  const pixel = (source,xy) => screenMap(source,sizeOf(source)).point(xy)
  const zoom = (id,source,rect,{width,offset,effects=[]}) =>
    ({...screenDetail(source,sizeOf(source),rect).zoom(id,width,offset),effects})
  function mark(layer,uv,source) {
    if (layer.presentation?.kind!=='linkedMagnifier') return framePoint(layer,uv)
    if (source?.id!==layer.presentation.sourceLayerId) throw Error('Pass the source of '+layer.id)
    return zoomSurface(source,layer,sizeOf(source)).point(uv)
  }

  const plans = new WeakMap()
  const studies = new WeakMap()
  function original(view) {
    const recipe = studies.get(view)
    if (!recipe) throw Error('Use a study from this studio')
    return recipe
  }
  const copy = entry => entry.layer ? structuredClone(entry) : {...entry,from:[...(entry.from ?? [])]}
  async function study({name,entries,background}) {
    const colors = Array.isArray(background) ? [...background] : scene.windows.map(()=>background)
    if (colors.length!==count || colors.some(c=>typeof c!=='string')) throw Error('Supply a background colour for each panel')
    const recipe = entries.map(copy)
    const view = structuredClone(await composeScene(scene,recipe.map(copy)))
    const state = collectDocument(canvas,view,colors,materials,material,faces)
    const screens = Object.fromEntries(view.placements.filter(p=>p.layer.type==='MOCKUP' && !awaitsScreen(p.layer))
      .map(({layer})=>[layer.id,{size:sizeOf(layer)}]))
    const layout = layoutFacts(state.document,(layer,home)=>{
      if (layer.presentation?.kind!=='linkedMagnifier') return
      const source = view.layers.get(layer.presentation.sourceLayerId)
      if (!source || source.screenBinding?.assetRef!==layer.assetRef) throw Error('Check the source for '+layer.id)
      const quad = zoomSurface(source,view.layers.get(layer.id),sizeOf(source)).quad
      return quad.map(([x,y])=>[x-scene.windows[home].left,y])
    })
    const result = {...view,name,background:colors,layout,facts:summary(layout)}
    studies.set(result,{...state,entries:recipe,screens,preview:structuredClone(result)})
    return result
  }

  // Rebuild dependants even when only one input changes. Reordering a copy
  // changes the paint order without changing the order of construction.
  function vary(base,{name,background=original(base).preview.background,replace={},arrange=entries=>entries}) {
    const edits = new Map(Object.entries(replace))
    const {entries:recipe,preview} = original(base)
    const entries = recipe.flatMap(entry=>{
      const id = entry.layer?.id ?? entry.id
      if (!edits.has(id)) return copy(entry)
      const next = edits.get(id)
      edits.delete(id)
      if (next===null) return []
      if (!next?.type) return next
      if (next.id!==id) throw Error('Expected replacement for '+id)
      // A builder's output can carry its own cut even when the entry has none.
      const scope=entry.scope ?? preview.layers.get(id).extensions?.crescreendo?.projectionScope ?? 'panorama'
      return {home:typeof entry.home==='function'?entry.home(next):entry.home,scope,layer:next}
    })
    if (edits.size) throw Error('Unknown replacement '+[...edits.keys()].join(', '))
    return study({name,background,entries:arrange(entries)})
  }

  function select(view) {
    const {document,screenshots,selected} = original(view)
    return structuredClone({document,screenshots,images:document.assets.map(a=>a.id),fonts:[...selected].map(f=>f.id)})
  }
  // A checkpoint contains data only. Keep the input files alongside it.
  // Unlike layer snapshots, a sketch plan keeps pixel links and camera rigs live.
  const jsonCopy = value => JSON.parse(JSON.stringify(value))
  function selection(view) {
    const fonts = [...original(view).selected].map(({id,bytes}) =>
      ({id,sha256:createHash('sha256').update(bytes).digest('hex')}))
    return jsonCopy({...select(view),fonts})
  }
  function checkpoint(view,{keep=''}={}) {
    const {preview,entries} = original(view)
    if (typeof keep!=='string') throw Error('Supply the user’s words as text')
    const recipe = plans.has(view) ? {kind:'sketch',...plans.get(view)}
      : entries.some(e=>e.make || typeof e.home==='function') ? {kind:'builder'}
      : {kind:'study',entries:preview.placements,background:preview.background}
    return jsonCopy({version:1,name:preview.name,keep,recipe,selected:selection(view)})
  }
  async function resume(saved,rebuild) {
    if (saved?.version!==1 || !saved.recipe || typeof saved.keep!=='string')
      throw Error('Expected a Studio checkpoint')
    const {recipe,name} = saved
    let view
    if (recipe.kind==='sketch') view = await studio.sketch({...recipe,name})
    else if (recipe.kind==='study') view = await study({...recipe,name})
    else if (recipe.kind==='builder' && typeof rebuild==='function') view = await rebuild(studio)
    else throw Error('For a custom builder pass the original build function to resume')
    if (!isDeepStrictEqual(selection(view),saved.selected))
      throw Error('The selected design or its resources changed. Reopen the original inputs.')
    return view
  }
  function reviewOptions(views,options) {
    const images = new Map(), fonts = new Set()
    for (const view of views) {
      const {used,selected} = original(view)
      for (const m of used) images.set('asset:'+m.asset.id,m.bytes)
      for (const f of selected) fonts.add(f)
    }
    return {analysis:true,...options,images:Object.fromEntries(images),fonts:[...fonts],stack:true}
  }
  function inspect(view,xy) {
    const {preview,screens} = original(view)
    return probe(scene,preview,xy,screens)
  }
  const previews = views => views.map(view=>original(view).preview)
  const studio = {scene,screen,zoom,pixel,mark,study,vary,select,checkpoint,resume,inspect,
    compare:(a,b)=>compareStudies(original(a).preview,original(b).preview),
    discover:options=>discover(materials,options),
    explore:options=>explore(studio,place,key=>material('asset:'+key).size,options),
    review:(views,options)=>scenePreview(scene,previews(views),reviewOptions(views,options)),
    sheets:(browser,views,options)=>sceneSheet(browser,scene,previews(views),reviewOptions(views,options))}
  studio.sketch = sketcher(studio,{place,text,defaults,paints,kind:key=>material('asset:'+key).asset.kind},plans)
  return studio
}
