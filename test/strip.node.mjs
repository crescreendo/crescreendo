import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { spread, describe, plane, pin } from '../plugins/crescreendo/cli/design/spread.mjs'
import { outline, layerBox } from '../plugins/crescreendo/cli/design/layout.mjs'
import { svgLayer, stroke } from '../plugins/crescreendo/cli/design/illustration.mjs'
import { proofStrip } from '../plugins/crescreendo/cli/design/strip.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json', import.meta.url))('sharp')

test('differently sized devices share an edge after moving and turning their plane', () => {
  const phone = {type:'MOCKUP',frame:{x:50,y:80,width:60,height:130},screenBinding:{assetRef:'asset:recipes'}}
  const other = {type:'MOCKUP',frame:{x:0,y:0,width:40,height:86}}
  const point = (layer,i) => outline(layerBox(layer))[i]
  const close = (a,b) => a.forEach((v,i) => assert(Math.abs(v-b[i]) < 1e-8))
  for (const view of [{}, {rotation:-31,tilt:{rotationX:29,rotationY:-25}}]) {
    const desk = plane({origin:[130,120],...view})
    const left = desk.place(phone,[-30,65])
    const right = desk.place(other,[0,0],[0,0])
    close(point(left,1),point(right,0))
    close(point(right,3),desk.point([0,86]))
    assert.deepEqual(left.screenBinding,phone.screenBinding)
    const card = {...phone,camera:{verticalFovDegrees:25},tilt:{rotationX:21,rotationY:-9}}
    assert.throws(() => desk.place(card,[0,0]), /pin/)
    close(point(pin(card,desk.point([10,0]),[1,1]),2),desk.point([10,0]))
  }
  assert.equal(phone.frame.x,50)
  assert.equal(phone.rotation,undefined)
})

test('copy space follows projected edges across cuts, clipping, gutters and overlaps', () => {
  const scene = spread({width:100,height:200,gutter:4},2)
  const root = (x,w,rotation=0) => ({home:0,layer:{frame:{x,y:60,width:w,height:80},rotation}})
  const block = root(89,30,90)
  const room = (items,band=[99,101]) => scene.openings(items,1,band)
  assert.deepEqual(room([block]),[[144,204]])
  assert.deepEqual(room([block],[15,70]),[[104,204]])
  assert.deepEqual(room([{...block,scope:'home'}]),[[104,204]])
  assert.deepEqual(room([root(170,15),block,root(132,20)]),[[152,170],[185,204]])
  assert.deepEqual(room([root(0,250)]),[])
  assert.throws(() => room([],[140,110]),/band/)
})

test('a rotated corner can cross a cut even when the declared frame stays on one page', () => {
  const canvas = {width:100,height:200,gutter:4}
  const scene = spread(canvas,2)
  const layers = ['panorama','home'].map(scope => ({home:0,scope,layer:{
    id:scope,type:'MOCKUP',frame:{x:42,y:10,width:48,height:140},rotation:-26,
  }}))
  const frames = scene.arrange(layers).map((children,index) => ({index,children}))
  const {joins,roots} = describe({canvas,frames})
  assert.deepEqual(joins[0].spanningRoots,[])
  assert.deepEqual(joins[0].projectedRoots,['panorama'])
  assert.deepEqual(roots.map(r => r.projectedPanels),[[1,2],[1]])
})

test('a single drawing stays in front of a later phone and behind earlier type across a five-panel set', async () => {
  const canvas = { width: 100, height: 200, gutter: 5 }
  const scene = spread(canvas, 5)
  const arc = await svgLayer({ id: 'arc', box: scene.box }, stroke('M20 100Q270 230 500 100', '#64abff', 8))
  const phone = { id: 'phone', type: 'MOCKUP', frame: { x: 403, y: 50, width: 84, height: 180 },
    screenBinding: { assetRef: 'asset:news' } }
  const label = { id: 'type', type: 'GROUP', frame: { x: 78, y: 30, width: 57, height: 30 },
    children: [{ id: 'words', type: 'TEXT', frame: { x: 5, y: 0, width: 52, height: 30 } }] }
  const layers = [{ home: 4, layer: phone }, { home: 1, layer: arc }, { home: 0, layer: label, scope: 'home' }]
  const before = structuredClone(layers)
  const rows = scene.arrange(layers)
  assert.deepEqual(layers, before)
  assert.deepEqual(rows.flat().map(l => l.id), ['type', 'arc', 'phone'])
  assert.deepEqual(rows.flat().map(l => l.extensions.crescreendo.panoramaPaintIndex), [2, 1, 0])
  assert.equal(rows[4][0].frame.x, -17)
  assert.equal(rows[1][0].frame.x, arc.frame.x - 105)
  assert.equal(rows[0][0].children[0].frame.x, 5)
  const { joins } = describe({ canvas, frames: rows.map((children, index) => ({ index, children })) })
  assert.deepEqual(joins.map(j => j.spanningRoots.map(r => r.id)), [['arc'], ['arc'], ['arc'], ['arc', 'phone']])
  assert.throws(() => scene.arrange([...layers, layers[0]]), /place it once/)
  assert.throws(() => scene.arrange([{ home: 5, layer: label }]), /home panel/)
})

test('omit the artwork gutter once and insert only display spacing into the listing preview', async () => {
  const scene = spread({ width: 2, height: 1, gutter: 1 }, 3)
  const row = Buffer.from([10, 20, 255, 30, 40, 255, 50, 60])
  const image = await sharp(row, { raw: { width: 8, height: 1, channels: 1 } }).png().toBuffer()
  const options = { panelWidth: 2, gap: 2 }
  const proof = await proofStrip(scene, image, options)
  const red = async bytes => [...await sharp(bytes).extractChannel(0).raw().toBuffer()]
  assert.deepEqual(await red(proof.joined), [10, 20, 30, 40, 50, 60])
  assert.deepEqual(await red(proof.listing), [10, 20, 24, 24, 30, 40, 24, 24, 50, 60])
  const again = await proofStrip(scene, proof.panels, options)
  assert.deepEqual(again.listing, proof.listing)
  await assert.rejects(proofStrip(scene, proof.panels.slice(1)), /3 individual/)
  await assert.rejects(proofStrip(scene, [image, image, image]), /aspect ratio/)
})

test('one panel needs no join and ten panels keep the same per-panel preview size', async () => {
  for (const count of [1, 10]) {
    const scene = spread({ width: 1320, height: 2868 }, count)
    const wide = await sharp({ create: { width: count * 180, height: 391, channels: 3, background: '#3c117a' } }).png().toBuffer()
    const { joined, listing, panels } = await proofStrip(scene, wide)
    assert.equal(panels.length, count)
    assert.equal((await sharp(joined).metadata()).width, 180 * count)
    assert.equal((await sharp(listing).metadata()).width, 180 * count + 8 * (count - 1))
    if (count === 1) assert.deepEqual(listing, joined)
  }
})
