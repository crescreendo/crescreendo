// Standalone local study. Never resolve resource paths or URLs from a design.
import sharp from 'sharp'
import { compareInventories, inventory } from './study-changes.mjs'
import { layerBox, outline, layoutSvg } from './layout.mjs'
import { screenMap, zoomSurface } from './scene.mjs'

const corners = [[0,0],[1,0],[1,1],[0,1]]
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const data = (type,bytes) => 'url(data:'+type+';base64,'+Buffer.from(bytes).toString('base64')+')'
const color = value => /^(#[0-9a-f]{3,8}|rgba?\([0-9,.% /]+\))$/i.test(value) ? value : '#222'
const ref = layer => layer.screenBinding?.assetRef ?? layer.assetRef ?? 'appImageIndex:'+layer.screenBinding?.appImageIndex

// Unit square -> projected corners TL/TR/BR/BL. CSS applies the perspective
// divide after the transform. One projective map keeps the capture continuous.
function matrix([[x,y],[a,b],[c,d],[e,f]],w,h) {
  const det = (a-c)*(f-d)-(e-c)*(b-d)
  if (!det) return 'scale(0)'
  const u = x-a+c-e, v = y-b+d-f
  const g = (u*(f-d)-v*(e-c))/det, k = (v*(a-c)-u*(b-d))/det
  const m = [(a-x+a*g)/w,(b-y+b*g)/w,0,g/w,(e-x+e*k)/h,(f-y+f*k)/h,0,k/h,0,0,1,0,x,y,0,1]
  if (!m.every(Number.isFinite)) throw Error('Invalid preview transform')
  return 'matrix3d('+m.join(',')+')'
}

function frame(quad,w,h,content,css='',paintClass='') {
  return '<div class="piece'+(paintClass?' '+paintClass:'')+'" style="'+escape('width:'+w+'px;height:'+h+'px;transform:'+matrix(quad,w,h)+';'+css)+'">'+content+'</div>'
}
function texture({name,size:[W,H]},[x,y,w,h]) {
  return '<div class="'+name+'" style="position:absolute;left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%;width:'+(100*W/w)+'%;height:'+(100*H/h)+'%"></div>'
}
function paint(layer, layers, {images,faces,apertures,tiles,svg}) {
  const {id,style,characters} = layer
  const box = layerBox(layer), {w,h} = box
  let quad = outline(box), content = '', css = 'opacity:'+(layer.opacity ?? 1)+';'
  const shadow = layer.effects?.find(e => e.type==='DROP_SHADOW' && e.visible!==false)
  if (shadow) css += 'filter:drop-shadow('+[shadow.offset.x,shadow.offset.y,shadow.radius/2].map(v=>v+'px').join(' ')+' '+color(shadow.color)+');'
  let paintClass = ''
  const tile = tiles.get(id)
  if (tile) paintClass = tile.name
  else if (layer.type==='VECTOR' && layer.svg) paintClass = svg(layer.svg)
  else if (layer.type==='VECTOR' && layer.path) {
    const view = escape(layer.viewBox ?? '0 0 '+w+' '+h)
    paintClass = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'"><path d="'+escape(layer.path)+'" fill="'+color(layer.fills?.[0]?.color)+'"/></svg>')
  } else if (layer.type==='RECTANGLE' || layer.type==='ELLIPSE') {
    const radius = layer.type==='ELLIPSE' ? '50%' : Number(layer.cornerRadius ?? 0)+'px'
    css += 'border-radius:'+radius+';box-sizing:border-box;'
    if (layer.fills?.length) css += 'background:'+color(layer.fills[0].color)+';'
    if (layer.strokes?.length) css += 'border:'+Number(layer.strokeWeight)+'px solid '+color(layer.strokes[0].color)+';'
  }
  else if (layer.type==='TEXT') {
    const align = {left:'left',right:'right',center:'center'}[style.textAlign] ?? 'left'
    const face = faces.get(style.fontFamily) ?? 'sans-serif'
    const weight = Number(style.fontWeight) || (style.fontWeight==='bold' ? 700 : 400)
    const variant = style.fontStyle==='italic' ? 'italic ' : ''
    css += 'font:'+variant+weight+' '+Number(style.fontSize)+'px/'+Number(style.lineHeight ?? 1.2)+' '+face+';text-align:'+align+
      ';letter-spacing:'+Number(style.letterSpacing ?? 0)+'px;color:'+color(layer.fills?.[0]?.color)+';white-space:pre-wrap;overflow-wrap:anywhere;'
    content = escape(characters)
  } else if (layer.type==='MOCKUP' || layer.type==='IMAGE') {
    const zoom = layer.presentation?.kind==='linkedMagnifier'
    const source = zoom ? layers.get(layer.presentation.sourceLayerId) : layer
    if (!source) throw Error('Missing source for '+id)
    const waits = layer.type==='MOCKUP' && layer.screenBinding && !Object.keys(layer.screenBinding).length
    const asset = waits ? {size:[w,h]} : images.get(ref(source))
    if (!asset) throw Error('Supply image bytes for '+ref(source))
    const aperture = apertures.get(source.id)
    const [W,H] = asset.size
    let rect
    if (layer.type==='MOCKUP') {
      const map = screenMap(source,asset.size,aperture)
      const surface = corners.map(([u,v])=>map.project(u,v))
      const rim = box.flat && !layer.device.flatStyle ? layer.frameStyle?.borderRadius ?? 0 : Math.min(w,h)*.12
      const bezel = layer.frameStyle?.bezelColor ?? layer.device.bezelColor ?? '#19191a'
      const radius = Math.max(0,rim-map.aperture.left*w)
      const front = (surface[1][0]-surface[0][0])*(surface[3][1]-surface[0][1]) >
        (surface[1][1]-surface[0][1])*(surface[3][0]-surface[0][0])
      const body = frame(quad,w,h,'',css+'background:'+color(bezel)+';border-radius:'+rim+'px;')
      return body+(front ? frame(surface,w,h,waits ? '' : texture(asset,map.window),
        (waits ? 'background:#000;' : '')+'overflow:hidden;border-radius:'+radius+'px;opacity:'+(layer.opacity ?? 1)) : '')
    }
    if (zoom) ({quad,rect} = zoomSurface(source,layer,asset.size,aperture))
    else {
      const fit = layer.scaleMode==='FILL' ? Math.max(w/W,h/H) : Math.min(w/W,h/H)
      const scale = layer.crop?.scale ?? 1
      const stretch = !layer.scaleMode || layer.scaleMode==='STRETCH'
      const rw = (stretch ? W : w/fit)/scale, rh = (stretch ? H : h/fit)/scale
      rect = [(W-rw)*(layer.crop?.x ?? 50)/100,(H-rh)*(layer.crop?.y ?? 50)/100,rw,rh]
    }
    content = texture(asset,rect)
    css += 'overflow:hidden;border-radius:'+(layer.cornerRadius ?? 0)+'px;'
  } else throw Error('Supply a flat preview tile for '+id)
  return frame(quad,w,h,content,css,paintClass)
}

// Compare geometry by role without using ids, copy, colour or a quality score.
function changes(first,layout) {
  const labels = {text:'text',screen:'screens',other:'art'}
  const fields = (panel,role) => JSON.stringify(panel.boxes.filter(b=>b.role===role)
    .map(({rank,...box})=>box),(_,v)=>typeof v==='number'?Math.round(v*1000)/1000:v)
  return Object.entries(labels).map(([role,label])=>{
    const moved = layout.panels.flatMap((p,i)=>fields(p,role)===fields(first.panels[i],role)?[]:[i+1])
    return label+' '+(moved.length===0 ? 'unchanged' : moved.join(', '))
  }).join(' / ')
}

function analysisRow({layout,facts},panelWidth,gap,subjects) {
  const size = Math.max(24,Math.round(panelWidth*.28))
  const map = layoutSvg(layout,size,Math.round(gap*size/panelWidth))
  const start = value => value==='-' ? '—' : value+'%'
  const labels = layout.panels.map(({boxes},i)=>{
    const screens = boxes.filter(b=>b.role==='screen')
    const widths = screens.map(b=>Math.round(b.w/layout.width*100)+'%')
    const names = subjects[i].map(s=>escape(s.key)+' ('+escape(s.form)+')')
    return '<div><b>'+(i+1)+'</b> · '+escape(facts.order[i])+'<br>'+names.join(', ')+'<br>Text top '+start(facts.textTopPercent[i])+
      '<br>Screen top '+start(facts.screenTopPercent[i])+'<br>Widths '+(widths.join(', ')||'—')+'</div>'
  })
  return '<aside><img alt="Root bounds" src="data:image/svg+xml;base64,'+map.toString('base64')+'">'+
    labels.join('')+'</aside>'
}

// Explicit image bytes keyed by assetRef and optional flat artwork by root id.
// Fonts are supplied by family. No network, scripting, or external resources.
export async function scenePreview(scene, views, {images={},fonts={},tiles={},apertures={},panelWidth=210,gap=8,stack=false,analysis=false,range,renders=[]}={}) {
  if (!views.length || !Number.isSafeInteger(panelWidth) || panelWidth<1 || !Number.isSafeInteger(gap) || gap<0)
    throw Error('Supply views, positive panel width and nonnegative gap')
  if (range!==undefined && (analysis || !Array.isArray(range) || range.length!==2 ||
    !range.every(Number.isSafeInteger) || range[0]<0 || range[1]<range[0] || range[1]>=scene.windows.length))
    throw Error('For a preview range use analysis:false and [first,last] within the set')
  const scale = panelWidth/scene.windows[0].right
  let css = '', n = 0
  const faces = new Map()
  const files = Array.isArray(fonts) ? fonts : Object.entries(fonts).map(([family,bytes])=>({family,bytes,weight:[1,1000]}))
  for (const {family,bytes,style,weight} of files) {
    const name = faces.get(family) ?? 'face'+n++
    faces.set(family,name)
    const range = (Array.isArray(weight)?weight:[weight]).map(Number).join(' ')
    css += '@font-face{font-family:'+name+';font-weight:'+range+';font-style:'+(style==='italic'?'italic':'normal')+
      ';src:'+data('font/ttf',bytes)+'}'
  }
  // Large base64 captures can exceed the CSS custom property length limit.
  // Give each resource one direct background rule shared across all studies.
  function background(name,url) {
    css += '.'+name+'{background:'+url+' 0 0/100% 100% no-repeat}'
  }
  async function resources(inputs) {
    const result = new Map()
    for (const [id,bytes] of Object.entries(inputs)) {
      if (!(bytes instanceof Uint8Array)) throw Error('Supply in-memory image bytes for '+id)
      const {width,height,format} = await sharp(bytes).metadata()
      if (!['jpeg','png','webp'].includes(format)) throw Error('Supply PNG, JPEG or WebP for '+id)
      const name = 'image'+n++
      background(name,data('image/'+format,bytes))
      result.set(id,{name,size:[width,height]})
    }
    return result
  }
  // Repeated panels and views reference one copy of each drawing.
  const drawings=new Map()
  function svg(markup) {
    if (!drawings.has(markup)) {
      const name = 'svg'+n++
      background(name,data('image/svg+xml',markup))
      drawings.set(markup,name)
    }
    return drawings.get(markup)
  }
  const assets = {images:await resources(images),tiles:await resources(tiles),apertures:new Map(Object.entries(apertures)),faces,svg}
  let nav = '', html = ''
  const comparisons = analysis && stack ? views.map(inventory) : []
  for (const [i,view] of views.entries()) {
    const frames = renders[i]
    if (frames && (!Array.isArray(frames) || frames.length!==scene.windows.length))
      throw Error('Supply one exported PNG per panel')
    const layers = new Map(view.placements.map(({layer})=>[layer.id,layer]))
    const paints = frames ? [] : view.placements.filter(({layer})=>layer.visible!==false && layer.opacity!==0)
      .map(item=>({...item,markup:paint(item.layer,layers,assets)}))
    const key = 'v'+i
    nav += '<input type="radio" name="view" id="'+key+'" '+(i===0?'checked':'')+'><label for="'+key+'">'+escape(view.name ?? i+1)+'</label>'
    css += '#'+key+':checked~.'+key+'{display:flex}'
    if (analysis && stack) {
      const note = i===0 ? 'Root boxes by home panel · coral text / white screens / blue art' :
        compareInventories(comparisons[0],comparisons[i]).notes.join(' · ')+'<br>Changed boxes vs first row · '+changes(views[0].layout,view.layout)
      html += '<header><b>'+escape(view.name ?? i+1)+'</b> · '+(frames?'Export':'Study')+' · '+note+'</header>'
    }
    html += '<section class="'+key+'">'
    for (const [j,{left}] of scene.windows.entries()) {
      if (range && (j<range[0] || j>range[1])) continue
      if (frames) {
        const png = frames[j]
        if (!(png instanceof Uint8Array)) throw Error('Supply exported PNG bytes')
        const {width,height,format} = await sharp(png).metadata()
        if (format!=='png' || width!==scene.windows[0].right || height!==scene.height)
          throw Error('Check export size and format for panel '+(j+1))
        html += '<article><img width="'+panelWidth+'" alt="Export '+(j+1)+'" src="data:image/png;base64,'+
          Buffer.from(png).toString('base64')+'"></article>'
        continue
      }
      const bg = Array.isArray(view.background) ? view.background[j] : view.background
      html += '<article style="background:'+color(bg)+'"><div class="spread" style="transform:scale('+scale+') translateX('+(-left)+'px)">'
      for (const item of paints) {
        const scope = item.scope ?? item.layer.extensions?.crescreendo?.projectionScope
        if (scope!=='home'||item.home===j) html += item.markup
      }
      html += '</div></article>'
    }
    html += '</section>'
    if (analysis && stack) html += analysisRow(view,panelWidth,gap,comparisons[i].screens)
  }
  if (stack) {
    nav = ''
    html = '<main>'+html+'</main>'
    css += 'main{display:grid;gap:16px;width:max-content}main section{display:flex;margin:0}#join:checked~main section{gap:0}'
    if (analysis) css += 'main{gap:10px;padding:16px;background:#17181b}header,aside{font-size:12px;color:#b9bdc5;inline-size:0;min-inline-size:100%}'+
      'header b,aside b{color:white}aside{display:flex;align-items:center;gap:12px;padding-bottom:8px;line-height:1.5;font-variant-numeric:tabular-nums}'+
      'aside img{max-width:32%}aside div{flex:1;min-width:0;overflow-wrap:anywhere}'
  }
  return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src data:; img-src data:">'+
    '<title>Composition study</title><style>body{background:#131314;color:#ddd;font:14px system-ui;margin:24px}'+
    'section{display:none;margin-top:24px;gap:'+gap+'px;width:max-content}article{position:relative;isolation:isolate;overflow:hidden;width:'+panelWidth+'px;height:'+Math.round(scene.height*scale)+'px}'+
    '.spread,.piece{position:absolute;left:0;top:0;transform-origin:0 0}.spread{width:'+scene.width+'px;height:'+scene.height+'px}'+
    'input{accent-color:white}label{display:inline-block;padding:8px 18px 8px 6px;cursor:pointer}input:checked+label{color:white;font-weight:600}#join:checked~section{gap:0}'+css+
    '</style>'+nav+'<input type="checkbox" id="join"><label for="join">Hide gaps</label>'+html+
    '<p>Layout preview · Check type, device edges, masks and lighting in the editor export.</p>'
}

// Optional caller-owned Playwright browser. The plugin never installs or
// launches one. Keep both comparisons at the same scale in a fresh context.
export async function sceneSheet(browser, scene, views, options={}) {
  const html = await scenePreview(scene, views, {panelWidth:180,...options,stack:true})
  const page = await browser.newPage({offline:true,deviceScaleFactor:1})
  try {
    await page.setContent(html)
    await page.evaluate(async () => {
      await Promise.all([...document.fonts].map(font=>font.load()))
      await document.fonts.ready
    })
    const sheet = page.locator('main')
    const listing = await sheet.screenshot()
    await page.locator('#join').check()
    const joined = await sheet.screenshot()
    return {listing,joined}
  } finally {
    await page.close()
  }
}
