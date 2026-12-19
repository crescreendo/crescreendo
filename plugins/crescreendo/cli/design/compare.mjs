// Offline comparison. Embed PNG bytes and optional plain text, never input paths.
import { readFileSync, writeFileSync } from 'node:fs'

const [output, ...paths] = process.argv.slice(2)
const firstLook = paths[0] === '--first-look'
const previewWidth = firstLook ? Number(paths.splice(0, 2)[1]) : null
if (firstLook && (!Number.isSafeInteger(previewWidth) || previewWidth < 1)) {
  throw Error('Expected --first-look followed by a positive whole slide width in CSS pixels')
}
const notesFile = paths[0] === '--notes' ? paths.splice(0, 2)[1] : undefined
const sets = [[]]
for (const path of paths) {
  if (path === '--against') sets.push([])
  else sets.at(-1).push(path)
}
if (!output?.endsWith('.html') || sets.some(set => !set.length)) {
  throw Error('Usage: node compare.mjs review.html [--first-look width] [--notes notes.json] 1.png [2.png ...] [--against a.png ...] ...')
}
// One free-form note per study. The same image can play a different role in each.
const notes = notesFile === undefined ? null : JSON.parse(readFileSync(notesFile, 'utf8'))
if (notesFile !== undefined && (!Array.isArray(notes) || notes.length !== sets.length
  || !notes.every(note => typeof note === 'string'))) {
  throw Error('Expected a JSON array with one string per study (' + sets.length + ')')
}
// Reuse the opening slides when callers only change one scene.
const pool = [], byPath = new Map()
const positions = sets.map(set => set.map((path, i) => {
  if (byPath.has(path)) return byPath.get(path)
  const bytes = readFileSync(path)
  if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw Error('Expected PNG at position ' + (i + 1))
  const index = pool.push('data:image/png;base64,' + bytes.toString('base64')) - 1
  byPath.set(path, index)
  return index
}))

const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Compare slides</title>
<style>
*{box-sizing:border-box}
body{margin:auto;padding:16px;max-width:1320px;background:#16161b;color:#f8f8fc;font:15px/1.5 system-ui}
header,nav,section{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
header{justify-content:space-between}nav{overflow:auto;flex-wrap:nowrap;margin:14px 0}
#joins{margin-bottom:10px}#joins:empty{display:none}
button,select{font:inherit;color:inherit;background:#292933;border:1px solid #535364;border-radius:7px;padding:6px 10px;cursor:pointer}
button:focus-visible,select:focus-visible{outline:2px solid white}
#studies:not([hidden]){display:flex;gap:5px;flex-wrap:wrap}
#studies button{min-width:38px}
nav button{flex:0 0 56px;font-size:12px;padding:3px;border:2px solid transparent}
button[aria-pressed=true]{background:#283b37;border-color:#84e0be}
img{display:block;width:100%}strong{min-width:164px}p{color:#b9bac7;font-size:14px}
main{display:flex;justify-content:center;align-items:center;margin:18px auto;max-width:100%}
main button{background:none;border:none;padding:0;border-radius:0;min-width:0;cursor:zoom-in}
main img{max-width:100%;width:auto;max-height:67vh}
main[hidden]{display:none}
#edge{margin:18px auto;max-height:67vh;overflow:auto;overscroll-behavior:contain;overflow-anchor:none}
#edge:focus-visible{outline:2px solid white}
#edge div{display:flex;width:max-content;align-items:flex-start}
#edge img{width:auto;flex:none}
main.omit button{max-width:calc((100% - var(--gaps)) / var(--count))}
[hidden]{display:none!important}
#look{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--strip)),1fr));column-gap:24px}
#look section{grid-column:1/-1}
#look article{margin-top:18px}
#look article button{min-width:8em}
#look article button:disabled{visibility:hidden}
#look article div{display:flex;gap:8px;overflow:auto;margin-top:8px;align-items:flex-start}
#look img{width:var(--slide);flex:none}
#look.covered article div{visibility:hidden}
#look.covered article button{opacity:.6;cursor:default}
#pause{min-width:8em}
#board{overflow:auto;overscroll-behavior-x:contain}
#board article{width:max-content;margin:0 auto 12px;min-width:var(--strip)}
#board h2{font-size:14px;font-weight:500;color:#c4c7d2;position:sticky;left:0;width:max-content;margin:0 0 6px}
#board div{display:flex;align-items:flex-start;gap:var(--spacing)}
#board button{border:0;padding:0;border-radius:0;width:var(--card);background:transparent}
#board button[aria-pressed=true]{outline:2px solid #84e0be;outline-offset:-2px}
#board button:focus-visible{outline:3px solid white;outline-offset:-4px}
#board.focus{display:flex;gap:10px;align-items:flex-start}
#board.focus article{min-width:0;flex:none}
.note{white-space:pre-wrap;overflow-wrap:anywhere;color:#f8f8fc}
#board .note{width:min(var(--strip),100vw - 48px);position:sticky;left:0;margin:0 0 10px}
#board.focus .note{width:var(--card)}
.note:empty,body.no-notes .note{display:none}
#board.focus button,#board.endings button{cursor:zoom-in}
#board.endings{display:grid;grid-template-columns:repeat(auto-fit,var(--strip));column-gap:24px;justify-content:safe center}
#board.endings article div{justify-content:flex-end}
/* Keep earlier slides fixed during the reveal. A single sketch has no swipe. */
#board.paused article div button:last-child:not(:only-child){visibility:hidden}
main.omit img{margin:auto}
/* Change the fitted previews only. Keep original pixels for zoom and join inspection. */
body[data-preview="colour"] :is(main,#board) img{filter:url(#soften)}
body[data-preview="light"] :is(main,#board) img{filter:url(#soften) grayscale(1)}
dialog{padding:0;border:0;max-width:96vw;max-height:96vh;overflow:auto}
dialog::backdrop{background:#080810da}dialog img{width:auto;cursor:zoom-out}
</style>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<filter id="soften" primitiveUnits="objectBoundingBox" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
<feGaussianBlur stdDeviation=".05 .025" edgeMode="duplicate"/>
<!-- Some browsers blur into transparent pixels outside the tile. Restore the source opacity. -->
<feComponentTransfer><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
<feComposite in2="SourceGraphic" operator="in"/>
</filter>
</svg>
<div id="look" hidden>
<section aria-label="First look">
<b>First look · ${previewWidth} CSS px per slide</b>
<button id="cover" aria-pressed="false">Hide images</button>
<button id="review">Open full review</button>
</section>
</div>
<div id="workspace" ${firstLook ? 'hidden' : ''}>
<header>
<strong aria-live="polite"></strong>
<select id="preview" aria-label="Preview detail">
<option value="full">Full detail</option>
<option value="colour">Colour areas</option>
<option value="light">Light and dark</option>
</select>
<button id="notes" aria-pressed="true" ${notes ? '' : 'hidden'}>Hide notes</button>
<button id="compare" aria-pressed="false" aria-controls="multi" ${sets.length > 1 ? '' : 'hidden'}>Compare sets</button>
</header>
<div id="viewer">
<p class="note" dir="auto"></p>
<section aria-label="Layout">
<select id="mode" aria-label="View">
<option value="all">Whole set</option>
<option value="2">Adjacent pair</option>
<option value="3">Three slides</option>
<option value="1">Single slide</option><option value="pick">Any pair</option>
<option value="omit">Omit one</option></select>
<button id="restore" hidden></button>
<button id="gap">Spacing</button>
<button id="version" ${sets.length === 2 ? '' : 'hidden'}>Switch to B</button>
<div id="studies" role="group" aria-label="Compare versions" hidden></div>
</section>
<nav aria-label="Choose slides"></nav>
<section id="joins" aria-label="Inspect a join"></section>
<section aria-label="Navigation">
<button id="prev">Previous</button><button id="next">Next</button>
<button id="flip" hidden>Swap sides</button>
<button id="detail" hidden aria-controls="edge">Join at 1:1</button>
</section>
<main></main>
<div id="edge" hidden tabindex="0" role="region" aria-label="Adjacent original pixels"></div>
<p id="help">Choose a thumbnail to see a slide. Use Any pair to compare distant
subjects. In Omit one, choose a thumbnail to remove
that slide temporarily. The other slides keep their scale and original numbers.
Open a large image for original pixels. In Adjacent pair, choose Join at 1:1 to scroll
along the two original edges together. Spacing affects the fitted preview only.</p>
</div>
<div id="multi" hidden>
<section aria-label="Compare sets">
<button id="picks" aria-pressed="false">Compare picks</button>
<button id="endings" aria-pressed="false" aria-controls="board">Compare endings</button>
<button id="pause" aria-pressed="false" aria-controls="board">Hide last</button>
<button id="spacing" aria-pressed="true">Spacing</button>
</section>
<p id="tip"></p>
<div id="board" tabindex="0" role="region" aria-label="All studies"></div>
</div>
</div>
<dialog aria-label="Original pixels"></dialog>
<script>
// Keep note contents out of the HTML parser, including any closing script tag.
const notes = ${JSON.stringify(notes).replaceAll('<', '\\u003c')}
const pool = ${JSON.stringify(pool)}
const sets = ${JSON.stringify(positions)}.map(set => set.map(i => pool[i]))
const select = query => document.querySelector(query)
const preview = select('#preview')
preview.onchange = () => { document.body.dataset.preview = preview.value }
const toggleNotes = select('#notes')
toggleNotes.onclick = () => {
  const hidden = document.body.classList.toggle('no-notes')
  toggleNotes.textContent = hidden ? 'Show notes' : 'Hide notes'
  toggleNotes.setAttribute('aria-pressed', String(!hidden))
}
const mode = select('#mode'), gap = select('#gap'), version = select('#version')
const stage = select('main'), zoom = select('dialog'), nav = select('nav')
let count = sets[0].length, pairs = []
let active = 0, start = 0, pair = 0, flipped = false, first = null, spaced = false
const restore = select('#restore'), detail = select('#detail'), edge = select('#edge')
let inspecting = false
const studies = select('#studies')
const label = i => i < 26 ? String.fromCharCode(65+i) : String(i+1)
function switchTo(index) {
  if (index === active) return
  active = index
  if (sets[index].length !== count) configure()
  thumbnails()
  show()
}
if (sets.length > 2) {
  studies.hidden = false
  sets.forEach((_,i) => {
    const b = document.createElement('button')
    b.textContent = label(i)
    b.onclick = () => switchTo(i)
    studies.append(b)
  })
}
function inspectJoin() {
  const pairStart = String(start)
  const keep = edge.dataset.pair === pairStart
  const previous = edge.querySelector('img')
  const dx = keep && previous ? edge.scrollLeft + edge.clientWidth/2 - previous.offsetWidth : 0
  const y = keep ? edge.scrollTop : 0
  const left = image(start), right = image(start+1), row = document.createElement('div')
  row.append(left, right)
  edge.dataset.pair = pairStart
  edge.replaceChildren(row)
  Promise.all([left.decode(),right.decode()]).then(() => {
    if (edge.firstChild !== row || !inspecting) return
    edge.scrollTo(left.offsetWidth - edge.clientWidth/2 + dx, y)
  }).catch(() => {
    if (edge.firstChild === row) edge.textContent = 'Could not load the pair. Check both PNGs.'
  })
}
let omitted = count-1, restored = false
function enlarge(img) {
  zoom.replaceChildren(img)
  zoom.showModal()
  zoom.scrollTo(0,0)
}
const image = (i, study = active) => {
  const img = new Image()
  img.src = sets[study][i]
  img.alt = 'Slide ' + (i+1)
  return img
}
function choose(i) {
  if (mode.value === 'omit') {
    omitted = i
    restored = false
    return show()
  }
  if (mode.value === 'all') mode.value = '1'
  if (mode.value !== 'pick') start = i
  else if (first === null) first = i
  else {
    if (first !== i) {
      pair = pairs.findIndex(p => p.includes(first) && p.includes(i))
      flipped = first > i
    }
    first = null
  }
  show()
}
const joins = select('#joins')
function configure() {
  count = sets[active].length
  pairs = sets[active].flatMap((_, a) => sets[active].slice(a+1).map((_, i) => [a, a+i+1]))
  first = null
  pair = 0
  flipped = inspecting = restored = false
  omitted = count - 1
  start = Math.min(start, count - 1)
  stage.style.setProperty('--count', count)
  select('#help').hidden = count === 1
  const available = { all: count > 2, '2': count >= 2, '3': count > 3, '1': true, pick: count >= 2, omit: count >= 2 }
  for (const item of mode.options) item.hidden = item.disabled = !available[item.value]
  if (!available[mode.value]) mode.value = count === 1 ? '1' : count === 2 ? '2' : 'all'
  joins.replaceChildren()
  if (count < 3) return
  joins.append('Inspect a join')
  for (let i = 0; i < count-1; i++) {
    const b = document.createElement('button')
    b.textContent = (i+1) + '–' + (i+2)
    b.onclick = () => { mode.value = '2'; first = null; start = i; show() }
    joins.append(b)
  }
}
function thumbnails() {
  nav.replaceChildren(...sets[active].map((_,i) => {
    const b = document.createElement('button')
    b.append(image(i),String(i+1))
    b.onclick = () => choose(i)
    return b
  }))
}
function show() {
  if (notes) select('#viewer .note').textContent = notes[active]
  const picking = mode.value === 'pick'
  const whole = mode.value === 'all'
  const omitting = mode.value === 'omit'
  const size = whole || omitting ? count : picking ? 2 : Number(mode.value)
  if (!whole && !omitting && !picking) start = Math.min(start,count-size)
  const order = picking ? pairs[pair].slice() : Array.from({length:size},(_,i) => whole || omitting ? i : start+i)
  if (omitting && !restored) order.splice(omitted,1)
  if (picking && flipped) order.reverse()
  const prefix = sets.length === 1 ? '' : label(active) + ' · '
  Array.from(studies.children).forEach((b,i) => b.setAttribute('aria-pressed',String(i === active)))
  const change = (restored ? 'With slide ' : 'Without slide ') + (omitted+1)
  select('strong').textContent = prefix + (omitting ? change : whole ? 'Whole set · ' + count : first !== null ? 'Pick a partner for ' + (first+1) :
    (size === 1 ? 'Slide ' : 'Slides ') + order.map(i=>i+1).join(picking ? ' & ' : ' – '))
  restore.hidden = !omitting
  restore.textContent = (restored ? 'Omit ' : 'Restore ') + (omitted+1)
  stage.classList.toggle('omit',omitting)
  stage.style.setProperty('--gaps', (spaced ? (count-1)*10 : 0) + 'px')
  select('#prev').hidden = select('#next').hidden = size === count
  Array.from(joins.children).forEach((b,i) => b.setAttribute('aria-pressed',String(mode.value === '2' && i === start)))
  select('#flip').hidden = !picking
  detail.hidden = mode.value !== '2'
  if (detail.hidden) inspecting = false
  detail.setAttribute('aria-pressed',String(inspecting))
  detail.textContent = inspecting ? 'Fit pair' : 'Join at 1:1'
  gap.hidden = size === 1 || picking || inspecting
  preview.hidden = inspecting
  stage.hidden = inspecting
  edge.hidden = !inspecting
  if (inspecting) inspectJoin()
  else {
    edge.replaceChildren()
    delete edge.dataset.pair
  }
  gap.setAttribute('aria-pressed',String(spaced))
  version.textContent = active ? 'Switch to A' : 'Switch to B'
  stage.style.gap = picking || spaced ? '10px' : '0'
  Array.from(nav.children).forEach((b,i) => b.setAttribute('aria-pressed',String(first === null ? order.includes(i) : first === i)))
  stage.replaceChildren(...order.map(i => {
    const b = document.createElement('button')
    b.append(image(i))
    b.onclick = () => enlarge(image(i))
    return b
  }))
}
function step(delta) {
  first = null
  if (mode.value === 'pick') pair = (pair+delta+pairs.length)%pairs.length
  else {
    const n = count-Number(mode.value)+1
    start = (start+delta+n)%n
  }
  show()
}
mode.onchange = () => { first = null; restored = false; show() }
restore.onclick = () => { restored = !restored; show() }
detail.onclick = () => { inspecting = !inspecting; show() }
select('#prev').onclick = () => step(-1)
select('#next').onclick = () => step(1)
select('#flip').onclick = () => { flipped = !flipped; first = null; show() }
gap.onclick = () => { spaced = !spaced; show() }
version.onclick = () => switchTo(1-active)
zoom.onclick = () => zoom.close()

// Study-local picks compare related moments even when ordering and length change.
const compare = select('#compare'), board = select('#board'), picks = select('#picks')
const viewer = select('#viewer'), multi = select('#multi'), spacing = select('#spacing')
const choices = sets.map(() => 0)
const endings = select('#endings'), pause = select('#pause')
const hasSwipe = sets.some(set => set.length > 1)
let focus = false, paired = false, separated = true
function fitBoard() {
  if (multi.hidden) return
  const n = focus ? sets.length : paired ? 2 : Math.max(...sets.map(s => s.length))
  const gap = focus ? 10 : separated ? 6 : 0
  const w = (board.clientWidth - gap * (n-1)) / n
  const width = focus ? Math.max(142, Math.min(w, innerHeight * .32))
    : Math.max(96, Math.min(w, innerHeight * .16))
  board.style.setProperty('--strip', (Math.floor(width)*n + gap*(n-1)) + 'px')
  board.style.setProperty('--card', Math.floor(width) + 'px')
  board.style.setProperty('--spacing', gap + 'px')
}
function layout() {
  select('strong').textContent = focus ? 'Selected slides' : paired ? 'Final swipes' : 'All studies'
  select('#tip').textContent = paired ? 'Compare the last two slides of each set. Single images stay visible.'
    : focus ? 'Open an image for original pixels.'
    : 'Choose a slide in each row to compare moments in any order.'
  picks.textContent = focus ? 'Show strips' : 'Compare picks'
  picks.setAttribute('aria-pressed', String(focus))
  picks.hidden = paired
  endings.hidden = pause.hidden = focus || !hasSwipe
  endings.setAttribute('aria-pressed', String(paired))
  endings.textContent = paired ? 'Show strips' : 'Compare endings'
  board.classList.toggle('endings', paired)
  spacing.hidden = focus
  spacing.setAttribute('aria-pressed', String(separated))
  board.classList.toggle('focus', focus)
  fitBoard()
  board.replaceChildren(...sets.map((set,k) => {
    const article = document.createElement('article')
    const title = document.createElement('h2'), row = document.createElement('div')
    const mark = () => {
      title.textContent = label(k) + ' · ' + (choices[k]+1) + ' / ' + set.length
      Array.from(row.children).forEach((btn,j) => btn.setAttribute('aria-pressed', String(choices[k] === j)))
    }
    article.append(title)
    if (notes) {
      const note = document.createElement('p')
      note.className = 'note'
      note.dir = 'auto'
      note.textContent = notes[k]
      article.append(note)
    }
    article.append(row)
    const last = set.length - 1
    const tail = last ? [last-1, last] : [last]
    for (const j of focus ? [choices[k]] : paired ? tail : set.keys()) {
      const b = document.createElement('button')
      b.setAttribute('aria-label', label(k) + ' · Slide ' + (j+1))
      b.append(image(j,k))
      b.onclick = focus || paired ? () => enlarge(image(j,k)) : () => { choices[k] = j; mark() }
      row.append(b)
    }
    if (focus) title.textContent = label(k) + ' · Slide ' + (choices[k]+1)
    else if (paired) title.textContent = label(k) + ' · ' + tail.map(i => i+1).join(' – ')
    else mark()
    return article
  }))
}
compare.onclick = () => {
  const open = multi.hidden
  viewer.hidden = open
  multi.hidden = !open
  compare.textContent = open ? 'Back to study' : 'Compare sets'
  compare.setAttribute('aria-pressed', String(open))
  preview.hidden = !open && inspecting
  if (open) layout()
  else { board.replaceChildren(); show() }
}
pause.onclick = () => {
  const paused = board.classList.toggle('paused')
  pause.setAttribute('aria-pressed', String(paused))
  pause.textContent = paused ? 'Reveal last' : 'Hide last'
}
endings.onclick = () => { paired = !paired; layout(); board.scrollLeft = 0 }
picks.onclick = () => {
  if (board.classList.contains('paused')) pause.click()
  focus = !focus
  layout()
  board.scrollLeft = 0
}
spacing.onclick = () => { separated = !separated; layout() }
function openReview() {
  select('#look').remove()
  select('#workspace').hidden = false
  window.addEventListener('resize', fitBoard)
  configure()
  thumbnails()
  show()
  if ((notes && sets.length > 1) || sets.some(set => set.length !== count)) compare.click()
}

// Defer thumbnails and notes as well as the full strip until the reader opts in.
function firstImpressions(width) {
  const look = select('#look'), cover = select('#cover')
  look.style.setProperty('--slide', width + 'px')
  const columns = Math.max(...sets.map(set => set.length))
  look.style.setProperty('--strip', Math.max(240, (width+8)*columns-8) + 'px')
  sets.forEach((set, k) => {
    const article = document.createElement('article'), row = document.createElement('div')
    const progress = document.createElement('span'), next = document.createElement('button')
    row.setAttribute('aria-live', 'polite')
    function reveal() {
      const index = row.childElementCount
      row.append(image(index, k))
      const remaining = set.length - index - 1
      progress.textContent = label(k) + ' · ' + (index + 1) + ' / ' + set.length
      next.disabled = !remaining
      next.hidden = set.length === 1
      next.textContent = remaining === 1 ? 'Reveal last' : 'Reveal next'
      next.setAttribute('aria-label', next.textContent + ' · ' + label(k))
      row.scrollLeft = row.scrollWidth
    }
    next.onclick = reveal
    article.append(progress, ' ', next, row)
    look.append(article)
    reveal()
  })
  cover.onclick = () => {
    const covered = look.classList.toggle('covered')
    cover.textContent = covered ? 'Show images' : 'Hide images'
    cover.setAttribute('aria-pressed', String(covered))
    for (const article of look.querySelectorAll('article')) article.inert = covered
  }
  select('#review').onclick = openReview
  look.hidden = false
}
const firstLookWidth = ${previewWidth}
if (firstLookWidth) firstImpressions(firstLookWidth)
else openReview()
</script></html>`
writeFileSync(output, page, { flag: 'wx', mode: 0o600 })
