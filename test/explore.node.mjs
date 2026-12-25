import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createStudio, framePoint, poseDevice, text} from '../plugins/crescreendo/cli/design/studio.mjs'

const icon=readFileSync(new URL('../plugins/crescreendo/.claude-plugin/icon.png',import.meta.url))
const make=()=>createStudio({canvas:{width:300,height:640,gutter:10},count:2,
  images:{a:icon,b:icon,art:{bytes:icon,kind:'brand'}},fonts:[{id:'face',family:'Test',weight:400,bytes:icon}]})
const background=['#111111','#222222']
const title=id=>text(id,'Title',{color:'#fff',width:210,height:60,at:[0,0],style:{fontFamily:'Test',fontSize:45}})
const focus=[4,4,20,18]

test('contact sheets retain sources, register supplied regions first and keep all suggestions inside the input',async()=>{
  const s=await make()
  const {sources,sheets}=await s.discover({regions:{a:[focus]}})
  assert.deepEqual(sources.map(x=>x.key),['a','b','art'])
  assert.deepEqual(sources[0].details[0],{key:'a',rect:focus,supplied:true})
  assert(sheets[0].subarray(1,4).toString()==='PNG')
  for(const {details,size:[w,h],palette} of sources){
    assert(details.length>0 && palette.length>0)
    for(const {rect:[x,y,a,b]} of details) assert(x>=0&&y>=0&&a>0&&b>0&&x+a<=w&&y+b<=h)
  }
  await assert.rejects(s.discover({regions:{a:[[5,1,30000,10]]}}),/pixel rectangles/)
})

test('exploration partitions all editable studies by geometry and preserves sources and type across views',async()=>{
  const s=await make()
  const panels=[{key:'a',focus,title:title('one')},{key:'b',focus,title:title('two')}]
  const input={panels,background,samples:18,limit:4,seed:5}
  const {views,groups}=await s.explore(input)
  assert.equal(views.length,4)
  assert.equal(new Set(groups.flat()).size,18)
  assert(views.every((v,i)=>groups[i].includes(v)))
  const all=groups.flat()
  assert(all.some(v=>v.layers.get('subject-1').type==='IMAGE'))
  assert(all.some(v=>v.layers.get('subject-1').camera && v.layers.get('subject-1').tilt.rotationX))
  assert.deepEqual(new Set(all.flatMap(v=>v.facts.order)),new Set(['screen first','text first']))
  assert.deepEqual((await s.explore(input)).views.map(v=>v.facts),views.map(v=>v.facts))
  for(const v of all) {
    const picked=s.select(v)
    assert.deepEqual(picked.screenshots,['a','b'])
    assert.deepEqual(picked.fonts,['face'])
    assert.equal(picked.document.frames[1].children.at(-1).frame.y,v.layers.get('two').frame.y)
  }
  await assert.rejects(s.explore({panels:[{key:'a',modes:['zoom']},panels[1]],background}),/focus/)
  await assert.rejects(s.explore({panels:[{key:'a',focus:[1,2,3,99999]},panels[1]],background}),/focus/)
})

test('joined zooms align across a cut, linked art follows a new pose and the original view remains selectable',async()=>{
  const s=await make()
  const art=s.screen('accent','art',{surface:'image',width:60,at:[0,0]})
  const panels=[{key:'a',focus,modes:['zoom'],joinNext:true,art:[art],scope:'panorama'},
    {key:'b',focus:[6,8,22,16],modes:['zoom'],companion:'a'}]
  const {views:[v]}=await s.explore({panels,background,samples:2})
  const picked=s.select(v)
  const layer=id=>v.layers.get(id)
  assert(Math.abs(framePoint(layer('subject-1-zoom'))[1]-framePoint(layer('subject-2-zoom'))[1])<.001)
  assert.equal(picked.document.frames[0].children[0].extensions.crescreendo.projectionScope,'panorama')
  assert.equal(picked.document.frames[1].children[0].screenBinding.appImageIndex,0)
  const b=await s.vary(v,{replace:{'subject-1':poseDevice(layer('subject-1'),{width:150,at:[75,170]})}})
  assert.notDeepEqual(layer('accent').frame,b.layers.get('accent').frame)
  assert.equal(b.layers.get('subject-1-zoom').presentation.sourceLayerId,'subject-1')
  assert.deepEqual(s.select(v),picked)
})

test('attached artwork moves as drawn, including different scales, rotations and intentional overlaps',async()=>{
  const s=await make()
  const art=[[86,110,30,12],[108,257,40,0],[108,257,15,-20],[75,503,41,7]]
    .map(([x,y,width,angle],i)=>s.screen('piece-'+i,'art',{surface:'image',at:[x,y],width,angles:[0,0,angle]}))
  const panels=[{key:'a',art,focus},{key:'b'}]
  const {views,groups}=await s.explore({panels,background,samples:12})
  const moved=await s.vary(views[0],{replace:{
    'subject-1':s.screen('subject-1','a',{width:135,at:[152,280],angles:[8,-18,2]})
  }})
  for (const view of [...groups.flat(),moved]) {
    const layers=s.select(view).document.frames[0].children.slice(-art.length)
    const {x,y}=layers[0].frame
    for (const [i,layer] of layers.entries()) {
      const source=art[i]
      assert.equal(layer.id,source.id)
      assert.equal(layer.frame.width,source.frame.width)
      assert.equal(layer.rotation,source.rotation)
      for (const uv of [[0,0],[0,1],[1,0],[1,1]]) {
        const [cx,cy]=framePoint(layer,uv)
        assert.ok(cx>0 && cx<300 && cy>0 && cy<640)
      }
      assert.ok(Math.abs(layer.frame.x-x-(source.frame.x-art[0].frame.x))<1e-6)
      assert.ok(Math.abs(layer.frame.y-y-(source.frame.y-art[0].frame.y))<1e-6)
    }
  }
})
