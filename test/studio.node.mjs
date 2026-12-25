import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { artwork, createStudio, framePoint, place, text } from '../plugins/crescreendo/cli/design/studio.mjs'
import { screenMap } from '../plugins/crescreendo/cli/design/scene.mjs'
import { rect } from '../plugins/crescreendo/cli/design/illustration.mjs'

const icon = readFileSync(new URL('../plugins/crescreendo/.claude-plugin/icon.png',import.meta.url))
const make = () => createStudio({canvas:{width:240,height:510,gutter:10},count:2,
  images:{unused:icon,one:icon,two:icon,star:{kind:'brand',bytes:icon}}})
const close = (a,b) => a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<1e-7))
const background = ['#112233','#668899']

test('replacing a root keeps its effective cut and paint order unless a new scope is requested',async()=>{
  const s=await make()
  const layer=s.screen('crop','one',{surface:'image',width:100,at:[240,170]})
  const clipped=s.scene.on(0,layer,'home')
  const entries=[{home:0,layer:clipped},{home:1,layer:s.screen('second','one',{surface:'image',width:90,at:[270,170]})}]
  const first=await s.study({background,entries})
  const next=await s.vary(first,{replace:{crop:layer}})
  const wide=await s.vary(next,{replace:{crop:{home:0,scope:'panorama',layer}}})
  assert.deepEqual(s.inspect(next,[255,170]).stack,['second'])
  assert.deepEqual(s.inspect(wide,[255,170]).stack,['crop','second'])
  assert.equal(s.select(next).document.frames[0].children[0].extensions.crescreendo.projectionScope,'home')
  assert.deepEqual(s.select(next).images,['one'])
})

test('rebuild a linked crop and artwork across cuts and hand off the chosen editable roots',async()=>{
  const s = await make()
  const rim = s.screen('body','one',{surface:'flat',width:180,at:[120,250]})
  const art = s.screen('fruit','star',{surface:'image',at:[0,0],width:26})
  const a = await s.study({name:'A <x>',background,entries:[
    {home:0,id:'fruit',from:['callout','body'],make:(item,source)=>place(art,{at:s.mark(item,[1,0],source)})},
    {home:0,scope:'home',layer:rim},
    {home:0,id:'callout',from:['body'],make:source=>s.zoom('callout',source,[4,4,32,12],{width:130})},
    {home:1,layer:s.screen('extra','two',{surface:'image',crop:[0,0,32,16],width:90,at:[365,100]})},
  ]})
  const before = s.select(a)
  const model = s.screen('body','one',{width:200,at:[221,245],angles:[12,-22,-6],fov:30})
  const b = await s.vary(a,{name:'B',replace:{body:model,extra:null}})
  const [body,lens,fruit] = ['body','callout','fruit'].map(id=>b.layers.get(id))
  close(framePoint(fruit),s.mark(lens,[1,0],body))
  close(framePoint(lens),s.pixel(body,[20,10]))
  assert.notDeepEqual(framePoint(fruit),framePoint(a.layers.get('fruit')))
  const output = s.select(b)
  assert.deepEqual(output.screenshots,['one'])
  assert.deepEqual(output.images,['one','star'])
  assert.deepEqual(before.screenshots,['one','two'])
  assert.deepEqual(before.document.frames[1].children[0].frame,{x:70,y:77.5,width:90,height:45})
  const children = output.document.frames[0].children
  assert.deepEqual(children.map(c=>c.id),['fruit','body','callout'])
  assert.equal(children[1].extensions.crescreendo.projectionScope,'home')
  assert.equal(children[1].screenBinding.appImageIndex,0)
  assert.equal(children[2].presentation.sourceLayerId,'body')
  assert.deepEqual(b.facts.screensXYZFov[0][0],[12,-22,-6,30])
  children.splice(0)
  assert.equal(s.select(b).document.frames[0].children.length,3)
  assert.deepEqual(s.select(a),before)
  const html = await s.review([a,b])
  assert.match(html,/A &lt;x&gt;/)
  assert.equal(html.match(/alt="Root bounds"/g).length,2)
  assert.match(html,/Screen top/)
  assert.match(html,/Changed boxes vs first row/)
  const point = framePoint(lens)
  assert.ok(s.inspect(b,point).stack.includes('callout'))
  assert.ok(!s.inspect(b,point).stack.includes('extra'))
  await assert.rejects(s.review([b],{renders:[[icon,icon]]}),/size and format/)
  assert.doesNotMatch(html,/<script|<x>/)
  await assert.rejects(s.vary(a,{name:'broken',replace:{body:null}}),/Unknown root/)
})

test('choose a surface per subject, preserve aspect, anchor and registration order',async()=>{
  const s = await make()
  const at = [256,45], anchor = [.8,.15]
  const layers = ['hardware','screen','flat','image','model'].map(surface =>
    s.screen(surface,surface==='model'?'one':'two',{surface,width:120,at,anchor,angles:[0,0,-8]}))
  for (const layer of layers) close(framePoint(layer,anchor),at)
  const body = 120*.14960000268183649/.0720205008983612
  close(layers.map(l=>l.frame.height),[body,body*.9677806860008971/.9246280011603045,120,120,body])
  const a = await s.study({background,entries:layers.map(layer=>({layer,home:1}))})
  const b = await s.vary(a,{arrange:rows=>rows.reverse()})
  assert.equal(s.select(a).document.frames[1].children[0].screenBinding.appImageIndex,1)
  assert.equal(s.select(b).document.frames[1].children[0].screenBinding.appImageIndex,0)
  assert.throws(()=>s.screen('bad','one',{surface:'flat',at,width:100,fov:20}),/physical/)
  assert.throws(()=>s.screen('bad','star',{at,width:100}),/artwork/)
  assert.throws(()=>s.vary(a,{replace:{missing:null}}),/Unknown replacement/)
  const tilted = s.screen('cut','two',{surface:'image',crop:[0,0,16,32],width:90,at,anchor,angles:[12,-21,8]})
  close(framePoint(tilted,anchor),at)
  assert.deepEqual(tilted.tilt,{rotationX:12,rotationY:-21})
})

test('refit a reflected drawing in the same box and preserve the original paint',async()=>{
  const tile = artwork([-10,-5,100,50],rect(10,10,15,15,'#113355'))
  const back = await tile({id:'back',mirrorX:true,palette:{'#113355':'#ff8866'}})
  const front = await tile({id:'front'})
  assert.match(front.svg,/#113355/)
  assert.match(back.svg,/#ff8866/)
  assert.equal(back.frame.x+back.frame.width,80-front.frame.x)
  assert.equal(back.frame.width,front.frame.width)
})

test('keep only the font faces used by text and its styled ranges',async()=>{
  const faces = [400,700,900].map(weight=>({id:'f'+weight,family:'Test',weight,bytes:icon}))
  const s = await createStudio({canvas:{width:240,height:510},count:1,fonts:faces})
  const label = text('label','Hello',{at:[120,60],width:220,height:50,color:'#abcdef',
    style:{fontFamily:'Test',fontSize:32}})
  label.styleRuns = [{start:0,end:1,style:{fontWeight:700}}]
  const a = await s.study({background:'#ffffff',entries:[{home:0,layer:label}]})
  assert.deepEqual(s.select(a).fonts,['f400','f700'])
  assert.match(await s.review([a]),/font-family:face0;font-weight:700/)
  await assert.rejects(s.vary(a,{replace:{label:{...label,style:{...label.style,fontWeight:600}}}}),/matching face/)
})

test('gives the body its own colour and finish',async()=>{
  const s=await make()
  const body=look=>s.screen('p','one',{width:120,at:[100,150],look}).device
  assert.deepEqual(body({appearance:'clay',colorway:'#ff6a48',bezelColor:'#ff6a48'}),
    {type:'iphone-17',frameStyle:'mockup',cutout:'none',appearance:'clay',colorway:'#ff6a48',bezelColor:'#ff6a48'})
  assert.deepEqual(body(undefined),{type:'iphone-17',frameStyle:'mockup',cutout:'none'})
  assert.throws(()=>body({color:'red'}),/Unknown look color/)
  assert.throws(()=>s.screen('p','one',{surface:'flat',width:120,at:[100,150],look:{appearance:'clay'}}),/frameStyle/)
})

test('places an Android phone in its own proportions',async()=>{
  const s = await createStudio({canvas:{width:1080,height:1920},count:1,images:{home:icon}})
  const phone = s.screen('p','home',{device:'android-phone',width:700,at:[540,960]})
  assert.deepEqual(phone.device,{type:'android-phone',frameStyle:'mockup',cutout:'none'})
  assert.ok(Math.abs(phone.frame.height-1479.7)<.1)
  // A 1080 x 2400 capture fills the display with nothing cut off.
    const [x,y,w,h] = screenMap(phone,[1080,2400]).window
  for (const [is,should] of [[x,0],[y,0],[w,1080],[h,2400]]) assert.ok(Math.abs(is-should)<3)
})

test('a phone can stand in the design before its screen exists',async()=>{
  const s = await make()
  const phone = s.screen('later',null,{width:180,at:[120,300],angles:[8,-14,4],fov:28})
  assert.deepEqual(phone.screenBinding,{})
  const view = await s.study({name:'Later',background,entries:[
    {home:0,layer:phone},{home:1,layer:s.screen('now','one',{width:150,at:[370,300]})}]})
  const {document,screenshots} = s.select(view)
  assert.deepEqual(document.frames[0].children[0].screenBinding,{})
  assert.deepEqual(screenshots,['one'])
  assert.equal(document.frames[1].children[0].screenBinding.appImageIndex,0)
  assert.match(await s.review([view]),/no screen yet/)
  // The same pose takes the capture once there is one.
  const filled = await s.vary(view,{replace:{later:s.screen('later','two',{width:180,at:[120,300],angles:[8,-14,4],fov:28})}})
  assert.deepEqual(filled.layers.get('later').frame,view.layers.get('later').frame)
  assert.deepEqual(s.select(filled).screenshots,['one','two'])
  assert.throws(()=>s.screen('loose',null,{surface:'image',width:80,at:[0,0]}),/no capture/)
  assert.throws(()=>s.screen('typo','missing',{width:80,at:[0,0]}),/Unknown image/)
  assert.throws(()=>s.screen('typo',undefined,{width:80,at:[0,0]}),/Unknown image/)
})
