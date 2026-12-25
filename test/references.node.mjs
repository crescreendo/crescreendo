import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { find, sheet } from '../plugins/crescreendo/cli/design/references.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json', import.meta.url))('sharp')
const cli = fileURLToPath(new URL('../plugins/crescreendo/cli/design/references.mjs', import.meta.url))
const sample = { id: '123', name: 'Garden', idea: 'Watercolour', elements: [{ text: 'Flowers spill across panels', slides: [1, 2] }] }

test('review one sketch offline, discover revisions or compare explicitly ordered inputs at the original scale', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'crescreendo studies '))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const helper = fileURLToPath(new URL('../plugins/crescreendo/cli/design/review-studies.mjs', import.meta.url))
  const run = (...args) => execFileSync(process.execPath, [helper, ...args], { cwd, stdio: 'pipe' })
  const height = async file => (await sharp(join(cwd, file)).metadata()).height
  assert.throws(() => run('empty.png'), /No sketch listing previews/)
  const colors = ['red', 'lime', 'blue']
  const files = ['sketch-listing.png', 'sketch-2-listing.png', 'sketch-10-listing.png']
  for (const [i, file] of files.entries()) {
    await sharp({ create: { width: 40, height: 20, channels: 3, background: colors[i] } }).png().toFile(join(cwd, file))
    if (i === 0) {
      run('first.png')
      assert.equal(await height('first.png'), 20)
    }
  }
  run('studies.png')
  const { data, info } = await sharp(join(cwd, 'studies.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  assert(info.width > 40)
  for (const [i, y] of [0, Math.floor(info.height / 2), info.height - 1].entries()) {
    const offset = (y * info.width + 39) * 3
    assert.deepEqual(Array.from(data.subarray(offset, offset + 3)), colors.map((_, c) => c === i ? 255 : 0))
  }
  const sample = (Math.floor(info.height / 2) * info.width + info.width - 1) * 3
  assert.equal(data[sample], data[sample + 1])
  assert.equal(data[sample], data[sample + 2])
  run('selected.png', files[2], files[0])
  assert.equal(await height('selected.png'), 60)
  const first = await sharp(join(cwd, 'selected.png')).extract({left:0,top:0,width:1,height:1}).removeAlpha().raw().toBuffer()
  assert.deepEqual(Array.from(first), [0,0,255])
  run('longer.png', ...files, files[0])
  assert.equal(await height('longer.png'), 140)
  assert.throws(() => run('studies.png'), /EEXIST/)
  assert.throws(() => run('bad.png', files[0], 'studies.png'), /same preview size/)
})

test('compare plans and real renders by home slide, without counting hidden layers or internal group coordinates', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'crescreendo layouts '))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const helper = fileURLToPath(new URL('../plugins/crescreendo/cli/design/review-studies.mjs', import.meta.url))
  const run = (...args) => execFileSync(process.execPath, [helper, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' })
  const layer = (type, y, extra) => ({ type, frame: { x: 10, y, width: 80, height: 50 }, ...extra })
  const list = ['a', 'b', 'c']
  for (const [i, dir] of list.entries()) {
    const frame = { index: 0, fills: [{ type: 'SOLID', color: '#ff3322' }], children: [
      layer('TEXT', -50, { visible: false }), layer('TEXT', 0, { opacity: 0 }),
      layer('TEXT', i === 2 ? 130 : 10), layer('GROUP', 130, { children: [layer('TEXT', 0)] }),
      i === 0 ? layer('MOCKUP', 70) : layer('IMAGE', 70, { assetKind: 'screenshot' }),
    ] }
    await mkdir(join(cwd, dir))
    await writeFile(join(cwd, dir, 'snapshot.json'), JSON.stringify({ document: { canvas: { width: 100, height: 200 }, frames: [frame] } }))
    await sharp({ create: { width: 100, height: 200, channels: 3, background: 'blue' } }).png().toFile(join(cwd, dir, '1.png'))
  }
  const plan = run('plan.png', ...list.map(dir => join(dir, 'snapshot.json')))
  assert.match(plan, /"text first":2,"screen first":1/)
  const renders = run('renders.png', ...list)
  assert.match(renders, /"textTopPercent":\[65\]/)
  assert.match(renders, /"text first":2,"screen first":1/)
  const pixel = async (x,y) => Array.from(await sharp(join(cwd, 'renders.png'))
    .extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer())
  assert.deepEqual(await pixel(90, 120), [0, 0, 255])
  const [r, g] = await pixel(240, 120)
  assert(r > g)
  assert.deepEqual(await pixel(240, 268), [255, 51, 34])
})

test('search finds the composition in another category and identifies the relevant slides', () => {
  const decks = [{ ...sample, id: '456', name: 'Flowers', elements: [] }, sample]
  const hits = find(decks, 'flowers across panel')
  assert.equal(hits[0].deck.id, sample.id)
  assert.deepEqual(hits[0].evidence[0].slides, [1, 2])
  assert.deepEqual(find(decks, 'unrelated'), [])
})

test('the offline comparison preserves the slide order and places the local images first at matching scale', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'crescreendo references '))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const local = join(cwd, 'create-library')
  await mkdir(local)
  const hashes = []
  for (const background of ['red', 'blue']) {
    const data = await sharp({ create: { width: 100, height: 200, channels: 3, background } }).webp({ lossless: true }).toBuffer()
    const hash = createHash('sha256').update(data).digest('hex')
    hashes.push(hash)
    await writeFile(join(local, hash + '.webp'), data)
  }
  await writeFile(join(local, 'index.json'), JSON.stringify([{ ...sample, hashes }]))
  const own = await sharp({ create: { width: 50, height: 100, channels: 3, background: 'white' } }).png().toBuffer()
  await writeFile(join(cwd, 'own.png'), own)
  const run = file => execFileSync(process.execPath, [cli, 'view', file, '123', '--with', 'own.png'], { cwd, stdio: 'pipe' })
  run('rows.png')
  const { data, info } = await sharp(join(cwd, 'rows.png')).raw().toBuffer({ resolveWithObject: true })
  const pixel = (x, y) => Array.from(data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3))
  assert.deepEqual(pixel(140, 290), [255, 255, 255])
  assert.deepEqual(pixel(140, info.height - 1), [255, 0, 0])
  assert.deepEqual(pixel(info.width - 1, info.height - 1), [0, 0, 255])
  assert.throws(() => run('rows.png'), /EEXIST/)
  await writeFile(join(local, hashes[0] + '.webp'), own)
  assert.throws(() => run('bad.png'), /capture changed/)
})

test('online comparisons request only content-addressed Create thumbnails', async t => {
  const bytes = await sharp({ create: { width: 10, height: 20, channels: 3, background: 'black' } }).webp().toBuffer()
  const hash = createHash('sha256').update(bytes).digest('hex')
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(Buffer.from(bytes)))
  await sheet([{ hashes: [hash] }], [], true)
  await assert.rejects(sheet([{ hashes: ['../other'] }], [], true), /Invalid reference hash/)
  assert.deepEqual(request.mock.calls.map(call => call.arguments[0]), ['https://assets.crescreendo.com/references/' + hash + '.webp'])
})
