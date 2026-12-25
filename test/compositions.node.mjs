import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compose, pickPair, readPair, traceChanges } from '../plugins/crescreendo/cli/design/compositions.mjs'
import { layoutFacts, layoutSvg, outline, summary } from '../plugins/crescreendo/cli/design/layout.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json', import.meta.url))('sharp')
const tool = name => fileURLToPath(new URL('../plugins/crescreendo/cli/design/' + name + '.mjs', import.meta.url))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const captures = ['red','blue'].map(hash)
const a = {id:'123', name:'Garden', hashes:captures}
const b = {id:'456', name:'City', hashes:captures.toReversed()}
const first = {id:a.id, fingerprint:hash(a.hashes.join(',')), panels:[
  [['phone',50,8,80,80,-12,'panorama']], [['title',10,80,80,18]],
]}
const second = {id:b.id, fingerprint:hash(b.hashes.join(',')), panels:[
  [['title',5,5,90,30]], [['detail',5,30,90,60]],
]}

test('a pair binds different source geometry to ordered captures and equal output lengths', () => {
  const pick = (ids,maps=[first,second]) => pickPair([a,b],ids,maps)
  assert.throws(()=>pick(['123','123']), /distinct/)
  assert.throws(()=>pick(['123','456:2']), /same number/)
  assert.throws(()=>pick(['123','456:0']), /within/)
  assert.throws(()=>pick(['123','456'],[first,{...second,panels:first.panels}]), /identical boxes/)
  assert.throws(()=>pickPair([a,{...b,hashes:captures}],['123','456'],[first,second]), /No matching/)
  assert.deepEqual(pick(['123:2,1,2','456:1,2,1'])[0].panels.map(p=>p.hash),[captures[1],captures[0],captures[1]])
})

test('a shared layer is placed once and review identifies deliberate reframing and missing bindings', async () => {
  const [source] = pickPair([a,b],['123','456'],[first,second])
  const canvas = {width:1000,height:2000,gutter:20}
  const rows = await compose(source,canvas,async ({role,frame}) =>
    role==='phone' ? {type:'MOCKUP'} : {type:'TEXT',frame:{...frame,x:200}})
  assert.equal(rows.flat().length,2)
  assert.equal(rows[0][0].rotation,-12)
  assert.equal(rows[0][0].extensions.crescreendo.projectionScope,'panorama')
  assert.equal(rows[1][0].extensions.crescreendo.projectionScope,'home')
  assert.equal(rows[1][0].frame.x,200)
  const document = {canvas,frames:rows.map((children,index)=>({children,index}))}
  const {changes} = traceChanges(source,document)
  assert.deepEqual(changes,[['a-2-title-1',[10,80,80,18],[20,80,80,18],2,0]])
  rows[0].length=0
  assert.deepEqual(traceChanges(source,document).changes[0],['a-1-phone-1','unlinked'])
})

test('a traced phone can preserve, change or drop depth without tilting other layers', async () => {
  const traced = pose => pickPair([a,b],['123:1','456:1'],[
    {...first,panels:[[['phone',20,10,60,60,-9,'home',pose]],[]]},second,
  ])[0]
  assert.throws(()=>traced([10,0,80]), /FOV/)
  assert.throws(()=>traced(['10',0]), /phone/)
  const layout = traced([-24,16,35])
  const canvas = {width:100,height:200}
  const phone = {type:'MOCKUP',device:{frameStyle:'mockup'}}
  const [children] = await compose(layout,canvas,()=>[phone,{type:'TEXT'}])
  const doc = {canvas,frames:[{index:0,children}]}
  assert.deepEqual(summary(layoutFacts(doc)).screensXYZFov,[[[-24,16,-9,35]]])
  assert.equal(children[1].tilt,undefined)
  assert.equal(children[1].camera,undefined)
  assert.deepEqual(traceChanges(layout,doc).changes,[])
  children[0].tilt.rotationY=0
  assert.deepEqual(traceChanges(layout,doc).changes[0][5],{before:[-24,16,-9,35],after:[-24,0,-9,35]})
  const [[front]] = await compose(layout,canvas,()=>({...phone,rotation:0,tilt:{rotationX:0,rotationY:0},camera:undefined}))
  assert.equal(front.camera,undefined)
  assert.deepEqual(front.tilt,{rotationX:0,rotationY:0})
  const [[plane]] = await compose(layout,canvas,()=>({type:'MOCKUP',device:{frameStyle:'flat'}}))
  assert.equal(plane.camera,undefined)
  assert.deepEqual(plane.tilt,{rotationX:-24,rotationY:16})
})

test('projection distinguishes a plane from a perspective device and respects home clipping', () => {
  const box = {x:60,y:0,w:100,h:200,angle:0,role:'screen'}
  assert.deepEqual(outline(box),[[60,0],[160,0],[160,200],[60,200]])
  const posed = {...box,tilt:{rotationX:-30,rotationY:0},camera:{verticalFovDegrees:40}}
  const [tl,tr,br,bl] = outline(posed)
  assert(tr[0]-tl[0] > 100 && br[0]-bl[0] < 100)
  const map = scope => layoutSvg({width:100,height:200,gutter:10,
    panels:[{boxes:[{...box,scope}]},{boxes:[]}]},100,5).toString()
  assert.equal(map('home').match(/<polygon/g).length,1)
  assert.match(map('panorama'), /points="-50,0 50,0 50,200 -50,200"/)
})

test('offline maps support a single user choice, two bound renders and optional independent studies', async t => {
  const cwd=await mkdtemp(join(tmpdir(),'crescreendo pair '))
  t.after(()=>rm(cwd,{recursive:true,force:true}))
  const run=(name,...args)=>execFileSync(process.execPath,[tool(name),...args],{cwd,stdio:'pipe',encoding:'utf8'})
  const save=(f,obj)=>writeFile(join(cwd,f),JSON.stringify(obj))
  const bytes=await sharp({create:{width:40,height:80,channels:3,background:'red'}}).png().toBuffer()
  const thumb=await sharp(bytes).webp().toBuffer()
  await mkdir(join(cwd,'create-library'))
  await writeFile(join(cwd,'create-library',hash(thumb)+'.webp'),thumb)
  await save('create-library/index.json',[a,b].map(d=>({...d,hashes:[hash(thumb)]})))
  for(const map of [first,second]){
    const file=map.id+'.json'
    run('compositions','trace',file,map.id)
    const trace=JSON.parse(await readFile(join(cwd,file),'utf8'))
    trace.panels[0]=map.panels[0]
    await save(file,trace)
  }
  run('compositions','pair','pair','123','456','123.json','456.json')
  const layouts=await readPair(join(cwd,'pair'))
  const {width,height}=await sharp(join(cwd,'pair','sources.png')).metadata()
  assert.equal(width,164)
  assert(height>2*328)
  const canvas={width:40,height:80}
  for(const [i,folder] of ['a','b','c'].entries()){
    const children=i===2 ? [] : (await compose(layouts[i],canvas,({role})=>({type:role==='phone'?'MOCKUP':'TEXT'})))[0]
    await mkdir(join(cwd,folder))
    await save(folder+'/snapshot.json',{document:{canvas,frames:[{index:0,children}]}})
    await writeFile(join(cwd,folder,'1.png'),bytes)
  }
  const log=run('review-studies','--pair','pair','review.png','a','b','c')
  assert.match(log,/"source":"123","pages":\[1\],"changes":\[\]/)
  assert.match(log,/"source":"456","pages":\[1\],"changes":\[\]/)
  assert.equal((await sharp(join(cwd,'review.png')).metadata()).format,'png')
  assert.throws(()=>run('review-studies','--pair','pair','partial.png','a'), /each imported layout/)
  run('review-studies','--pair','pair','both.png','a','b')
  await save('create-library/index.json',[{...a,hashes:[hash(thumb)]}])
  run('compositions','single','chosen','123:1','123.json')
  const map=JSON.parse(await readFile(join(cwd,'chosen/a.json'),'utf8'))
  assert.deepEqual(map,layouts[0])
  const single=run('review-studies','--layout','chosen/a.json','one.png','a')
  assert.match(single,/"source":"123","pages":\[1\],"changes":\[\]/)
  const own=run('review-studies','--layout','chosen/a.json','with-free.png','a','c')
  assert.equal(own.split('"source":').length-1,1)
  const sheetHeight=async f=>(await sharp(join(cwd,f)).metadata()).height
  const one=await sheetHeight('one.png')
  assert.equal(await sheetHeight('both.png'),2*one+20)
  assert.equal(await sheetHeight('with-free.png'),one+20+360)
  run('review-studies','--layout','chosen/a.json','plan.png','a/snapshot.json')
  assert.equal((await sharp(join(cwd,'plan.png')).metadata()).width,132+20+132)
})
