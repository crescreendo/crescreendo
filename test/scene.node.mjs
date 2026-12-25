import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { spread, pin } from '../plugins/crescreendo/cli/design/spread.mjs'
import { captureCrop, composeScene, framePoint, poseDevice, probe, screenDetail, screenMap, zoomSurface } from '../plugins/crescreendo/cli/design/scene.mjs'
import { scenePreview } from '../plugins/crescreendo/cli/design/scene-preview.mjs'

const scene = spread({width:200,height:400,gutter:4},2)
const phone = {id:'phone', type:'MOCKUP', device:{type:'iphone-17',frameStyle:'mockup'},
  screenBinding:{assetRef:'asset:feed'},frame:{x:120,y:45,width:150,height:312},
  rotation:14,tilt:{rotationX:24,rotationY:-19},camera:{verticalFovDegrees:32}}
const size = [400,800]
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' differs from '+b)
const mark = {id:'label',type:'TEXT',frame:{x:0,y:0,width:120,height:48},style:{fontSize:36},characters:'<note>'}

test('recompose from the screen before paint sorting and keep the title independent', async () => {
  const make = source=>composeScene(scene,[
    {id:'halo',home:1,from:['focus'],make:lens=>pin({...mark,id:'halo'},framePoint(lens))},
    {home:0,layer:source},
    {id:'focus',home:1,from:['phone'],make:p=>screenDetail(p,size,[90,370,220,60]).zoom('focus',125,[55,0])},
    {home:0,layer:mark},
  ])
  const a=await make(phone), b=await make({...phone,rotation:-22,frame:{...phone.frame,y:90}})
  const lens = a.layers.get('focus')
  const center = framePoint(lens)
  assert.deepEqual(a.rows[1].map(l=>l.id),['halo','focus'])
  assert.equal(a.rows[1][1].extensions.crescreendo.panoramaPaintIndex,2)
  near(a.rows[1][1].frame.x+204,lens.frame.x)
  assert.equal(lens.presentation.sourceLayerId,'phone')
  assert.equal(lens.tilt,undefined)
  assert.equal(lens.presentation.perspectiveQuad,undefined)
  assert.deepEqual(a.rows[0][1],b.rows[0][1])
  assert.notDeepEqual(b.layers.get('halo').frame,a.layers.get('halo').frame)
  assert.deepEqual(framePoint(b.layers.get('halo')),framePoint(b.layers.get('focus')))
  assert.deepEqual(probe(scene,a,center,{phone:{size}}).stack,['halo','phone','focus'])
  assert.equal(probe(scene,a,[202,100]).panel,null)
  assert.deepEqual(a.layers.get('phone'),phone)
})

test('match a native perspective crop, then resize its frame independently',()=>{
  const detail=screenDetail(phone,size,[20,310,300,100])
  const lens=detail.zoom('focus',150)
  const surface=zoomSurface(phone,lens,size)
  const before=detail.point(), corner=detail.point([0,0])
  const {pixelScale} = screenMap(phone,size)
  for(const axis of [0,1]) near(surface.quad[0][axis],before[axis]+(corner[axis]-before[axis])*.5/pixelScale[axis])
  assert.deepEqual(zoomSurface(phone,{...lens,frame:{...lens.frame,width:50}},size).rect,[120,310,100,100])
  const crop=detail.crop('loose',150)
  assert.equal(crop.presentation,undefined)
  assert.deepEqual(captureCrop('loose','asset:feed',size,[20,310,300,100],150,before),crop)
  near(crop.crop.scale,400/300)
  near(crop.crop.x,20)
  near(crop.crop.y,310/700*100)
  assert.throws(()=>screenDetail(phone,size,[300,0,101,10]),/inside/)
})

test('screen marks follow framing, while the target can be clipped to its home',async()=>{
  const flat={...phone,device:{frameStyle:'flat',flatStyle:'screen'},camera:undefined,rotation:0,tilt:undefined,frame:{x:100,y:0,width:200,height:400},
    screenFraming:{zoom:2,focusX:0,focusY:0,offsetX:10}}
  // The native 1024 × 2048 texture snaps the 10% offset to 102 pixels.
  assert.deepEqual(screenMap(flat,size).point([40,80]),[159.921875,80])
  const turned = poseDevice(flat,{angles:[0,60,90]})
  const point = screenMap(turned,size).point([40,80])
  near(point[0],320)
  near(point[1],200+(159.921875-200)/2)
  const custom={...flat,device:{frameStyle:'flat'},screenFraming:undefined,frameStyle:{bezelWidth:10}}
  const aperture=screenMap(custom,[180,380])
  near(aperture.point([0,0])[0],110)
  near(aperture.point([180,380])[1],390)
  const layout = await composeScene(scene,[{home:0,layer:flat,scope:'home'}])
  assert.deepEqual(probe(scene,layout,[180,100]).stack,['phone'])
  assert.deepEqual(probe(scene,layout,[220,100]).stack,[])
  await assert.rejects(composeScene(scene,[{id:'a',home:0,from:['a'],make:()=>mark}]),/Circular/)
  await assert.rejects(composeScene(scene,[{id:'a',home:0,from:['b'],make:()=>mark}]),/Unknown root/)
})

test('reframe about a projected mark while keeping the original study and binding',()=>{
  const anchor = [.25,.75], before = framePoint(phone,anchor)
  const alt = poseDevice(phone,{anchor,width:75,angles:[7,-11,16],fov:17})
  framePoint(alt,anchor).forEach((v,i)=>near(v,before[i]))
  assert.equal(alt.frame.height,156)
  assert.deepEqual(alt.screenBinding,phone.screenBinding)
  assert.equal(alt.camera.verticalFovDegrees,17)
  assert.equal(poseDevice(alt,{fov:null}).camera,undefined)
  assert.equal(phone.camera.verticalFovDegrees,32)
  assert.equal(phone.frame.width,150)
  const flat = {...phone,device:{frameStyle:'flat'},camera:undefined,frameStyle:{bezelWidth:4,borderRadius:18}}
  const small = poseDevice(flat,{at:[170,100],width:75})
  assert.deepEqual(small.frameStyle,{bezelWidth:2,borderRadius:9})
  assert.deepEqual(framePoint(small),[170,100])
  const corner = framePoint(small,[2/75,2/156])
  screenMap(small,size).project(0,0).forEach((v,i)=>near(v,corner[i]))
  assert.throws(()=>poseDevice(flat,{fov:12}),/physical/)
})

test('preview uses only supplied images and keeps copy inert',async()=>{
  const icon = readFileSync(new URL('../plugins/crescreendo/.claude-plugin/icon.png',import.meta.url))
  const a = await composeScene(scene,[{home:0,layer:phone},{home:1,layer:{...mark,characters:'</div><script>alert(1)</script>'}}])
  await assert.rejects(scenePreview(scene,[a]),/Supply image bytes/)
  const html=await scenePreview(scene,[a,{...a,name:'<script>'}],{images:{'asset:feed':icon}})
  assert.doesNotMatch(html,/<script>/)
  assert.match(html,/&lt;script&gt;/)
  assert.match(html,/data:image\/png;base64,/)
  assert.match(html,/matrix3d\(/)
  const other = await composeScene(scene,[{home:1,layer:poseDevice(phone,{at:[340,200]})}])
  const stacked = await scenePreview(scene,[a,other],{images:{'asset:feed':icon},stack:true})
  assert.equal(stacked.match(/<section /g).length,2)
  assert.equal(stacked.match(/data:image\/png;base64,/g).length,1)
  assert.doesNotMatch(stacked,/type="radio"/)
  assert.match(stacked,/<main><section/)
})
