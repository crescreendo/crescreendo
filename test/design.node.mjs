import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const plugin = fileURLToPath(new URL('../plugins/crescreendo/', import.meta.url))
const tool = (name, ...args) => execFileSync(process.execPath,
  [join(plugin, 'cli/design', name + '.mjs'), ...args], { encoding: 'utf8' })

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
