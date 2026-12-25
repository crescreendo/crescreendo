// A sketch compiles directly into a Studio study. Keep the small authoring
// recipe here, out of the editor document and the exported layers.
import { shoot } from './camera.mjs'

export function sketcher(studio,{place,text,defaults,paints,kind},recipes = new WeakMap()) {
  const windows = studio.scene.windows
  const stride = windows[1]?.left ?? windows[0].right
  const inset = (stride-windows[0].right)/2
  const owner = ({frame:f})=>Math.max(0,Math.min(windows.length-1,Math.floor((f.x+f.width/2+inset)/stride)))

  return async function sketch({base,name,parts={},type={},items,background}) {
    const prior = base && recipes.get(base)
    if (base && !prior) throw Error('Branch from a sketch in this studio')
    const list = typeof items==='function' ? items(structuredClone(prior?.items ?? [])) : items ?? prior?.items
    if (!Array.isArray(list)) throw Error('Supply sketch items in paint order')
    const plan = structuredClone({background:background ?? prior?.background,items:list,
      parts:{...prior?.parts,...parts},type:{...prior?.type,...type}})
    const byId = new Map(plan.items.flatMap(item=>item.camera ? item.items : [item]).map(item=>[item.id,item]))
    const cameras = []
    function material({id,use=id}) {
      const part = typeof use==='string' && Object.hasOwn(plan.parts,use) ? plan.parts[use] : use
      return typeof part==='string' ? {key:part} : part
    }
    function build(item,at) {
      const {id,width,height=width,anchor,rotation,shape,color,cornerRadius} = item
      const pose = {width,at,anchor,rotation}
      const part = material(item)
      if (!at && (item.text!=null || shape || !part?.frame)) throw Error('Supply a position for '+id)
      if (item.text!=null) {
        const {color:ink,...style} = {...plan.type,...item.style}
        const h = item.height ?? item.text.split('\n').length*style.fontSize*(style.lineHeight ?? 1.2)
        return text(id,item.text,{...pose,height:h,style,color:color ?? ink})
      }
      if (shape) {
        if (!['ellipse','rect'].includes(shape) || !color) throw Error('Give '+id+' a rect or ellipse and colour')
        return place({...defaults(id),type:shape==='rect'?'RECTANGLE':'ELLIPSE',frame:{x:0,y:0,width,height},
          fills:paints(color),strokes:[],strokeWeight:0,...(cornerRadius!=null?{cornerRadius}:{})},pose)
      }
      if (part?.frame) {
        const layer = {...part,id}
        return at ? place(layer,pose) : layer
      }
      const {key,rect} = part
      const crop = item.crop ?? rect
      const surface = item.surface ?? (crop || kind(key)!=='screenshot' ? 'image' : 'model')
      const angles = item.angles ?? [0,0,rotation ?? 0]
      const layer = studio.screen(id,key,{...item,at,surface,crop,angles})
      if (surface==='image' && cornerRadius!=null) layer.cornerRadius = cornerRadius
      return layer
    }
    function entry(item) {
      const {id,at,zoom,scope} = item
      const home = item.home ?? owner
      if (!id) throw Error('Name each sketch layer')
      if (zoom) {
        const {rect:region,key} = material(item)
        const rect = item.crop ?? region
        if (!rect || at) throw Error('Use a source region and offset for zoom '+id)
        return {id,home,scope,from:[zoom],make:source=>{
          if (source.screenBinding?.assetRef!=='asset:'+key) throw Error('Check the source image for zoom '+id)
          return studio.zoom(id,source,rect,item)
        }}
      }
      if (!at?.on) {
        const layer = build(item,at)
        return {home:item.home ?? owner(layer),scope,layer}
      }
      const linked = byId.get(at.on)?.zoom
      return {id,home,scope,from:linked ? [at.on,linked] : [at.on],make:(target,source)=>{
        if (at.pixel && !target.screenBinding) throw Error('Use a source pixel on a mockup for '+id)
        const point = at.pixel ? studio.pixel(target,at.pixel) : studio.mark(target,at.uv,source)
        const [dx,dy] = at.offset ?? [0,0]
        return build(item,[point[0]+dx,point[1]+dy])
      }}
    }
    const entries = plan.items.flatMap(group=>{
      if (!group.camera) return entry(group)
      const shot = shoot(group.items.map(item=>{
        const {id,at,home,scope,angles} = item
        if (home==null || item.zoom || item.anchor || item.fov!=null)
          throw Error('Use home and a 3D centre in the shared camera for '+id)
        return {home,scope,at,angles,layer:build(item,[0,0])}
      }),group.camera)
      cameras.push({measurements:shot.measurements,conflicts:shot.conflicts})
      return shot.placements
    })
    const view = await studio.study({name,background:plan.background,entries})
    recipes.set(view,plan)
    return Object.assign(view,{cameras})
  }
}
