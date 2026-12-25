// Look up composition ideas locally. Only the public index and selected WebPs
// are requested online. A project, query, image or local path never leaves the machine.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

function words(text) {
  return new Set(text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]+/gu)?.map(word => word.replace(/([^s])s$/, '$1')) ?? [])
}

// Weight terms that distinguish sets. Keep the matching observations and slide
// numbers so a designer can tell a visual match from an app-name match.
export function find(decks, query) {
  const terms = [...words(query)]
  const rows = decks.map(deck => {
    const parts = [{ text: deck.name }, { text: deck.idea }, ...deck.elements].map(part => {
      const tokens = words(part.text)
      return { part, hits: terms.filter(term => tokens.has(term)) }
    })
    return { deck, parts, hits: new Set(parts.flatMap(row => row.hits)) }
  }).filter(row => row.hits.size)
  const weight = new Map(terms.map(term => [term, Math.log((1 + decks.length) / (1 + rows.filter(row => row.hits.has(term)).length)) + 1]))
  const score = hits => [...hits].reduce((sum, term) => sum + weight.get(term), 0)
  return rows.map(({ deck, parts, hits }) => {
    const matches = parts.filter(row => row.hits.length).sort((a, b) => score(b.hits) - score(a.hits))
    const exact = deck.name.toLowerCase() === query.toLowerCase()
    return { deck, exact, rank: score(hits) + score(matches[0].hits) / 2,
      evidence: matches.filter(row => row.part.slides).slice(0, 2).map(row => row.part) }
  }).sort((a, b) => Number(b.exact) - Number(a.exact) || b.rank - a.rank)
}

async function download(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error('Create returned HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

async function thumbnail(hash, online) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid reference hash')
  const bytes = online
    ? await download('https://assets.crescreendo.com/references/' + hash + '.webp')
    : await readFile('create-library/' + hash + '.webp')
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('Reference capture changed')
  return bytes
}

// Each row is the complete set in store order. Preserve the crop and match
// widths even when the app and the reference have different screen shapes.
export async function sheet(decks, own, online = false) {
  const width = 164, gap = 6, tiles = []
  let top = 0, right = 0
  const rows = decks.map(deck => deck.hashes.map(hash => () => thumbnail(hash, online)))
  if (own.length) rows.unshift(own.map(file => () => readFile(file)))
  for (const row of rows) {
    let height = 0
    for (const [index, get] of row.entries()) {
      const { data, info } = await sharp(await get()).resize(width).png().toBuffer({ resolveWithObject: true })
      const left = index * (width + gap)
      tiles.push({ input: Buffer.from(data), top, left })
      height = Math.max(height, info.height)
      right = Math.max(right, left + width)
    }
    top += height + 22
  }
  return sharp({ create: { width: right, height: top - 22, channels: 3, background: '#18181a' } })
    .composite(tiles).png().toBuffer()
}

export async function library(online = false) {
  const decks = JSON.parse(String(online
    ? await download('https://crescreendo.com/api/create/reference-library')
    : await readFile('create-library/index.json')))
  if (!Array.isArray(decks) || !decks.length) throw Error('No Create references available.')
  return decks
}

async function main(args) {
  const online = args[0] === '--online'
  if (online) args.shift()
  const [action, target, ...rest] = args
  const usage = 'node references.mjs [--online] find "visual terms" | view new.png ID [ID ...] [--with ordered.png ...]'
  if (!target || !['find', 'view'].includes(action)) throw Error(usage)
  const decks = await library(online)
  const label = d => d.id + '  ' + d.name + ' (' + d.hashes.length + ') — ' + d.idea
  const note = el => '  ' + el.slides.join(',') + '  ' + el.text
  if (action === 'find') {
    const results = find(decks, [target, ...rest].join(' '))
    console.log(results.length + ' matches in ' + decks.length + ' sets')
    for (const { deck, evidence } of results.slice(0, 7)) console.log([label(deck), ...evidence.map(note)].join('\n'))
    return
  }
  const split = rest.indexOf('--with')
  const ids = split < 0 ? rest : rest.slice(0, split)
  const own = split < 0 ? [] : rest.slice(split + 1)
  if (!target.endsWith('.png') || !ids.length || (split >= 0 && !own.length)) throw Error(usage)
  const chosen = ids.map(id => {
    const deck = decks.find(d => d.id === id)
    if (!deck) throw Error('Unknown set ' + id + '. Search again.')
    return deck
  })
  const image = await sheet(chosen, own, online)
  await writeFile(target, image, { flag: 'wx' })
  console.log(target, 'rows from the top')
  if (own.length) console.log('Your set')
  for (const deck of chosen) console.log([label(deck), ...deck.elements.map(note)].join('\n'))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1 })
}
