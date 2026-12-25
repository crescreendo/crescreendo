// Evidence for the author. Regions are original-pixel coordinates, never
// auto-inserted art, object classifications or claims about the product.
import sharp from 'sharp'

const rgb = color => '#' + color.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('')
function sample(data,w,x,y) {
  const i = (y*w+x)*3
  return [data[i],data[i+1],data[i+2]]
}

function inspect({asset,size:[W,H]}, extra, {data,info:{width:w,height:h}}, peers) {
  const swatches = new Map()
  const energy = new Float32Array(w*h)
  for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const pixel = sample(data,w,x,y)
    const [r,g,b] = pixel
    const bin = (r>>5)*64+(g>>5)*8+(b>>5)
    const bucket = swatches.get(bin) ?? [0,0,0,0]
    bucket[0]+=r; bucket[1]+=g; bucket[2]+=b; bucket[3]++
    swatches.set(bin,bucket)
    const i = y*w+x
    const delta = d=>Math.max(...[0,1,2].map(j=>Math.abs(data[i*3+j]-data[(i-d)*3+j])))
    const edge = Math.min(100,(x?delta(1):0)+(y?delta(w):0))
    // Repeated chrome can obscure the differences between captures.
    const common = peers.length>1 && peers.filter(p=>pixel.every((v,j)=>Math.abs(p.data[3*i+j]-v)<18)).length>peers.length/2
    energy[i] = edge * (1 + (Math.max(r,g,b)-Math.min(r,g,b))/128) * (common ? .1 : 1)
  }
  const palette = [...swatches.values()].sort((a,b)=>b[3]-a[3]).slice(0,6)
    .map(([r,g,b,n])=>rgb([r/n,g/n,b/n]))
  const rects = []
  for (const rect of extra) {
    if (!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isInteger)||
      rect[0]<0||rect[1]<0||rect[2]<1||rect[3]<1||rect[0]+rect[2]>W||rect[1]+rect[3]>H)
      throw Error('Supply pixel rectangles inside '+asset.id)
    rects.push([...rect])
  }
  // Trace horizontal bands separated by quiet rows, then split at
  // column gutters. Also keep contextual views of dense rows and photos.
  function bands(start,end,sum,threshold) {
    const out = []
    let a, b
    for (let i=start;i<=end;i++) {
      if (i<end && sum(i)>threshold) { a ??= i; b=i+1 }
      else if (a!==undefined && (i===end || i-b>=1)) { out.push([a,b]); a=b=undefined }
    }
    return out
  }
  function mass(x,y,u,v) {
    let sum = 0
    for(let j=y;j<v;j++) for(let i=x;i<u;i++) sum+=energy[j*w+i]
    return sum
  }
  const boxes = []
  function add(x,y,u,v,scale=1) {
    const area = (u-x)*(v-y)
    if (!area) return
    boxes.push({box:[x,y,u,v],density:scale*mass(x,y,u,v)/area})
  }
  for (const [y,v] of bands(0,h,j=>mass(0,j,w,j+1),w*3)) {
    if (v-y<Math.min(w,h)*.08) continue
    for (const [x,u] of bands(0,w,i=>mass(i,y,i+1,v),(v-y)*9)) {
      if (u-x>=w*.14 && v-y<=h*.64) add(x,y,u,v,u-x<2*(v-y)?1.55:1.1)
    }
  }
  // Overlapping multiscale probes also work for edge-to-edge pictures.
  for(const fraction of [1,.52,.34]) {
    const dx = Math.max(1,Math.round(w*fraction))
    const dy = Math.min(h,Math.max(1,Math.round(w*(fraction===1?.35:fraction))))
    for(let y=0;y<h;y+=Math.ceil(dy/2)) for(let x=0;x<w;x+=Math.ceil(dx/2)) {
      const u=Math.min(w,x+dx), v=Math.min(h,y+dy)
      add(u-dx,v-dy,u,v,1+fraction*.36)
    }
  }
  const scale = (n,N,L)=>Math.round(n*N/L)
  function overlaps([x,y,a,b],[u,v,c,d]) {
    const area = Math.max(0,Math.min(x+a,u+c)-Math.max(x,u))*Math.max(0,Math.min(y+b,v+d)-Math.max(y,v))
    return area>Math.min(a*b,c*d)*.24
  }
  const automatic = []
  for(const {box:[x,y,u,v],density} of boxes.sort((a,b)=>b.density-a.density)) {
    if (density===0 || automatic.length>=5) break
    const l=scale(Math.max(0,x-1),W,w), t=scale(Math.max(0,y-1),H,h)
    const rect=[l,t,scale(Math.min(w,u+1),W,w)-l,scale(Math.min(h,v+1),H,h)-t]
    if (![...rects,...automatic].some(r=>overlaps(r,rect))) automatic.push(rect)
  }
  const details = [...rects,...automatic].map((rect,i)=>({key:asset.id,rect,supplied:i<rects.length}))
  return {key:asset.id,kind:asset.kind,size:[W,H],palette,details}
}

// The bundled libvips can run without system fonts. Numeric labels use
// stroke paths, so no user-supplied filenames or typefaces enter the SVG.
const digits = [
  'M3 0Q6 0 6 3V7Q6 10 3 10Q0 10 0 7V3Q0 0 3 0Z','M1 2L4 0V10',
  'M0 2C1 -1 6 -1 6 2Q6 4 0 10H6','M0 0H6L2 4C8 4 7 12 0 9',
  'M5 10V0L0 7H7','M6 0H1L0 5C7 1 9 12 0 9',
  'M6 1C0 -3 -3 10 3 10C8 10 7 1 0 5','M0 0H6L2 10',
  'M3 5C-1 5 0 0 3 0S7 5 3 5C-1 5 -1 10 3 10S7 5 3 5',
  'M0 9C6 13 9 0 3 0C-2 0 -1 9 6 5',
]
function label(x,y,value,color='#ffffff') {
  return [...value].map((c,i)=>c===' '?'':'<path transform="translate('+(x+i*9)+' '+y+')" stroke="'+color+
    '" d="'+(digits[c]??'M3 9v1')+'"/>').join('')
}
async function board(rows) {
  const width=1260, height=rows.length*268
  const pieces=[]
  let labels=''
  for (const [row,{source,number,bytes,offset}] of rows.entries()) {
    const top=row*268
    const full=[0,0,...source.size]
    const tile=async ([left,y,w,h],i)=>{
      const x=16+206*i
      const input=await sharp(bytes).extract({left,top:y,width:w,height:h})
        .resize(192,200,{fit:'contain',background:'#25262a'}).png().toBuffer()
      pieces.push({input,left:x,top:top+10})
    }
    await tile(full,0)
    labels+=label(16,top+219,number+'   '+source.size.join('  '))
    for (const [i,color] of source.palette.entries())
      labels+='<rect x="'+(16+i*32)+'" y="'+(top+240)+'" width="31" height="10" fill="'+color+'"/>'
    for(const [j,{rect}] of source.details.slice(offset,offset+5).entries()) {
      await tile(rect,j+1)
      const x=222+206*j
      labels+=label(x,top+219,number+'.'+(offset+j+1))+label(x,top+240,rect.join(' '),'#bcbcc5')
    }
  }
  pieces.push({input:Buffer.from('<svg width="'+width+'" height="'+height+'" xmlns="http://www.w3.org/2000/svg"><g stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" fill="none">'+labels+'</g></svg>'),left:0,top:0})
  return sharp({create:{width,height,channels:3,background:'#151619'}}).composite(pieces).png().toBuffer()
}

export async function discover(materials,{regions={}}={}) {
  const sources=[], sheets=[], rows=[]
  for(const key of Object.keys(regions)) if(!materials.has('asset:'+key)) throw Error('Unknown image '+key)
  const samples = new Map()
  for (const item of materials.values()) samples.set(item,await sharp(item.bytes)
    .flatten({background:'#888888'}).toColourspace('srgb')
    .resize(112,240,{fit:'inside',withoutEnlargement:true}).raw().toBuffer({resolveWithObject:true}))
  for(const [item,thumb] of samples) {
    const peers = item.asset.kind!=='screenshot' ? [] : [...samples]
      .filter(([other,p])=>other!==item && other.asset.kind==='screenshot' &&
        p.info.width===thumb.info.width && p.info.height===thumb.info.height)
      .slice(0,10).map(([,p])=>p)
    const source=inspect(item,Object.hasOwn(regions,item.asset.id)?regions[item.asset.id]:[],thumb,peers)
    const number=sources.push(source)
    for(let offset=0;offset<Math.max(1,source.details.length);offset+=5) {
      rows.push({source,number,bytes:item.bytes,offset})
      if(rows.length===5) sheets.push(await board(rows.splice(0)))
    }
  }
  if(rows.length) sheets.push(await board(rows))
  // The number on the board is a reusable source, never a placement ID.
  const parts = {}
  for (const [i,{key,details}] of sources.entries()) {
    parts[i+1] = {key}
    for (const [j,detail] of details.entries()) parts[(i+1)+'.'+(j+1)] = structuredClone(detail)
  }
  return {sources,sheets,parts}
}
