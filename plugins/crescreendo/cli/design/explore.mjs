// Turn the author's subjects and relationships into editable Studio studies.
// Sample projected geometry, then group by visible structure. No aesthetic
// ranking, mandatory pose, reference decks or changes to an existing design.
import { layerBox, outline } from './layout.mjs'
import { poseDevice, framePoint } from './scene.mjs'

function bounds(points) {
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1])
  const l=Math.min(...xs), t=Math.min(...ys), r=Math.max(...xs), b=Math.max(...ys)
  return {l,t,r,b,w:r-l,h:b-t,cx:(l+r)/2,cy:(t+b)/2}
}
const box = layer=>bounds(outline(layerBox(layer)))
const clamp = (v,lo,hi)=>lo>hi ? (lo+hi)/2 : Math.min(hi,Math.max(lo,v))
const translate = (layer,x,y)=>({...layer,frame:{...layer.frame,x:layer.frame.x+x,y:layer.frame.y+y}})
const fit = (layer,width,height)=>{
  const {w,h}=box(layer)
  return Math.min(width/w,height/h)
}
const choices=['whole','close','zoom','crop']

function around([x,y,w,h],[W,H]) {
  const a=Math.min(W,Math.max(w,h*.65))
  const b=Math.min(H,Math.max(h,w*.92))
  return [clamp(x+(w-a)/2,0,W-a),clamp(y+(h-b)/2,0,H-b),a,b]
}

// Low-discrepancy sequences. Nearby panels share a viewpoint, period and
// direction. An explicit link keeps their subjects on the same sightline.
function sweep(n) {
  const u = base=>{
    let f=1, value=0
    for(let a=n;a>0;a=Math.floor(a/base)) { f/=base; value+=f*(a%base) }
    return value
  }
  return {phase:u(2)*Math.PI*2,step:Math.PI*u(3),depth:u(5),pitch:u(7),scale:u(11),shift:u(13),mode:u(17),side:u(19)}
}

function arrange(s,panels,home,sweep,place) {
  const {scene}=s, {left,right}=scene.windows[home], W=right-left, H=scene.height
  const {key,title,art=[],focus,body={},joinNext,scope='home',companion}=panels[home]
  const {phase,step,depth,pitch,scale,shift,mode,side}=sweep
  const start=panels[home].group
  const wave=phase+start*step, lead=Math.cos(wave), flow=Math.sin(wave)
  const direction=flow<0?-1:1
  const edge=joinNext && start===home ? 1 : !joinNext && start<home ? -1 : 0
  const band=title ? box(title).h+H*.093 : 0
  if (band>=H) throw Error('Give the title on panel '+(home+1)+' space inside the canvas')
  const room=H-band
  const id='subject-'+(home+1), entries=[]
  const add=(layer,clip=scope)=>entries.push({home,scope:clip,layer})
  const modes=panels[home].modes
  const kind=modes[Math.floor(((mode*3+home*step/Math.PI+1)%1)*modes.length)]
  const loose=kind==='crop'
  const {sizeOfSource}=panels[home]
  const above=kind==='close' && focus ? (focus[1]+focus[3]/2)/sizeOfSource[1]<.5 : lead>=0
  const top=above?band:0
  const angles=body.angles ?? (depth<.23 ? [0,0,0] : [
    Math.round((pitch-.5)*38), Math.round(flow*depth*31), Math.round(-flow*depth*14)
  ])
  const onModel=(body.surface??'model')==='model'
  const pose=onModel && angles.some(a=>a!==0) ? {fov:Math.round(14+pitch*26)} : {}
  function device(name,source) {
    return s.screen(name,source,{...pose,...body,at:[0,0],width:W,angles})
  }
  const crop=loose && (panels[home].tight ? focus : around(focus,sizeOfSource))
  const base=loose ? s.screen(id,key,{surface:'image',crop,
    width:W,at:[0,0],angles:body.angles??[0,0,angles[2]]})
    : device(id,key)
  const margin=.045*W
  const size=fit(base,W-2*margin,room*.95)
  const scaleBy=kind==='close' ? 1.26+scale*.71 : .84+scale*.16
  const width=W*size*scaleBy*(companion ? .74 : 1)
  const primary=loose ? place(base,{width,at:[0,0]}) : poseDevice(base,{width})
  const b=box(primary)
  const lean=companion ? -.21 : edge ? edge*.105 : (side-.5)*.29
  const cx=left+W*(.5+lean), cy=top+room*(.5+lead*(shift-.5)*.12)
  let dx=cx-b.cx, dy=cy-b.cy
  if (kind==='close') {
    // Crop away from the type. Pin the specified source point if present.
    dy=above ? top-b.t : top+room-b.b
    if (focus) {
      const [x,y,w,h]=focus
      const [fx,fy]=s.pixel(primary,[x+w/2,y+h/2])
      dx=clamp(cx-fx,Math.min(left+margin-b.l,right-margin-b.r),Math.max(left+margin-b.l,right-margin-b.r))
      dy=above ? Math.max(dy,cy-fy) : Math.min(dy,cy-fy)
    }
  } else {
    dx=clamp(dx,left+margin-b.l,right-margin-b.r)
    dy=clamp(dy,top+room*.02-b.t,top+room*.98-b.b)
  }
  const first=translate(primary,dx,dy)
  const focusPoint=focus && [focus[0]+focus[2]/2,focus[1]+focus[3]/2]
  const fy=loose ? framePoint(first,[(focusPoint[0]-crop[0])/crop[2],(focusPoint[1]-crop[1])/crop[3]])[1]
    : focus ? s.pixel(first,focusPoint)[1] : b.cy+dy
  // Movement interval for the subject in the free band. A close-up may
  // run past one edge, but its focal point stays in the export.
  let lo=kind==='close' && !above ? top+margin : Math.max(top+margin,top+fy-(b.t+dy))
  let hi=kind==='close' && above ? top+room-margin : Math.min(top+room-margin,top+room+fy-(b.b+dy))
  let aligned
  if (companion) {
    const second=device(id+'-companion',companion)
    add(poseDevice(second,{at:[left+W*.73,top+room*(.5-direction*.11)],
      width:W*fit(second,W*.52,room*.73)}))
  }
  add(first)
  if (kind==='zoom') {
    const name=id+'-zoom'
    const width=Math.min(W*(.72+.17*scale),room*.55*focus[2]/focus[3])
    const extent=(source,zoom)=>bounds([[0,0],[1,0],[1,1],[0,1]].map(uv=>s.mark(zoom,uv,source)))
    const z0=extent(first,s.zoom(name,first,focus,{width}))
    lo=top+fy-z0.t
    hi=top+room+fy-z0.b
    entries.push({home,scope,id:name,from:[id],make:source=>{
      const zoom=s.zoom(name,source,focus,{width})
      const [x,y]=framePoint(zoom)
      const z=extent(source,zoom)
      const targetX=clamp(cx,left+margin+x-z.l,right-margin+x-z.r)
      const targetY=clamp(aligned??y,top+y-z.t,top+room+y-z.b)
      return s.zoom(name,source,focus,{width,offset:[targetX-x,targetY-y]})
    }})
  }
  if (art.length) {
    // Translate the author's drawing as a unit. Keep every piece editable
    // and preserve the spacing, scale and overlaps even near a cut.
    const drawing=bounds(art.flatMap(piece=>outline(layerBox(piece))))
    const clip=piece=>piece.extensions?.crescreendo?.projectionScope ?? scope
    const inset=art.some(piece=>clip(piece)==='home') ? drawing.w/2+margin : 0
    const anchor=[(edge||direction)<0 ? .08 : .92,.5+lead*.31]
    for (const piece of art) {
      entries.push({home,scope:clip(piece),id:piece.id,from:[id],make:source=>{
        const [x,y]=framePoint(source,anchor)
        const dx=clamp(x,left+inset,right-inset)-drawing.cx
        const dy=clamp(y,top+margin+drawing.h/2,top+room-margin-drawing.h/2)-drawing.cy
        return translate(piece,dx,dy)
      }})
    }
  }
  if (title) {
    const t=box(title)
    const x=left+W/2+clamp(lean*W,-Math.max(0,(W-t.w)/2-margin),Math.max(0,(W-t.w)/2-margin))
    add(translate(title,x-t.cx,(above?band/2:H-band/2)-t.cy),'home')
  }
  return {entries,lo,hi,fy,align(y) {
    aligned=clamp(y,lo,hi)
    if (kind!=='zoom') first.frame.y+=aligned-fy
  }}
}

function connect(subjects,plan) {
  for(let i=0;i<subjects.length;i++) {
    if(!plan[i].joinNext) continue
    const first=i
    while(plan[i].joinNext) i++
    const run=subjects.slice(first,i+1)
    const y=clamp(run.reduce((n,v)=>n+v.fy,0)/run.length,
      Math.max(...run.map(v=>v.lo)),Math.min(...run.map(v=>v.hi)))
    // If the intervals don't intersect, keep the nearest feasible positions.
    for(const v of run) v.align(y)
  }
}

// Footprints in export windows include portions from neighbouring panels.
// Keep dissimilar arrangements visible even when labels and palettes match.
function signature(view,scene) {
  const values=[]
  const visibleRows=view.rows.map(row=>row.filter(l=>l.visible!==false && l.opacity!==0))
  for(const [i,{left,right}] of scene.windows.entries()) {
    const w=right-left, h=scene.height
    const cells=Array(4*6*4).fill(0)
    const angles=[0,0,0]
    for(const [j,panel] of view.layout.panels.entries()) for(const [k,b] of panel.boxes.entries()) {
      if (i!==j && b.scope==='home') continue
      const m=b.role==='text'?0:b.role==='other'?1:visibleRows[j][k].type==='MOCKUP'?2:3
      const offset=scene.windows[j].left-left
      const rect=bounds(b.quad??outline(b))
      if (rect.r+offset<=0||rect.l+offset>=w||rect.t>=h||rect.b<=0) continue
      for(let y=0;y<6;y++) for(let x=0;x<4;x++) {
        const length=(a,z,i)=>Math.max(0,Math.min(z,i+1)-Math.max(a,i))
        const dx=length(4*(rect.l+offset)/w,4*(rect.r+offset)/w,x)
        const dy=length(6*rect.t/h,6*rect.b/h,y)
        const k=24*m+4*y+x
        cells[k]=Math.min(1,cells[k]+dx*dy)
      }
      if(b.role==='screen') {
        angles[0]+= (b.tilt?.rotationX??0)/30
        angles[1]+= (b.tilt?.rotationY??0)/30
        angles[2]+= b.angle/20
      }
    }
    values.push(...cells,...angles)
  }
  return values
}

// Farthest-point sampling followed by nearest-representative grouping.
// No counts here prescribe what a model should choose or export.
function group(views,scene,limit) {
  const samples=views.map(view=>signature(view,scene))
  const dist=(a,b)=>a.reduce((n,v,i)=>n+(v-b[i])**2,0)
  const nearest=views.map(()=>({distance:Infinity}))
  const chosen=[]
  while (chosen.length<limit) {
    const next=nearest.reduce((a,v,i)=>v.distance>nearest[a].distance?i:a,0)
    if (nearest[next].distance<1e-8) break
    chosen.push(next)
    for(const [i,sample] of samples.entries()) {
      const distance=dist(sample,samples[next])
      if (distance<nearest[i].distance) nearest[i]={distance,index:next}
    }
  }
  const groups=chosen.map(index=>views.filter((v,i)=>nearest[i].index===index))
  return {views:chosen.map(i=>views[i]),groups}
}

export async function explore(s,place,dimensions,{
  panels,background,underlay=[],overlay=[],seed=0,limit=5,samples=36
}) {
  if(!Array.isArray(panels)||panels.length!==s.scene.windows.length) throw Error('Supply one subject panel per export window')
  if(![samples,limit].every(n=>Number.isSafeInteger(n)&&n>=1)||!Number.isSafeInteger(seed)||seed<0||
    !Number.isSafeInteger(seed+samples)) throw Error('Expected positive sample and preview counts and a nonnegative seed')
  let groupStart=0
  const plan=panels.map((p,i)=>{
    const [w,h]=dimensions(p.key)
    if(p.focus!==undefined) {
      const a=p.focus
      if (!Array.isArray(a)||a.length!==4||!a.every(Number.isFinite)||a[0]<0||a[1]<0||
        a[2]<=0||a[3]<=0||a[0]+a[2]>w||a[1]+a[3]>h) throw Error('Check focus [x,y,width,height] in '+p.key)
    }
    const modes=p.modes??(p.focus?choices:choices.slice(0,2))
    if (p.body?.surface==='image') throw Error('Use a focus and modes ["crop"] for a loose image')
    if(!Array.isArray(modes)||!modes.length||modes.some(m=>!choices.includes(m)||(!p.focus&&['zoom','crop'].includes(m))))
      throw Error('Use whole/close or supply a focus for zoom/crop')
    if (p.title && p.title.type!=='TEXT') throw Error('Supply an editable title layer')
    if (p.joinNext && i===panels.length-1) throw Error('No panel after '+p.key)
    if (!panels[i-1]?.joinNext) groupStart=i
    return {...structuredClone(p),modes:[...modes],sizeOfSource:[w,h],group:groupStart}
  })
  const views=[]
  for(let i=1;i<=samples;i++) {
    const params=sweep(seed+i)
    const subjects=plan.map((_,home)=>arrange(s,plan,home,params,place))
    connect(subjects,plan)
    const entries=subjects.flatMap(v=>v.entries)
    views.push(await s.study({name:'View '+(seed+i),background,entries:[...underlay,...entries,...overlay]}))
  }
  return group(views,s.scene,Math.min(samples,limit))
}
