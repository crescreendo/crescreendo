import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { shoot } from '../plugins/crescreendo/cli/design/camera.mjs'
import { cameraSheet } from '../plugins/crescreendo/cli/design/camera-sheet.mjs'
import { spread } from '../plugins/crescreendo/cli/design/spread.mjs'
import { layerBox, outline } from '../plugins/crescreendo/cli/design/layout.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json',import.meta.url))('sharp')
const phone = (id,at,angles) => ({ home:0, at, angles, layer:{
  id, type:'MOCKUP', frame:{x:0,y:0,width:80,height:160},
  device:{type:'iphone-17',frameStyle:'mockup'},screenBinding:{assetRef:'asset:'+id},
}})
const origin = [100,100]
const near = (a,b) => assert(Math.abs(a-b) < 1e-7, a + ' differs from ' + b)

test('dolly and zoom move off-axis centres and preserve independently editable subjects', () => {
  const items = [phone('near',[20,0,100]),phone('far',[-20,0,-100])]
  const before = structuredClone(items)
  const view = shoot(items,{origin,focal:300,distance:500})
  const [back,front] = view.placements
  assert.deepEqual(view.point([20,0,100]),[115,100])
  assert.equal(back.layer.id,'far')
  near(back.layer.frame.width,40)
  near(front.layer.frame.width,60)
  near(front.layer.frame.x,85)
  near(front.layer.frame.height,120)
  near(front.layer.camera.verticalFovDegrees,2*Math.atan(80/400)*180/Math.PI)
  const rows = spread({width:100,height:200},2).arrange(view.placements)
  assert.deepEqual(rows[0].map(l => l.screenBinding.assetRef),['asset:far','asset:near'])
  assert.deepEqual(items,before)
})

test('camera and subject rotations compose in order, including edge-on views', () => {
  const view = shoot([phone('a',[0,0,0],[0,0,90])],{origin,turn:[60,0,0],focal:400})
  const top = outline(layerBox(view.placements[0].layer))[0]
  const zoom = 400/(400+40*Math.sin(Math.PI/3))
  near(top[0],100+80*zoom)
  near(top[1],100-20*zoom)
  near(view.measurements[0].maxError,0)
  for (const angles of [[31,29,10],[20,90,7],[-6,-90,-12]]) {
    const parallel = shoot([phone('b',[5,7,8],angles)],{origin})
    near(parallel.measurements[0].maxError,0)
    assert.equal(parallel.placements[0].layer.camera,undefined)
  }
})

test('off-axis fit measures the actual corner discrepancy and keeps the original shape', () => {
  const item = phone('a',[120,30,50],[0,35,0])
  const view = shoot([item],{origin,focal:700})
  const {target,maxError} = view.measurements[0]
  const layer = view.placements[0].layer
  near(layer.frame.height,2*layer.frame.width)
  const theta = 35*Math.PI/180
  near(target[0][0],100+(120-40*Math.cos(theta))*700/(650-40*Math.sin(theta)))
  const errors = outline(layerBox(layer)).map(([x,y],i) => Math.hypot(x-target[i][0],y-target[i][1]))
  near(Math.max(...errors),maxError)
  assert(maxError > 0 && maxError < 2)
  assert.throws(() => shoot([item],{origin,focal:65}),/lens plane/)
  assert.throws(() => shoot([item],{origin,distance:70}),/focal/)
  assert.throws(() => shoot([item,item],{origin}),/distinct/)
})

test('overlap depth can reverse centre order and an intersection is reported', () => {
  const a = phone('tilted',[0,0,0],[0,-45,0])
  const b = phone('flat',[60,0,10])
  for (const focal of [undefined,800]) {
    const {placements,conflicts} = shoot([a,b],{origin,focal})
    assert.deepEqual(placements.map(p=>p.layer.id),['flat','tilted'])
    assert.deepEqual(conflicts,[])
    const crossing = {...b,at:[5,0,10]}
    assert.deepEqual(shoot([a,crossing],{origin,focal}).conflicts,[['flat','tilted']])
    assert.deepEqual(shoot([a,{...crossing,layer:{...b.layer,visible:false}}],{origin,focal}).conflicts,[])
  }
})

test('contact sheet uses the front capture, respects local clips and separates the export cuts', async () => {
  const scene = spread({width:100,height:200},2)
  const back = phone('blue',[0,0,-20])
  const front = phone('red',[0,0,20])
  const views = [shoot([front,back],{origin,focal:400}),shoot([{...front,scope:'home'},back],{origin})]
  const solid = background => sharp({create:{width:10,height:20,channels:3,background}}).png().toBuffer()
  const {image,rows} = await cameraSheet(scene,views,{red:await solid('#ff0000'),blue:await solid('#0000ff')},{panelWidth:50,gap:4})
  const {data,info} = await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([rows.length,info.width,info.height],[2,104,204])
  const pixel = (x,y) => [...data.subarray(3*(x+y*104),3*(x+y*104+1))]
  assert.deepEqual(pixel(59,50),[255,0,0])
  assert.deepEqual(pixel(59,154),[0,0,255])
  assert.deepEqual(pixel(42,154),[255,0,0])
  assert.deepEqual(pixel(51,154),[24,24,26])
})
