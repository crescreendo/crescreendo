// An offline contact sheet of specific pixels. The observer chooses the samples and roles.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const [input, output] = process.argv.slice(2)
if (!input || !output?.endsWith('.html')) throw Error('Usage: node palette.mjs measurements.json new.html')
const { values = {}, images } = JSON.parse(readFileSync(input, 'utf8'))
if (!Array.isArray(images) || !images.length) throw Error('Supply at least one image')

function entries(object) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) throw Error('Use named entries')
  return Object.entries(object)
}

const swatches = entries(values)
for (const [label, value] of swatches) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw Error('Expected #RRGGBB for ' + label)
}

const sources = images.map(({ file, label, points = {} }, i) => {
  if (typeof label !== 'string' || !label.trim()) throw Error('Missing image label at index ' + i)
  const png = readFileSync(resolve(dirname(input), file))
  if (png.length < 33 || png.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452') {
    throw Error('Expected PNG for ' + label)
  }
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)]
  const pins = entries(points)
  for (const [name, xy] of pins) {
    if (!Array.isArray(xy) || xy.length !== 2 ||
      !xy.every((n, k) => Number.isInteger(n) && n >= 0 && n < size[k])) {
      throw Error('Expected a pixel inside ' + label + ' for ' + name)
    }
  }
  return { label, size, pins, src: 'data:image/png;base64,' + png.toString('base64') }
})

function show(swatches, sources) {
  const add = (parent, tag, text = '') => {
    const element = document.createElement(tag)
    element.textContent = text
    parent.append(element)
    return element
  }
  const context = document.createElement('canvas').getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })
  context.canvas.width = context.canvas.height = 1
  const status = document.querySelector('output')
  let anchor
  const luminance = hex => hex.slice(1).match(/../g).reduce((sum, byte, i) => {
    const x = parseInt(byte, 16) / 255
    const linear = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    return sum + [0.2126, 0.7152, 0.0722][i] * linear
  }, 0)

  function refresh() {
    for (const button of document.querySelectorAll('button[data-colour]')) {
      button.setAttribute('aria-pressed', String(button === anchor))
      const ratio = button.querySelector('small')
      ratio.textContent = ''
      if (anchor && button !== anchor) {
        const a = luminance(anchor.dataset.colour) + 0.05, b = luminance(button.dataset.colour) + 0.05
        ratio.textContent = (Math.max(a, b) / Math.min(a, b)).toFixed(2) + '∶1'
      }
    }
    status.textContent = anchor ? 'Compared with ' + anchor.title : 'Select a swatch to compare two opaque sRGB colours.'
  }

  function chip(parent, name, hex, source) {
    const button = add(parent, 'button')
    button.title = source + ' · ' + name + ' ' + hex
    add(button, 'i').style.background = hex
    add(button, 'span', name)
    add(button, 'code', hex)
    add(button, 'small')
    if (hex.length !== 7) {
      button.disabled = true
      return
    }
    button.dataset.colour = hex
    button.onclick = () => {
      anchor = anchor === button ? undefined : button
      refresh()
    }
  }

  const values = document.querySelector('aside')
  for (const [name, hex] of swatches) chip(values, name, hex.toUpperCase(), 'Supplied')
  values.hidden = !swatches.length
  const grid = document.querySelector('main')
  for (const { label, pins, size: [width, height], src } of sources) {
    const card = add(grid, 'section')
    add(card, 'h2', label)
    const holder = add(card, 'div')
    const img = add(holder, 'img')
    img.alt = label
    const controls = add(card, 'form')
    const fields = [width, height].map((limit, i) => {
      const field = add(add(controls, 'label', i ? 'y ' : 'x '), 'input')
      Object.assign(field, { type: 'number', required: true, min: 0, max: limit - 1, value: 0 })
      return field
    })
    const submit = add(controls, 'button', 'Read')
    submit.disabled = true
    const probe = add(card, 'article')
    function sample(parent, name, x, y) {
      context.clearRect(0, 0, 1, 1)
      context.drawImage(img, x, y, 1, 1, 0, 0, 1, 1)
      const rgba = context.getImageData(0, 0, 1, 1).data
      const hex = Array.from(rgba.slice(0, rgba[3] === 255 ? 3 : 4), b => b.toString(16).padStart(2, '0')).join('')
      chip(parent, name + ' (' + x + ', ' + y + ')', '#' + hex.toUpperCase(), label)
    }
    const fail = () => add(card, 'strong', 'Cannot read this PNG. Check the file and dimensions.')
    img.onerror = fail
    img.onload = () => {
      if (img.naturalWidth !== width || img.naturalHeight !== height) return fail()
      for (const [name, [x, y]] of pins) sample(card, name, x, y)
      controls.onsubmit = event => {
        event.preventDefault()
        if (anchor && probe.contains(anchor)) anchor = undefined
        probe.replaceChildren()
        sample(probe, 'Probe', ...fields.map(f => f.valueAsNumber))
        refresh()
      }
      img.onclick = event => {
        const rect = img.getBoundingClientRect()
        fields[0].value = Math.min(width - 1, Math.floor((event.clientX - rect.left) * width / rect.width))
        fields[1].value = Math.min(height - 1, Math.floor((event.clientY - rect.top) * height / rect.height))
        controls.requestSubmit()
      }
      submit.disabled = false
      refresh()
    }
    img.src = src
  }
  refresh()
}

const json = value => JSON.stringify(value).replaceAll('<', '\\u003c')
const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<title>Palette · Source pixels</title>
<style>
*{box-sizing:border-box}
body{margin:auto;padding:16px;max-width:1460px;background:#f2f3f5;color:#17202e;font:15px/1.45 system-ui;overflow-wrap:anywhere}
h1,h2,p{margin:0 0 8px}h2{font-size:17px}
main,aside{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
aside[hidden]{display:none}aside{margin-bottom:16px}
output{display:block;position:sticky;top:0;background:#1d2c42;color:white;padding:10px;margin:12px 0;z-index:1}
section{background:white;border-radius:12px;padding:14px}
div{height:296px;display:grid;place-items:center;background:#e7e9ec;border-radius:5px}
img{display:block;max-width:100%;max-height:284px;cursor:crosshair}
form,button{display:flex;align-items:center;gap:6px}
form{margin:10px 0;flex-wrap:wrap}input{width:69px;padding:5px}
button{border:1px solid #c4cbd4;background:white;color:inherit;cursor:pointer;padding:7px;border-radius:6px;text-align:left}
button:disabled{cursor:default;color:#525969}
button[aria-pressed=true]{box-shadow:inset 0 0 0 2px #1e4bc8}
button:focus-visible{outline:3px solid #1e4bc8}
button:has(i){width:100%;margin:4px 0}
i{flex:none;width:22px;height:22px;border-radius:5px;border:1px solid #0002}
code{margin-left:auto}small{color:#3f536c;white-space:nowrap}
</style>
<h1>Source pixels</h1>
<p>Supplied colours appear first. Tap a picture or enter an original pixel. Values with alpha include the final byte.
Ratios compare two opaque samples only. Check the lettering and surrounding image at listing size.</p>
<output aria-live="polite"></output><aside></aside><main></main>
<script>(${show.toString()})(${json(swatches)},${json(sources)})</script></html>`
writeFileSync(output, page, { flag: 'wx', mode: 0o600 })
