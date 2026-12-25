import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import {
  circle, element, group, path, rect, repeat, stroke, svgLayer,
} from '../plugins/crescreendo/cli/design/illustration.mjs'

const sharp = createRequire(new URL('../plugins/crescreendo/cli/package.json', import.meta.url))('sharp')
const box = [-50, -30, 160, 140]

test('fitting keeps the original coordinates, colours and stroke ends in a movable vector', async () => {
  const layer = await svgLayer({ id: 'wave', box },
    group('translate(-10 10)', rect(0, 0, 40, 20, '#1257ef'),
      repeat(3, i => circle(6 + i * 10, 6, 3, '#ffad5c'))),
    stroke('M-10 25H30', '#ffffff', 4))
  assert.equal(layer.type, 'VECTOR')
  assert.deepEqual(layer.frame, { x: -14, y: 8, width: 48, height: 24 })
  assert.equal(layer.viewBox, '-14 8 48 24')
  assert.deepEqual(layer.fills, [])
  const pixels = await sharp(Buffer.from(layer.svg)).ensureAlpha().raw().toBuffer()
  const pixel = (x, y) => {
    const offset = ((y - layer.frame.y) * layer.frame.width + x - layer.frame.x) * 4
    return [...pixels.subarray(offset, offset + 4)]
  }
  assert.deepEqual(pixel(16, 16), [255, 173, 92, 255])
  assert.deepEqual(pixel(-9, 12), [18, 87, 239, 255])
  assert.deepEqual(pixel(30, 25), [255, 255, 255, 255])
  assert.equal(pixel(-14, 10)[3], 0)
})

test('separate foreground and background parts can reuse local paint names', async () => {
  const draw = id => svgLayer({ id, box },
    element('defs', {},
      element('linearGradient', { id: 'ink' },
        element('stop', { offset: '0%', 'stop-color': '#eefaff' }),
        element('stop', { offset: '100%', 'stop-color': '#db55ae' }))),
    path('M0 0H32V10H0Z', 'url(#ink)'))
  const back = await draw('hills'), front = await draw('shore')
  assert.deepEqual(front.frame, { x: -2, y: -2, width: 36, height: 14 })
  const ref = front.svg.match(/id="([^"]+-ink)"/)[1]
  assert.ok(front.svg.includes('url(#' + ref + ')'))
  assert.ok(!back.svg.includes(ref))
})

test('reject empty drawings, unsupported references and vectors beyond the editor limit', async () => {
  const draw = (...parts) => svgLayer({ id: 'sky', box }, ...parts)
  await assert.rejects(draw(circle(900, 900, 2, 'red')), /no visible ink/)
  await assert.rejects(draw(circle(0, 0, 1, 'url(#missing)')), /Missing SVG definition/)
  await assert.rejects(draw(rect(0, 0, 1, 2, 'url(https://example.com)')), /local url/)
  await assert.rejects(draw(element('script', {})), /Expected an illustration element/)
  await assert.rejects(draw(element('clipPath', { id: 'mask' })), /visible outline/)
  await assert.rejects(draw(rect(0, 0, 20, 20, 'red', { 'clip-path': 'url(#mask)' })), /visible outline/)
  await assert.rejects(draw(repeat(500, i => circle(i, 1, 3, '#111111'))), /Split the drawing/)
})
