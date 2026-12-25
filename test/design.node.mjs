import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const plugin = fileURLToPath(new URL('../plugins/crescreendo/', import.meta.url))
const tool = (name, ...args) => execFileSync(process.execPath,
  [join(plugin, 'cli/design', name + '.mjs'), ...args], { encoding: 'utf8' })

test('match app artwork to sheet cells and keep source-only leads when a thumbnail is unavailable', t => {
  const dir = mkdtempSync(join(tmpdir(), 'crescreendo assets '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const app = join(dir, 'App'), dest = join(dir, 'work', 'review')
  const catalog = join('Assets.xcassets', 'AppIcon.appiconset')
  mkdirSync(join(app, catalog), { recursive: true })
  mkdirSync(join(app, 'Pods'))
  const icon = readFileSync(join(plugin, '.claude-plugin/icon.png'))
  writeFileSync(join(app, 'Pods', 'other.png'), icon)
  writeFileSync(join(app, catalog, 'Broken.png'), 'not an image')
  writeFileSync(join(app, catalog, 'Dark Icon.png'), icon)
  writeFileSync(join(app, 'Logo.svg'), '<svg/>')
  const result = JSON.parse(tool('app-assets', app, dest))
  const entries = JSON.parse(readFileSync(result.index))
  assert.equal(entries.length, 3)
  assert.ok(entries.find(item => item.file === join(catalog, 'Broken.png')).previewUnavailable)
  assert.equal(entries.find(item => item.file === 'Logo.svg').sheet, undefined)
  const tile = entries.find(item => item.file === join(catalog, 'Dark Icon.png'))
  assert.deepEqual([tile.sheet, tile.row, tile.column], ['sheet-1.png', 1, 1])
  assert.equal(readFileSync(join(dest, tile.sheet)).toString('hex', 0, 8), '89504e470d0a1a0a')
})

test('compare crops, level a device and hide an accent without changing the original', t => {
  const dir = mkdtempSync(join(tmpdir(), 'crescreendo design '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const document = join(dir, 'original.json')
  const size = join(dir, 'sizes.json')
  const layer = { id: 'screen', type: 'IMAGE', scaleMode: 'FILL', assetRef: 'asset:a',
    frame: { x: 0, y: 0, width: 100, height: 100 }, rotation: -7 }
  const original = { canvas: { width: 100, height: 200 }, frames: [
    { index: 0, children: [layer] },
    { index: 1, children: [{ ...layer, id: 'detail' }] },
  ] }
  writeFileSync(document, JSON.stringify(original))
  writeFileSync(size, JSON.stringify({ sources: { a: [100, 200] } }))
  const audit = JSON.parse(tool('inspect', document, size))
  assert.deepEqual(audit.crops[0].sourceRect, [0, 50, 100, 100])
  assert.deepEqual(audit.repeats['asset:a'].map(item => item.id), ['screen', 'detail'])
  const flat = JSON.parse(tool('spread', document, '--level', 'screen'))
  assert.deepEqual(flat.frames[0].children[0], { ...layer, rotation: 0 })
  assert.deepEqual(flat.frames[1], original.frames[1])
  const hidden = JSON.parse(tool('spread', document, '--hide', 'detail'))
  assert.equal(hidden.frames[1].children[0].visible, false)
  assert.deepEqual(JSON.parse(readFileSync(document)), original)
})

test('find shared layout across different content without conflating local boxes or hidden layers', t => {
  const dir = mkdtempSync(join(tmpdir(), 'crescreendo boxes '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'set.json')
  const frame = { x: 10, y: 20, width: 80, height: 40 }
  const title = (id, characters) => ({ type: 'TEXT', id, characters, frame })
  const card = (id, x, assetRef) => ({ type: 'GROUP', id, frame: { ...frame, x }, children: [
    { type: 'IMAGE', id: id + '-screen', frame, assetRef },
  ] })
  const document = { frames: [
    { children: [title('a', 'Open'), card('one', 20, 'first'), card('duplicate', 20, 'second')] },
    { children: [title('b', 'Done'), card('two', 21, 'third'), { ...card('unused', 20, 'fourth'), visible: false }] },
    { children: [{ ...title('hidden', 'More'), opacity: 0 }, card('three', 21, 'fifth')] },
  ] }
  writeFileSync(file, JSON.stringify({ document }))
  const { sharedBoxes, repeats } = JSON.parse(tool('inspect', file))
  assert.deepEqual(repeats, {})
  assert.deepEqual(sharedBoxes.map(({ type, layers }) => [type, layers.map(l => [l.slide, l.id])]), [
    ['TEXT', [[1, 'a'], [2, 'b']]],
    ['GROUP', [[2, 'two'], [3, 'three']]],
    ['IMAGE', [[2, 'two-screen'], [3, 'three-screen']]],
  ])
})

test('study a shared scene and compare local PNGs without installing dependencies', t => {
  const dir = mkdtempSync(join(tmpdir(), 'crescreendo preview '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const png = join(plugin, 'assets/logo.png')
  const input = join(dir, 'input.json')
  const html = name => join(dir, name + '.html')
  writeFileSync(input, JSON.stringify({ canvas: { width: 100, height: 200 },
    details: [10, 40].map(x => ({ file: png, name: 'Region', copy: 'Detail', rect: [x, 10, 10, 10] })),
    studies: [{ name: 'Across', type: [[4, 20, 10], [4, 20, 10]], via: [[50, 100], [150, 100]] }] }))
  const result = JSON.parse(tool('studies', input, html('pair')))
  assert.equal(result.results[0].poses.length, 1)
  writeFileSync(input, JSON.stringify({ images: [{ file: png, label: 'Source', points: { sample: [2, 2] } }] }))
  tool('palette', input, html('sample'))
  tool('compare', html('compare'), '--first-look', '112', png, '--against', png, png)
  for (const name of ['pair', 'sample', 'compare']) {
    const content = readFileSync(html(name), 'utf8')
    assert.ok(content.includes(readFileSync(png).toString('base64')))
    assert.ok(!content.includes(png))
  }
})

test('inspect follows the current zoom binding across slides and measures its centre crop', t => {
  const dir = mkdtempSync(join(tmpdir(), 'crescreendo details '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const doc = join(dir,'doc.json'), sizes = join(dir,'size.json')
  const frame = {x:0,y:0,width:100,height:100}
  const zoom = { id:'focus',type:'IMAGE',assetRef:'asset:old',frame,
    presentation:{kind:'linkedMagnifier',sourceLayerId:'device',sourceRect:{x:10,y:20,width:80,height:10}} }
  const device = { id:'device',type:'MOCKUP',frame,device:{frameStyle:'mockup'},screenBinding:{assetRef:'asset:new'} }
  writeFileSync(doc,JSON.stringify({frames:[{children:[zoom]},{children:[device]}]}))
  writeFileSync(sizes,JSON.stringify({sources:{new:[100,200]},subjects:{focus:[37,40,13,20]}}))
  const result = JSON.parse(tool('inspect',doc,sizes)).crops[0]
  assert.equal(result.asset,'new')
  assert.deepEqual(result.sourceRect,[40,40,20,20])
  assert.equal(result.gaps.left,-3)
})
