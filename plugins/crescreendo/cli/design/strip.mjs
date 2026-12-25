// Two views of the same composition. The artwork gutter is omitted from
// exports. The simulated store gap is added afterwards and costs no pixels.
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

export async function proofStrip(scene, source, { panelWidth = 180, gap = 8 } = {}) {
  const { windows, height, width } = scene
  const count = windows.length
  const panel = windows[0].right - windows[0].left
  const panelHeight = Math.round(panelWidth * height / panel)
  const separate = Array.isArray(source)
  if (separate && source.length !== count) throw Error('Supply one wide PNG or ' + count + ' individual exports.')
  if (![panelWidth, panelHeight, gap].every(Number.isSafeInteger) || panelWidth < 1 || panelHeight < 1 || gap < 0) {
    throw Error('Expected positive preview dimensions and a nonnegative pixel gap.')
  }

  async function open(input, span) {
    // sharp-wasm can return a tiny PNG backed by the entire WASM heap.
    // Keep only the encoded bytes and never clone that heap per window.
    const bytes = typeof input === 'string' ? await readFile(input) : Buffer.from(input)
    const meta = await sharp(bytes).metadata()
    if (meta.format !== 'png' || Math.abs(meta.height - height * meta.width / span) > 1) {
      throw Error('Expected a PNG at the aspect ratio of ' + span + ' × ' + height + '. Check the count and crop.')
    }
    return { bytes, meta }
  }

  const wide = separate ? null : await open(source, width)
  const panels = []
  // Round every boundary from the same origin so no sliver is repeated or lost.
  for (const [i, win] of windows.entries()) {
    const { bytes, meta } = wide ?? await open(source[i], panel)
    const left = separate ? 0 : Math.round(win.left * meta.width / width)
    const right = separate ? meta.width : Math.round(win.right * meta.width / width)
    const crop = { left, top: 0, width: right - left, height: meta.height }
    const pixels = await sharp(bytes).extract(crop)
      .resize(panelWidth, panelHeight, { fit: 'fill' }).png().toBuffer()
    panels.push(Buffer.from(pixels))
  }

  async function row(spacing) {
    const create = { width: count * panelWidth + (count - 1) * spacing,
      height: panelHeight, channels: 4, background: '#18181a' }
    const bytes = await sharp({ create }).composite(panels.map((input, i) =>
      ({ input, left: i * (panelWidth + spacing), top: 0 }))).png().toBuffer()
    return Buffer.from(bytes)
  }
  const joined = await row(0)
  const listing = count === 1 || gap === 0 ? joined : await row(gap)
  return { joined, listing, panels }
}
