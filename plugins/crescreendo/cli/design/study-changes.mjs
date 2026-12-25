// Compare what is actually in two resolved studies. No quality judgement or
// inference about the meaning of artwork, copy or the story behind a layout.
import { isDeepStrictEqual as equal } from 'node:util'
import { outline } from './layout.mjs'
import { inBand } from './spread.mjs'

export function inventory({layout,placements,background}) {
  const {width,height,gutter,panels} = layout
  const visible = placements.filter(({layer:l})=>l.visible!==false && l.opacity!==0)
  const slots = new Map(visible.map(({layer},index)=>[layer.id,index]))
  const indices = panels.map(()=>0)
  const screens = panels.map(()=>[])
  const roots = visible.map(({layer:l,home})=>{
    const box = panels[home].boxes[indices[home]++]
    const span = inBand(box.quad ?? outline(box),0,height)
    const cuts = []
    if (span) for (let i=0;i<panels.length;i++) {
      if (i!==home && box.scope==='home') continue
      const left = (i-home)*(width+gutter)
      if (span[0]<left+width && span[1]>left) cuts.push(i+1)
    }
    const {assetRef,appImageIndex} = l.screenBinding ?? l
    const source = l.presentation?.sourceLayerId
    const form = source ? 'zoom' : l.type==='MOCKUP' ? l.device.flatStyle ?? l.device.frameStyle :
      l.type==='IMAGE' && l.crop?.scale>1 ? 'crop' : l.type
    if (box.role==='screen') {
      const key = assetRef?.replace(/^asset:/,'') ?? (appImageIndex===undefined ? 'no screen yet' : String(appImageIndex))
      screens[home].push({key,form:form==='IMAGE'?'image':form})
    }
    return {
      subject:[l.type,form,assetRef ?? appImageIndex,l.crop,l.presentation?.sourceRect,l.screenFraming],
      links:[box.role,home,box.scope,cuts,slots.get(source)],
      placement:[home,box.role,box.x,box.y,box.w,box.h,box.angle,box.tilt,box.camera,box.quad],
      drawing:[l.svg,l.path,l.points,l.children],
      copy:l.characters,
      style:[l.style,l.styleRuns,l.fills,l.strokes,l.strokeWeight,l.effects,l.opacity,l.frameStyle,l.cornerRadius,
        l.filters,l.shadow,l.device?.cutout,l.device?.bezelColor],
    }
  })
  return {roots,background,screens}
}

export function compareInventories(a,b) {
  const changed = key=>!equal(a.roots.map(r=>r[key]),b.roots.map(r=>r[key]))
  const parts = changed('subject'), links = changed('links'), geometry = changed('placement')
  // Do not count a new subject as a text/style edit just because array lengths differ.
  const sameParts = !parts && a.roots.length===b.roots.length
  const differences = pick=>a.screens.flatMap((panel,i)=>
    equal(pick(panel),pick(b.screens[i])) ? [] : [i+1])
  // Several crops from the same capture still refer to one source.
  const sources = differences(panel=>[...new Set(panel.map(s=>s.key))].sort())
  const surfaces = differences(panel=>panel.map(s=>s.form).sort())
  const notes = []
  if (sources.length || surfaces.length || (parts && a.screens.some(panel=>panel.length))) {
    notes.push(sources.length?'Screen sources changed on '+sources.join(', '):'Same screen sources by home panel')
    if (surfaces.length) notes.push('Screen forms changed on '+surfaces.join(', '))
  }
  if (parts && !sources.length && !surfaces.length) notes.push('Layer content or paint order')
  if (links) notes.push('Panel coverage, scope or links')
  if (geometry) notes.push('Placement or camera')
  if (sameParts && changed('drawing')) notes.push('Artwork')
  if (sameParts && changed('copy')) notes.push('Copy')
  if (!equal(a.background,b.background) || (sameParts && changed('style'))) notes.push('Type or styling')
  if (!parts && !links && !geometry) notes.unshift('Same layout')
  return {parts,links,geometry,sources,surfaces,notes}
}

export function compareStudies(first,next) {
  return compareInventories(inventory(first),inventory(next))
}
