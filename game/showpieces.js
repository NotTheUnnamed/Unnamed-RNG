const turn = Math.PI * 2
const clamp = (x) => Math.min(1, Math.max(0, x))
const eventScenes = {
  heartBgImg: ['♥', 'pulse'], esteggBgImg: ['◉', 'hatch'], estbunBgImg: ['✿', 'hop'],
  waveBgImg: ['≈', 'surf'], scorchingBgImg: ['☀', 'flare'], beachBgImg: ['☼', 'shore'],
  tidalwaveBgImg: ['≈', 'tsunami'], pumpkinhollowBgImg: ['◆', 'lanterns'],
  thescarecrowssigilBgImg: ['✛', 'sigil'], hollowhillmanorBgImg: ['♜', 'windows'],
  thephantommoonBgImg: ['☾', 'orbit'], thevoidsveilBgImg: ['◈', 'portal'],
  wailingshadeBgImg: ['♒', 'echo'], pumpkinBgImg: ['◕', 'grin'],
  cristoBgImg: ['❧', 'fall'], holcheBgImg: ['❆', 'snow'], reidasBgImg: ['➶', 'dash'],
  ginharBgImg: ['✿', 'dance'], silnigBgImg: ['✧', 'still'], frogarBgImg: ['❋', 'garland'],
  cancansymBgImg: ['♪', 'spiral'], sanclaBgImg: ['✦', 'sleigh'], jolbelBgImg: ['♫', 'chime'],
  norstaBgImg: ['✷', 'guide'], fircraBgImg: ['✹', 'burst'],
}
export const hasEventScene = (id) => Object.hasOwn(eventScenes, id)
const mix = (a, b, t) => a + (b - a) * t
const between = (x, a, b) => clamp((x - a) / (b - a))

function star(g, x, y, size, points, ratio, spin) {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = i * Math.PI / points + spin
    const r = size * (i % 2 ? ratio : 1)
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  g.closePath()
  g.fill()
  g.stroke()
}
function wave(g, x, y, w, u, p, colors, tidal) {
  const crest = (tidal ? 0.98 : 0.29) * u * Math.sin(Math.PI * clamp(p))
  g.beginPath()
  g.moveTo(x - w, y + u)
  g.bezierCurveTo(x - w * 0.22, y + u * 0.5, x + w * 0.25, y - crest, x + w * 0.56, y - crest)
  g.bezierCurveTo(x + w * 0.83, y - crest, x + w * 0.75, y - crest * 0.51, x + w * 0.49, y - crest * 0.68)
  g.bezierCurveTo(x + w * 0.82, y - crest * 0.62, x + w * 0.76, y + u * 0.43, x + w, y + u)
  g.closePath()
  const fill = g.createLinearGradient(x, y - u, x, y + u)
  fill.addColorStop(0, colors[2])
  fill.addColorStop(0.42, colors[0])
  fill.addColorStop(1, 'transparent')
  g.fillStyle = fill
  g.strokeStyle = colors[2]
  g.lineWidth = Math.max(2, u * 0.009)
  g.fill()
  g.stroke()
}
function travel(mode, i, t, u, w, h) {
  const a = i * 2.39996
  const d = (i + 3) / 24
  switch (mode) {
    case 'pulse': return [Math.sin(a)**3 * u * .37, -(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*u*.012*(1+t)]
    case 'hatch': return [Math.cos(a) * d * u * t, Math.sin(a) * d * u * t + u * .35 * (1-t)]
    case 'hop': return [(d - .5) * w, u * (.23 - Math.abs(Math.sin(t * 10 - d * 5)) * .34)]
    case 'flare': return [Math.cos(a) * u * d * t * 1.4, Math.sin(a) * u * d * t * 1.4]
    case 'shore': case 'surf': case 'tsunami':
      return [((d - t * .5 + 1) % 1 - .5) * w, u * (.28 + Math.sin(a + t * 9) * .10)]
    case 'lanterns': return [(d - .5) * w, u * (.36 - t * (.22 + .2*Math.sin(a)))]
    case 'sigil': return [i % 2 ? Math.cos(a) * .52 * u : 0, i % 2 ? 0 : (d - .5) * .65 * u]
    case 'windows': return [((i % 5) - 2) * .15 * u, (Math.floor(i / 5) - 1.5) * .16 * u]
    case 'orbit': return [Math.cos(a + t * 3) * d * u*.7, Math.sin(a + t * 3) * d*u*.36]
    case 'portal': return [Math.cos(a + t * 7) * d * u * (1-t), Math.sin(a + t * 7) * d * u * (1-t)]
    case 'echo': return [Math.sin(d * 18 + t * 8) * w * .35, (d - .5) * h]
    case 'grin': return [Math.cos(d * Math.PI) * u * .40, Math.sin(d * Math.PI) * u * .36]
    case 'fall': return [(d - .5) * w, ((d + t * .8) % 1 - .5) * h]
    case 'snow': return [(d - .5 + Math.sin(t * 6+a)*.10) * w, ((d*3.7+t*.55)%1-.5)*h]
    case 'dash': return [(t - d - .05) * w * 1.6, (d - .5) * h * .65]
    case 'dance': return [Math.cos(a + t * 7) * d*u*.7, Math.sin(a + t * 7)*d*u*.4]
    case 'still': return [(d - .5) * w, Math.sin(a)*h*.29]
    case 'garland': return [(d - .5)*w, (Math.sin(d*Math.PI)*.26-.3)*h]
    case 'spiral': return [Math.cos(a + t * 8) * d*u, Math.sin(a + t * 8)*d*u]
    case 'sleigh': return [(t - d) * w, (.25 - t*.52+Math.cos(a)*.06)*h]
    case 'chime': return [Math.sin(t * 12 + a)*u*d*.55,(d-.5)*u*.7]
    case 'guide': return [Math.cos(a)*d*u*(1-t),Math.sin(a)*d*u*(1-t)-u*.14]
    default: return [Math.cos(a)*d*u*t,Math.sin(a)*d*u*t]
  }
}
export function drawEvent(g, id, s, p, u, w, h, t, calm) {
  const [symbol, mode] = eventScenes[id]
  const colors = mode === 'tsunami' || mode === 'surf' ? ['#15aebe', '#145a9c', '#bbf9ff'] : [s.a, s.b, s.c]
  const rise = calm ? .56 : p
  g.save()
  if (mode === 'tsunami' || mode === 'surf' || mode === 'shore') {
    const cross = mix(-w * .65, w * .38, between(rise,.1,.90))
    g.globalAlpha *= mode === 'tsunami' ? .92 : .64
    wave(g, cross, h * .30, w * .86, u, rise, colors, mode === 'tsunami')
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let i = 0; i < 22; i++) {
    const [x, y] = travel(mode, i, rise, u, w, h)
    g.fillStyle = colors[i % colors.length]
    g.font = Math.round(u * (.022 + (i % 5) * .011)) + 'px system-ui'
    g.fillText(symbol, x, y)
  }
  g.globalAlpha *= 1 - between(p, .53, .92)
  g.fillStyle = colors[0]
  g.strokeStyle = colors[2]
  g.lineWidth = Math.max(1, u * .004)
  const radius = u * (.05 + Math.sin(Math.PI * rise) * .11)
  const rotation = calm ? -Math.PI / 2 : (t * .43 - Math.PI / 2)
  star(g, 0, 0, radius, 5 + (s.k % 3), .34, rotation)
  g.fillStyle = '#080610'
  g.beginPath()
  g.arc(0, 0, radius * .35, 0, turn)
  g.fill()
  g.fillStyle = colors[2]
  g.font = Math.round(radius * .60) + 'px system-ui'
  g.fillText(symbol, 0, 0)
  g.restore()
}

// Project a rotated cube. Draw the visible faces farthest first.
function cube(g, radius, angle, colors, t, alpha) {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, z = i & 4 ? 1 : -1
    const rx = x * Math.cos(angle) + z * Math.sin(angle)
    const rz = z * Math.cos(angle) - x * Math.sin(angle)
    const ry = y * Math.cos(t) - rz * Math.sin(t)
    const depth = y * Math.sin(t) + rz * Math.cos(t)
    const perspective = 3 / (4.6 - depth)
    return [rx * perspective * radius, ry * perspective * radius, depth]
  })
  const faces = [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]
  faces.map((ids, i) => ({ face: ids.map(j => pts[j]), color: colors[i % colors.length] }))
    .sort((a,b) => a.face.reduce((n,v)=>n+v[2],0)-b.face.reduce((n,v)=>n+v[2],0))
    .forEach(({face,color})=>{
      g.beginPath()
      for (const [x,y] of face) g.lineTo(x,y)
      g.closePath()
      g.globalAlpha = alpha*.16
      g.fillStyle = color
      g.fill()
      g.globalAlpha = alpha*.80
      g.strokeStyle = color
      g.stroke()
    })
}
export function creatorScene(g, p, u, elapsed, calm) {
  const colors = ['#e8b0ff', '#5cfbff', '#ffaa5e', '#d74bff']
  const t = calm ? 1.4 : elapsed
  const rise = between(p,.05,.68)
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let i=0;i<96;i++) {
    const depth = (i / 96 + t * .29) % 1
    const a = i * 2.39996 + t * .3
    const d = u * .10 / Math.max(.08, 1 - depth)
    g.strokeStyle = colors[i % colors.length]
    g.lineWidth = u * (.001 + depth * .004)
    g.globalAlpha = .48 * depth * rise
    g.beginPath()
    g.moveTo(Math.cos(a)*d, Math.sin(a)*d)
    g.lineTo(Math.cos(a)*d*(1+depth*.54), Math.sin(a)*d*(1+depth*.54))
    g.stroke()
  }
  g.lineWidth = Math.max(1,u * .003)
  for (let i=0;i<5;i++){
    g.save()
    g.rotate(t*.19+i*turn/5)
    g.translate(u*(.22+.28*rise),0)
    cube(g,u*(.028+i*.003),t * 1.7+i,colors,t*.95, .58)
    g.restore()
  }
  g.lineWidth = Math.max(2,u*.005)
  cube(g,u*(.09 + .22 * rise + .031 * Math.sin(t*8)), t * 1.18, colors, t*.87, .98)
  g.restore()
}
export function equinoxScene(g, u, count, pulse, intense) {
  const invert = (count & 1) !== 0
  const ink = invert && intense ? '#08080b' : '#fafaff'
  const rim = invert && intense ? '#fff' : '#10101a'
  g.save()
  const rise = intense ? pulse : pulse * .34
  g.translate(0, rise * -.074 * u)
  g.rotate(Math.sin(count * 1.7) * rise * .13)
  for (let i=0;i<7;i++) {
    const r = u * (.12 + i * .047 + .045 * rise)
    g.lineWidth = Math.max(1, u * (.003 + .006 * rise))
    g.strokeStyle = i % 2 ? rim : ink
    g.beginPath()
    g.ellipse(0,0,r,r*(.72+i*.039),i*.17, i*.4, i*.4+turn*.81)
    g.stroke()
  }
  g.fillStyle = rim
  g.beginPath()
  g.arc(0,0,u*(.125+.02*rise),0,turn)
  g.fill()
  g.fillStyle = ink
  g.beginPath()
  g.arc(-u*.048,0,u*(.103+.02*rise),Math.PI*.53,Math.PI*1.47)
  g.arc(u*.043,0,u*(.102+.02*rise),Math.PI*1.47,Math.PI*.53)
  g.fill()
  g.restore()
}
export function fractures(g, u, elapsed, colors, intense, pulse) {
  g.save()
  const step = Math.floor(elapsed*7)
  g.translate(intense ? Math.sin(step*59)*pulse*u*.12 : 0, intense ? Math.cos(step*23)*pulse*u*.07 : 0)
  g.globalCompositeOperation = 'lighter'
  for (let i=0;i<23;i++){
    const angle = i * 2.39996 + step * (intense ? .22 : .021)
    const d = u*(.12+(i%7)*.056+pulse*.105)
    g.rotate(angle)
    g.fillStyle = colors[i%colors.length]
    g.globalAlpha = .18 + pulse * .37
    g.beginPath()
    g.moveTo(d, u*.018)
    g.lineTo(d + u*.42, -u*(.03 + (i%5)*.028))
    g.lineTo(d + u*.18, u*.039)
    g.closePath()
    g.fill()
    g.rotate(-angle)
  }
  g.restore()
}
export function geezerParticles(g, u, w, h, elapsed, colors, density) {
  const t = Math.max(0, elapsed - 5)
  if (!t) return
  const count = Math.round(20 + density * 1.3)
  for(let i=0;i<count;i++){
    const a = i * 2.39996 + t * .16
    const d = u * ((i * .319 + t * .31) % 1)
    g.globalAlpha = clamp(t*2) * (1 - d / u)
    g.fillStyle = colors[i%colors.length]
    g.fillRect(w/2+Math.cos(a)*d, h/2+Math.sin(a)*d, u*.008, u*.008)
  }
  g.globalAlpha = 1
}
