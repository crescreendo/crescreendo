import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyRender } from '../plugins/crescreendo/cli/design/verify-render.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json', import.meta.url))('sharp')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function example(t) {
  const root = await mkdtemp(join(tmpdir(), 'crescreendo-render-'))
  t.after(() => rm(root, { recursive:true, force:true }))
  const dir = join(root, 'set')
  await mkdir(dir)
  const save = (file, data) => writeFile(join(dir, file), Buffer.isBuffer(data) ? data : JSON.stringify(data))
  const art = { id:'leaf', type:'VECTOR', frame:{x:14,y:5,width:6,height:7}, rotation:12 }
  const document = { canvas:{width:16,height:32}, frames:[
    {index:0,children:[art]}, {index:1,children:[]},
  ]}
  const revision = {revision:8,documentHash:'b'.repeat(64)}
  const results = []
  for (const [index, background] of ['blue','white'].entries()) {
    const bytes = await sharp({create:{width:16,height:32,channels:3,background}}).png().toBuffer()
    await save((index+1)+'.png', bytes)
    results.push({index,ok:true,sha256:hash(bytes),diagnostics:{
      readiness:{ok:true,issues:[]},captureQuality:{ok:true,issues:[]},
    }})
  }
  await save('snapshot.json', {document,revision})
  return {dir,save,document,revision,results}
}

test('full cloud set uses indices, checks the revision and leaves art direction to the author', async t => {
  const {dir,save,revision,results} = await example(t)
  Object.assign(results[0].diagnostics.readiness, {
    textOverflowCount:0, textOutsideSafeMarginCount:1,
    textMeasurements:[{elementId:'headline',exactTextFontReady:true}],
  })
  results[0].diagnostics.readiness.issues.push({severity:'warning',code:'text-outside-safe-margin'})
  const receipt = {ok:true,status:'succeeded',revision,frames:results.reverse()}
  await save('receipt.json', receipt)
  const report = await verifyRender(dir)
  assert.equal(report.ok, true)
  assert.equal(report.frames[0].textOutsideSafeMarginCount, 1)
  assert.equal(report.frames[0].textOverflowCount, 0)
  assert.equal(report.frames[1].textOverflowCount, null)
  assert.deepEqual(report.frames[0].fonts, [{layer:'headline',exact:true}])
  assert.deepEqual(report.joins, [{panels:[1,2],projectedRoots:['leaf']}])
  assert.match(report.notes.join(), /safe-margin/)
  receipt.revision.revision++
  await save('receipt.json', receipt)
  assert.equal((await verifyRender(dir)).ok, false)
})

test('stale editable layer, duplicate frame, changed PNG and failed typography are actionable', async t => {
  const {dir,save,document,results} = await example(t)
  document.frames[0].children[0].frame.x = 0
  await save('in.json', {document})
  results[1].diagnostics.readiness = {ok:false,textOverflowCount:1,textMeasurements:[{elementId:'title',exactTextFontReady:false}]}
  await save('receipt.json', {results:[...results,results[1]]})
  await save('1.png', Buffer.from('damaged'))
  const report = await verifyRender(dir)
  assert.equal(report.ok, false)
  for (const error of [/in.json/, /duplicate/, /1.png: PNG hash/, /decode/, /2.png: Text overflow/, /title/])
    assert.match(report.errors.join(), error)
})

test('incomplete and stale exports cannot pass as a whole set', async t => {
  const {dir,save,results} = await example(t)
  await save('receipt.json', {results:results.slice(1)})
  await save('3.png', Buffer.alloc(0))
  await writeFile(dir+'.lock', JSON.stringify({'1.png':results[0].sha256}))
  const report = await verifyRender(dir)
  assert.equal(report.preserved, false)
  assert.match(report.errors.join(), /Missing result for 1.png/)
  assert.match(report.errors.join(), /Unexpected export: 3.png/)
})
