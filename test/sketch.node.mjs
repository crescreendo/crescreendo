import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createStudio,framePoint} from '../plugins/crescreendo/cli/design/studio.mjs'

const image = readFileSync(new URL('../plugins/crescreendo/.claude-plugin/icon.png',import.meta.url))
const make = ()=>createStudio({canvas:{width:240,height:510,gutter:10},count:2,
  images:{one:image,two:image,art:{kind:'brand',bytes:image}},
  fonts:[400,700].map(weight=>({id:'f'+weight,family:'Test',weight,bytes:image}))})
const background='#118855', rect=[4,5,22,12]
const close = (a,b)=>a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<1e-7))

test('reuse one board region loose and linked, pin artwork across paint order and switch camera',async()=>{
  const s=await make()
  const {parts}=await s.discover({regions:{one:[rect]}})
  const first=await s.sketch({background,parts,items:[
    {id:'spot',shape:'ellipse',color:'#ff9900',width:150,at:[120,250]},
    {id:'feature',use:'1.1',at:[120,250],width:180},
  ]})
  const saved=s.select(first)
  assert.deepEqual(saved.images,['one'])
  assert.deepEqual(first.layers.get('feature'),s.screen('feature','one',{surface:'image',crop:rect,at:[120,250],width:180}))
  const group={camera:{origin:[240,200],focal:1200},items:[
    {id:'device',use:'1',at:[-80,0,10],width:150,home:0,angles:[15,-14,6]},
    {id:'other',use:'2',at:[100,0,-90],width:130,home:1},
  ]}
  const second=await s.sketch({base:first,items:([spot,feature])=>[
    {...spot,at:{on:'feature',uv:[1,0]}}, group,
    {id:'feature',use:feature.use,zoom:'device',width:150,offset:[40,50]},
    {...feature,id:'card',at:[375,400],scope:'home'},
    {id:'star',use:'art',width:50,at:{on:'device',pixel:[15,8]}},
  ]})
  assert.equal(second.cameras[0].measurements.length,2)
  const third=await s.sketch({base:second,items:items=>{
    items[1].camera.turn=[12,3,7]
    return items
  }})
  for(const v of [second,third]) {
    const get=id=>v.layers.get(id)
    close(framePoint(get('spot')),s.mark(get('feature'),[1,0],get('device')))
    close(framePoint(get('star')),s.pixel(get('device'),[15,8]))
    const selected=s.select(v)
    const card=selected.document.frames[1].children.find(l=>l.id==='card')
    assert.equal(card.frame.x,35)
    assert.equal(card.presentation,undefined)
    assert.equal(card.extensions.crescreendo.projectionScope,'home')
    assert.deepEqual(selected.screenshots,['one','two'])
    assert.equal(selected.document.frames.flatMap(f=>f.children).find(l=>l.id==='feature').presentation.sourceLayerId,'device')
  }
  assert.deepEqual(s.select(first),saved)
  assert.notDeepEqual(second.layers.get('spot').frame,third.layers.get('spot').frame)
  assert.deepEqual(second.layers.get('card'),third.layers.get('card'))
  assert.equal(s.compare(first,second).parts,true)
  assert.equal(s.compare(second,third).geometry,true)
  await assert.rejects(s.sketch({base:second,parts:{'1.1':{key:'two',rect}}}),/source image/)
  await assert.rejects(s.sketch({base:second,items:items=>items.filter(i=>!i.camera)}),/Unknown root/)
})

test('separate type, placement, surface and cuts in the same review across APIs',async()=>{
  const s=await make()
  const title={id:'caption',text:'A story',width:180,at:[110,50]}
  const device={id:'phone',use:'one',home:0,at:[205,240],width:140}
  const a=await s.sketch({type:{fontFamily:'Test',fontSize:28,color:'#111111'},background,items:[title,device]})
  const style=await s.sketch({base:a,type:{fontWeight:700},background:'#ff9999'})
  assert.deepEqual(s.compare(a,style),{parts:false,links:false,geometry:false,sources:[],surfaces:[],notes:['Same layout','Type or styling']})
  const moved=await s.sketch({base:a,items:[title,{...device,at:[214,250]}]})
  assert.deepEqual(s.compare(a,moved).notes,['Placement or camera'])
  const cut=await s.vary(a,{replace:{phone:{home:0,scope:'home',layer:a.layers.get('phone')}}})
  assert.equal(s.compare(a,cut).links,true)
  assert.deepEqual(s.inspect(cut,[260,240]).stack,[])
  assert.deepEqual(s.inspect(a,[260,240]).stack,['phone'])
  const b=await s.sketch({base:a,items:[title,{...device,surface:'image'}]})
  assert.equal(s.compare(a,b).parts,true)
  assert.deepEqual(s.compare(a,b).sources,[])
  assert.deepEqual(s.compare(a,b).surfaces,[1])
  const swap=await s.sketch({base:a,items:[title,{...device,use:'two'}]})
  assert.deepEqual(s.compare(a,swap).sources,[1])
  assert.deepEqual(s.compare(a,swap).surfaces,[])
  const html=await s.review([a,style,moved,cut,b])
  assert.match(html,/Same layout · Type or styling/)
  assert.equal(html.split('url(data:image/png;base64,').length,2)
  assert.doesNotMatch(html,/var\(--image/)
})

test('a saved direction survives a fresh Studio with its links, fonts and explicit regions intact',async()=>{
  const s=await make()
  const one=await s.sketch({background,name:'Coast',type:{fontFamily:'Test',fontSize:18,color:'#112233'},
    parts:{'2.4':{key:'one',rect}},items:[
      {camera:{origin:[240,200],focal:1200},items:[{id:'body',home:0,use:'one',width:120,at:[-90,10,0],angles:[14,-24,7]}]},
      {id:'detail',use:'2.4',zoom:'body',width:86,offset:[0,20]},
      {id:'label',text:'Tide',width:87,at:{on:'detail',uv:[0,0]}},
    ]})
  const record=JSON.parse(JSON.stringify(s.checkpoint(one,{keep:'Keep the linked detail'})))
  assert.equal(record.keep,'Keep the linked detail')
  const next=await make()
  const restored=await next.resume(record)
  assert.deepEqual(next.select(restored),s.select(one))
  const revision=await next.sketch({base:restored,items:items=>{
    items[0].items[0].at[0]+=50
    return items
  }})
  assert.notDeepEqual(restored.layers.get('label').frame,revision.layers.get('label').frame)
  assert.deepEqual(next.select(restored),s.select(one))
  const changed=await createStudio({canvas:{width:240,height:510,gutter:10},count:2,images:{one:image},
    fonts:[{id:'f400',family:'Test',weight:400,bytes:image.subarray(1)}]})
  await assert.rejects(changed.resume(record),/resources changed/)
})

test('builder checkpoints require trusted source code and check the rebuilt result',async()=>{
  const build=(s,x=70)=>s.study({background,entries:[
    {home:0,id:'one',make:()=>s.screen('one','one',{at:[x,110],width:100})},
  ]})
  const first=await make(), other=await make()
  const record=first.checkpoint(await build(first))
  await assert.rejects(other.resume(record),/original build/)
  await assert.rejects(other.resume(record,s=>build(s,80)),/changed/)
  assert.deepEqual(other.select(await other.resume(record,build)),first.select(await build(first)))
})

test('shared previews isolate a range at the original cut without diagnostics', async()=>{
  const s=await make()
  const view=await s.sketch({background,items:[{id:'phone',home:0,use:'one',width:180,at:[240,200]}]})
  const html=await s.review([view,view],{analysis:false,range:[1,1]})
  assert.equal(html.match(/<article /g).length,2)
  assert.match(html,/translateX\(-250px\)/)
  assert.doesNotMatch(html,/<aside|<header/)
  await assert.rejects(s.review([view],{analysis:false,range:[0,2]}),/range/)
})
