// One camera for the spread. Only ordinary editable mockups go into the document.
import { layerBox, projection, rotateXYZ } from './layout.mjs'

const deg = 180 / Math.PI
const numbers = (v,n) => Array.isArray(v) && v.length === n && Array.from(v).every(Number.isFinite)
const corners = [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
const probes = [...corners,[0,-.5],[.5,0],[0,.5],[-.5,0],[0,0]]

// The editor's lens is centred on each layer. Match the two projected axes at
// its centre, keeping the body's aspect. The larger singular value gives the
// uniform scale. Complete the shortened axis with depth, choosing the sign
// closest to the real device. Match perspective along that depth gradient.
function fit(layer, centre, axes, magnification, inverseDepth) {
  const [a,b] = axes
  const tangent = v => [v[0]+centre[0]*v[2]*inverseDepth, v[1]+centre[1]*v[2]*inverseDepth]
  const [ax,ay] = tangent(a), [bx,by] = tangent(b)
  const aa = ax*ax+ay*ay, bb = bx*bx+by*by, ab = ax*bx+ay*by
  const norm = Math.sqrt((aa+bb+Math.hypot(aa-bb,2*ab))/2)
  let u = a, v = b, scale = magnification
  if (inverseDepth && (centre[0] || centre[1])) {
    scale *= norm
    const z1 = Math.sqrt(Math.max(0,1-aa/(norm*norm)))
    const z2 = Math.sqrt(Math.max(0,1-bb/(norm*norm))) * (ab > 0 ? -1 : 1)
    const sign = z1*a[2]+z2*b[2] < 0 ? -1 : 1
    u = [ax/norm,ay/norm,sign*z1]
    v = [bx/norm,by/norm,sign*z2]
  }
  const [x,y,z] = u, [s,t,r] = v
  const side = Math.hypot(x,s)
  const tilt = {
    rotationX: deg * (side < 1e-10 ? Math.atan2(r,t) : Math.atan2(x*r-z*s,x*t-y*s)),
    rotationY: deg * Math.atan2(y*r-z*t,side),
  }
  const rotation = side < 1e-10 ? 0 : deg * Math.atan2(-s,x)
  const width = layer.frame.width*scale, height = layer.frame.height*scale
  const aspect2 = (width/height)**2
  const gradient = z*z*aspect2+r*r
  const factor = gradient < 1e-14 ? 1 : (z*a[2]*aspect2+r*b[2])/gradient
  const fov = 2*deg*Math.atan(layer.frame.height*inverseDepth*factor/2)
  const baked = { ...layer, tilt, rotation, frame:{ ...layer.frame, width, height } }
  delete baked.camera
  if (fov >= .5) baked.camera = { verticalFovDegrees: Math.max(1,Math.min(60,fov)) }
  return baked
}

// The inverse distance varies linearly over each projected plane. Clip A to
// B, carrying that quantity through intersections, then compare at vertices.
function depthOrder(a,b) {
  let polygon = a
  const [p,q,r] = b
  const edge = (u,v,w) => (v[0]-u[0])*(w[1]-u[1]) - (v[1]-u[1])*(w[0]-u[0])
  const area = edge(p,q,r)
  if (Math.abs(area) < 1e-8) return 0
  for (const [i,c] of b.entries()) {
    const d = b[(i+1)%4]
    const signed = v => Math.sign(area)*edge(c,d,v)
    const inside = []
    for (const [j,u] of polygon.entries()) {
      const v = polygon[(j+1)%polygon.length]
      const start = signed(u), end = signed(v)
      if (start >= 0) inside.push(u)
      if ((start < 0) !== (end < 0)) inside.push(u.map((x,k) => x+(v[k]-x)*start/(start-end)))
    }
    polygon = inside
    if (!polygon.length) return 0
  }
  const difference = polygon.map(v => v[2] - (edge(q,r,v)*p[2]+edge(r,p,v)*q[2]+edge(p,q,v)*r[2])/area)
  const front = Math.max(...difference) > 1e-7, behind = Math.min(...difference) < -1e-7
  return front && behind ? 'crossing' : front ? 1 : behind ? -1 : 0
}

function paintOrder(rows) {
  const conflicts = [], pending = new Map(rows.map(row => [row,new Set()]))
  for (const [i,a] of rows.entries()) for (const b of rows.slice(0,i)) {
    if (a.hidden || b.hidden || (a.local && b.local && a.placement.home !== b.placement.home)) continue
    const order = depthOrder(a.quad,b.quad)
    if (order === 'crossing') conflicts.push([a.id,b.id])
    else if (order === 1) pending.get(a).add(b)
    else if (order === -1) pending.get(b).add(a)
  }
  const sorted = []
  while (pending.size) {
    const remaining = [...pending.keys()]
    const next = remaining.find(item => !pending.get(item).size)
    if (!next) conflicts.push(remaining.map(item => item.id))
    const row = next ?? remaining[0]
    sorted.push(row)
    pending.delete(row)
    for (const set of pending.values()) set.delete(row)
  }
  return { sorted, conflicts }
}

// World units are design pixels. Turn the entire arrangement around the origin,
// then project through a lens on the positive Z axis. Omit focal for parallel rays.
export function shoot(items, { origin, turn = [0,0,0], focal, distance = focal }) {
  if (!numbers(origin,2) || !numbers(turn,3) || ((focal !== undefined || distance !== undefined) &&
      (![focal,distance].every(Number.isFinite) || focal <= 0 || distance <= 0)))
    throw Error('Use origin [x,y], turn [X,Y,Z] and a positive focal length and distance')
  const view = rotateXYZ(turn)
  function project([x,y,z]) {
    if (focal && z >= distance) throw Error('Move the camera back. A point reaches the lens plane.')
    const k = focal ? focal/(distance-z) : 1
    const result = [origin[0]+k*x,origin[1]+k*y,z*k]
    if (!result.every(Number.isFinite)) throw Error('Invalid camera projection')
    return result
  }
  const ids = new Set()
  const rows = items.map(({layer,home,scope,at,angles}) => {
    if (layer?.type !== 'MOCKUP' || layer.device?.frameStyle === 'flat' || !layer.id || ids.has(layer.id))
      throw Error('Supply distinct 3D mockup layers')
    ids.add(layer.id)
    const { w,h,tilt,angle,scope:inherited } = layerBox(layer)
    const pose = angles ?? [tilt?.rotationX ?? 0,tilt?.rotationY ?? 0,angle]
    if (!numbers(at,3) || !numbers(pose,3) || w <= 0 || h <= 0 || !Number.isInteger(home) || home < 0)
      throw Error('Check the home, size, centre and angles of ' + layer.id)
    const centre = view(at), [x,y] = project(centre)
    const local = rotateXYZ(pose)
    const axes = [[1,0,0],[0,1,0]].map(v => view(local(v)))
    const samples = probes.map(([u,v]) =>
      project(centre.map((c,i) => c + axes[0][i]*w*u + axes[1][i]*h*v)))
    const inv = focal ? 1/(distance-centre[2]) : 0
    const model = fit(layer,centre,axes,focal ? focal*inv : 1,inv)
    const frame = model.frame
    frame.x = x-frame.width/2
    frame.y = y-frame.height/2
    const baked = projection(layerBox(model))
    const errors = probes.map(([u,v],i) => {
      const [px,py] = baked([u*frame.width,v*frame.height])
      return Math.hypot(px-samples[i][0],py-samples[i][1])
    })
    return { id:layer.id, z:centre[2], quad:samples.slice(0,4), maxError:Math.max(...errors),
      hidden:layer.visible === false || layer.opacity === 0, local:(scope ?? inherited) === 'home',
      placement:{home,scope,layer:model} }
  })
  const {sorted, conflicts} = paintOrder(rows.sort((a,b) => a.z-b.z))
  return {
    point: xyz => project(view(xyz)).slice(0,2),
    placements: sorted.map(row => row.placement),
    measurements: sorted.map(({id,z,quad,maxError}) => ({id,z,target:quad.map(p => p.slice(0,2)),maxError})),
    conflicts,
  }
}
