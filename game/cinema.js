import { art, item, track } from './catalog.js'
import { motifs } from './motifs.js'
import { palettes } from './palettes.js'
import { byEvent } from './calendar.js'
import { esc } from './views.js'

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const TAU = 2 * Math.PI
const clamp = (x) => Math.max(0, Math.min(x, 1))
const ease = (x) => 1 - (1 - clamp(x)) ** 3
const seed = (name) =>
  [...name].reduce((v, c) => Math.imul(v ^ c.codePointAt(0), 16777619) >>> 0, 2166136261)
const quiet = (o) => motion.matches || o.reduced || !o.quality
const rareColors = {
  destitBgImg: '#fb3636',
  unknownBgImg: '#994ad6',
  msfuBgImg: '#f02a48',
  equinoxBgImg: '#ddddff',
  h1diBgImg: '#e63b52',
  glitchedBgImg: '#04edc7',
  shenviiBgImg: '#ed92be',
  expBgImg: '#fb3d79',
}
const symbols = {
  heartBgImg: 'cutscene_heart',
  msfuBgImg: 'msfu_star',
  esteggBgImg: 'cutscene_star_easter',
  estbunBgImg: 'cutscene_star_easter',
}
export function sceneSpec(t, fools = false) {
  const r = t.r,
    k = seed(t.id),
    tier = r.pass
      ? 5
      : r.descended
        ? 4
        : r.rank >= 1e6
          ? 4
          : r.rank >= 1e5
            ? 3
            : r.rank >= 1e4 || r.event
              ? 2
              : 1
  const theme = byEvent.get(r.event)
  const motif = motifs[r.id] || {}
  const aliases = {
    sand: '#f0cb91',
    slate: '#94a6c4',
    emerald: '#17edbb',
    steel: '#6fa3d4',
    black: '#485173',
    navy: '#465fdb',
    indigo: '#9564ed',
  }
  const particles = motif.colors?.map((c) => aliases[c] || c)
  const [a, b, c, pattern] = palettes[r.id] || [
    rareColors[r.id] || theme?.color || 'hsl(' + (k % 360) + ' 78% 67%)',
    '#937bfa',
    '#fff1c2',
    k % 6,
  ]
  const cue =
    r.id === 'unknownBgImg'
      ? 'unknownCutscene'
      : r.id === 'expBgImg'
        ? 'exp_opening'
        : r.id === 'geezerBgGif'
          ? 'geezer_suspence'
          : r.id === 'polarrBgImg'
            ? 'polarr_suspence'
            : fools
              ? 'legacy-suspence'
              : r.event === 'halloween'
                ? 'scare_suspence'
                : tier >= 3
                  ? 'onemillionsuspence'
                  : tier === 2
                    ? 'big_suspence'
                    : 'suspence'
  const family = motif.sequence || ''
  const symbol =
    symbols[r.id] ||
    (family === 'A5Shenvii' || r.event
      ? 'cutscene_star_event'
      : tier >= 4 || family.startsWith('0') || family === 'A5H'
        ? 'cutscene_star_big'
        : tier === 1 || ['8', '9', '10', '11'].includes(family)
          ? 'cutscene_star_small'
          : 'cutscene_star')
  return {
    k,
    tier,
    a,
    b,
    c,
    pattern,
    cue: fools ? 'legacy-suspence' : motif.cue || cue,
    symbol,
    family,
    particles: particles || [a, b, c],
    duration: [0, 2350, 3050, 3900, 4950, 5900][tier],
    reveal: 0.42 + tier * 0.033,
  }
}

export class Mixer {
  constructor() {
    this.channels = {
      menu: new Audio(),
      music: new Audio(),
      scene: new Audio(),
      reveal: new Audio(),
      roll: new Audio(),
    }
    this.menuGain = 1
    for (const [id, a] of Object.entries(this.channels)) {
      a.loop = id === 'menu' || id === 'music'
      a.preload = 'none'
    }
  }
  configure(o) {
    this.o = o
    for (const [id, a] of Object.entries(this.channels))
      a.volume =
        (o.volume * o[id === 'reveal' ? 'scene' : id] * (id === 'menu' ? this.menuGain : 1)) / 10000
  }
  fadeInMenu() {
    this.inMenu = true
    this.menuGain = 0.015
    this.configure(this.o)
    this.unlock()
    const start = performance.now()
    const update = (time) => {
      const p = Math.min(1, (time - start) / 3600)
      this.menuGain = Math.max(0.015, p * p * (3 - 2 * p))
      this.channels.menu.volume = (this.o.volume * this.o.menu * this.menuGain) / 10000
      if (p < 1 && this.inMenu) requestAnimationFrame(update)
      else {
        this.menuGain = 1
        this.configure(this.o)
      }
    }
    requestAnimationFrame(update)
  }
  unlock() {
    if (!this.active) {
      this.active = true
      this.ambient()
    }
  }
  play(id, name) {
    const a = this.channels[id]
    if (!this.active || !name || document.hidden || !a.volume) {
      a.pause()
      return
    }
    if (a.dataset.name !== name) {
      a.dataset.name = name
      a.src = track(name)
    } else if (!a.loop) a.currentTime = 0
    if (a.paused) a.play().catch(() => {})
  }
  ambient() {
    const [id, name] = this.inMenu ? ['menu', this.eventMusic || 'mainEvent3'] : ['music', this.equipped]
    this.channels[this.inMenu ? 'music' : 'menu'].pause()
    this.play(id, this.busy ? null : name)
  }
  finish() {
    this.channels.scene.pause()
    this.channels.reveal.pause()
    this.busy = false
    this.ambient()
  }
  pause() {
    for (const a of Object.values(this.channels)) a.pause()
  }
}
function size(canvas, o) {
  const dpr = Math.min(devicePixelRatio, [1, 1, 1.5, 2][o.quality])
  canvas.width = Math.round(innerWidth * dpr)
  canvas.height = Math.round(innerHeight * dpr)
  return canvas.getContext('2d')
}
const stars = Array.from({ length: 360 }, (_, i) => ({
  x: Math.random(),
  y: Math.random(),
  z: Math.random(),
  i,
}))
function sparkle(g, x, y, r) {
  g.beginPath()
  g.moveTo(x, y - r)
  g.quadraticCurveTo(x, y, x + r * 0.8, y)
  g.quadraticCurveTo(x, y, x, y + r)
  g.quadraticCurveTo(x, y, x - r * 0.8, y)
  g.quadraticCurveTo(x, y, x, y - r)
  g.fill()
}
export class Sky {
  constructor(canvas) {
    this.canvas = canvas
    this.draw = this.draw.bind(this)
    this.slow = 0
    this.mult = 1
  }
  apply(o, cal) {
    this.o = o
    const e = o.decorations ? cal.active[0] : null
    this.events = o.decorations ? cal.active : []
    this.g = size(this.canvas, o)
    document.body.classList.toggle('minimal', !o.quality)
    document.body.classList.toggle('reduced', quiet(o))
    document.body.classList.toggle('contrast', o.contrast)
    document.body.style.setProperty('--accent', e?.color || '#c5b4ff')
    document.body.style.setProperty('--tint', e?.color || '#8153e5')
    document.documentElement.style.setProperty('--scale', o.scale / 100)
    this.last = -1000
    this.draw(performance.now())
  }
  draw(t) {
    cancelAnimationFrame(this.frame)
    const { o, g, canvas, events } = this
    if (!o || document.hidden) return
    if (!quiet(o) && o.particles) this.frame = requestAnimationFrame(this.draw)
    const interval = 1000 / Math.min(o.fps || 240, [0, 30, 60, 240][o.quality] || 60)
    if (t - this.last < interval - 1) return
    if (o.adapt && this.last >= 0) {
      this.slow = Math.max(0, this.slow + (t - this.last > interval * 2 + 6 ? 1 : -0.2))
      this.mult = this.slow > 16 ? 0.35 : 1
    } else this.mult = 1
    this.last = t
    const w = canvas.width,
      h = canvas.height
    g.clearRect(0, 0, w, h)
    const n = Math.floor((o.quality + 1) * o.particles * 0.9 * this.mult)
    if (quiet(o)) t = 0
    for (let i = 0; i < n; i++) {
      const p = stars[i],
        e = events[i % events.length],
        x = (p.x * w + t * p.z * 0.002) % w,
        y = (p.y * h + t * p.z * 0.001) % h
      g.globalAlpha = 0.38 + p.z * 0.4
      g.fillStyle = i % 4 ? '#a9c6ff' : '#ffdb94'
      if (i % 12 === 0) sparkle(g, x, y, 2 + p.z * 5)
      else g.fillRect(x, y, 1 + p.z, 1 + p.z)
      if (e && i % 5 === 0) {
        g.fillStyle = e.color
        g.globalAlpha = 0.36
        g.font = '900 ' + (11 + p.z * 7) + 'px OrbitIcons'
        g.fillText(
          {
            winter: '\uf2dc',
            christmas: '\uf1bb',
            valentines: '\uf004',
            halloween: '\uf6e2',
            summer: '\uf185',
            easter: '\uf7fb',
            fools: '\uf630',
          }[e.id],
          p.x * w,
          ((p.y * h + t * 0.018) % (h + 40)) - 15,
        )
      }
    }
    g.globalAlpha = 1
  }
}
export class Cinema {
  constructor(el, mixer) {
    this.el = el
    this.canvas = el.querySelector('canvas')
    this.text = el.querySelector('.credit')
    this.mixer = mixer
    this.queue = new Map()
    this.frame = this.frame.bind(this)
    el.querySelector('button').onclick = () => this.finish()
    el.oncancel = (e) => {
      e.preventDefault()
      this.finish()
    }
    el.onclose = () => {
      if (this.current && !el.open) this.finish()
    }
  }
  enqueue(t) {
    if (!this.current || t.id !== this.current.id) this.queue.set(t.id, t)
    this.next()
  }
  next() {
    if (this.current || !this.queue.size || document.hidden || this.blocked) return
    const t = (this.current = this.queue.values().next().value)
    this.queue.delete(t.id)
    const { r } = t
    const s = (this.spec = sceneSpec(t, this.fools))
    this.g = size(this.canvas, this.o)
    this.poster = new Image()
    this.poster.src = art(r)
    this.icon = new Image()
    this.icon.src = item(s.symbol)
    this.revealed = false
    this.text.innerHTML = r.pass
      ? '<img alt="Seasoned · Unnamed’s Pass Exclusive" src="art/seasoned.webp">'
      : '<div class="kicker">' +
        esc(r.name) +
        '</div><h2>' +
        esc(t.name === r.type ? r.name : t.name) +
        '</h2><p>' +
        esc(r.label) +
        '</p>'
    this.text.style.opacity = 0
    this.el.showModal()
    this.mixer.busy = true
    this.mixer.ambient()
    this.mixer.play('scene', s.cue)
    this.text.dataset.theme = r.event || r.bucket
    this.text.style.setProperty('--scene-color', s.a)
    this.start = performance.now()
    this.duration = quiet(this.o) ? 1650 : s.duration
    this.timer = setTimeout(() => this.finish(), this.duration + 250)
    this.last = -1000
    this.frame(this.start)
  }
  finish() {
    cancelAnimationFrame(this.animation)
    clearTimeout(this.timer)
    if (!this.current) return
    this.current = null
    this.el.close()
    this.text.replaceChildren()
    this.canvas.width = this.canvas.height = 1
    this.poster = this.icon = null
    this.mixer.finish()
    this.next()
  }
  clear() {
    this.queue.clear()
    this.finish()
  }
  frame(now) {
    const t = this.current
    if (!t) return
    const s = this.spec,
      o = this.o,
      elapsed = now - this.start
    const p = clamp(elapsed / this.duration)
    if (p >= 1) {
      this.finish()
      return
    }
    this.animation = requestAnimationFrame(this.frame)
    if (now - this.last < 1000 / (o.fps || 360) - 1) return
    this.last = now
    const calm = quiet(o),
      reveal = calm ? 1 : ease((p - s.reveal) * 6),
      fade = calm ? 1 : clamp((1 - p) * 9)
    if (reveal && !this.revealed) {
      this.revealed = true
      if (s.cue !== t.r.music) {
        this.mixer.channels.scene.pause()
        this.mixer.play('reveal', t.r.music || 'mainEvent2')
      }
    }
    const g = this.g,
      w = this.canvas.width,
      h = this.canvas.height,
      u = Math.min(w, h)
    g.fillStyle = '#050510'
    g.fillRect(0, 0, w, h)
    g.save()
    g.globalAlpha = fade
    g.translate(w / 2, h / 2)
    const zoom = calm ? 1 : 0.85 + 0.2 * ease(p * 2) + 0.08 * reveal
    g.scale(zoom, zoom)
    if (!o.safe && o.shake && !calm) g.translate(Math.sin(p * 88) * 3 * reveal * (1 - reveal), 0)
    if (this.poster.naturalWidth && !t.r.pass) {
      // Most legacy cards contain their own typography across the upper third.
      // Frame the lower portion behind live, accessible title text.
      const top = t.r.event ? 0.49 : 0.33
      const ratio = Math.max(w / this.poster.width, h / (this.poster.height * (1 - top))) * 1.2
      const iw = this.poster.width * ratio,
        ih = this.poster.height * ratio
      g.globalAlpha = (0.14 + 0.35 * reveal) * fade
      g.drawImage(this.poster, -iw / 2, (-ih * (1 + top)) / 2, iw, ih)
    }
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, u * 0.72)
    halo.addColorStop(0, '#030208')
    halo.addColorStop(0.52, s.a)
    halo.addColorStop(1, 'transparent')
    g.globalAlpha = (0.22 + (!calm && !o.safe && o.flash ? 0.16 * Math.sin(p * Math.PI) : 0)) * fade
    g.fillStyle = halo
    g.fillRect(-w, -h, w * 2, h * 2)
    const q = calm ? 0.65 : p,
      angle = (s.k % 628) / 100
    constellation(g, t.r, s, q, reveal, u, w, h, fade, calm)
    const layers = o.quality ? 1 + s.tier : 1
    for (let j = 0; j < layers; j++) {
      g.save()
      g.rotate(angle + j * 0.49 + (j % 2 ? 1 : -1) * q * 1.5)
      g.strokeStyle = [s.a, s.b, s.c][j % 3]
      g.globalAlpha = fade * 0.59 * (1 - reveal * 0.5)
      g.lineWidth = u * 0.0018
      g.setLineDash(j % 2 ? [2, 8] : [])
      const radius = u * (0.22 + 0.033 * j) * (0.7 + 0.3 * ease(q * 3) + reveal * 0.36)
      g.beginPath()
      if (s.pattern % 3 === 1) g.rect(-radius * 0.72, -radius * 0.72, radius * 1.44, radius * 1.44)
      else g.ellipse(0, 0, radius, radius * (s.pattern % 3 === 0 ? 0.58 : 1), 0, q, TAU - 0.3 + q)
      g.stroke()
      g.restore()
    }
    if (!calm) {
      const n = Math.round(Math.min(220, ((18 + 30 * s.tier) * o.particles) / 65))
      for (let i = 0; i < n; i++) {
        const z = stars[i],
          theta = TAU * z.x + angle + q * z.z
        const distance = u * (0.05 + z.y * 0.69) * (1 - 0.55 * ease(q * 2) + reveal * 1.2)
        const x = Math.cos(theta) * distance,
          y = Math.sin(theta) * distance
        g.fillStyle = s.particles[i % s.particles.length]
        g.globalAlpha = fade * (0.5 + 0.5 * z.z) * (1 - reveal * 0.56)
        const d = u * (0.003 + 0.009 * z.z)
        if (s.pattern % 2) g.fillRect(x, y, d * 0.7, d * 0.7)
        else sparkle(g, x, y, d)
      }
      if (this.icon.naturalWidth && reveal < 1) {
        const r = u * (0.05 + 0.12 * ease(p * 2.5) + reveal * 0.18)
        g.globalAlpha = 1 - reveal
        g.rotate(t.r.event === 'valentines' ? Math.sin(q * 5) * 0.18 : q * 2)
        g.drawImage(this.icon, -r, -r, r * 2, r * 2)
      }
    }
    g.restore()
    this.text.style.opacity = reveal * fade
    this.text.style.transform = 'scale(' + (0.84 + 0.16 * reveal) + ')'
  }
}

// Scene-specific choreography is a pure function of normalized elapsed time.
// Camera coordinates are centered, with u equal to the short screen edge.
function constellation(g, r, s, q, reveal, u, w, h, fade, calm) {
  const phase = q * TAU,
    k = s.k,
    lift = ease(q * 2),
    gap = (0.1 + 0.4 * reveal) * u
  g.save()
  g.globalAlpha = fade * (0.57 - 0.23 * reveal)
  g.lineWidth = Math.max(1, u / 500)
  g.strokeStyle = s.a
  g.fillStyle = s.b
  if (r.id === 'equinoxBgImg') {
    // A moving eclipse replaces the strobing black-and-white movie.
    const radius = u * (0.15 + 0.14 * lift)
    g.fillStyle = '#fafaff'
    g.beginPath()
    g.arc(0, 0, radius, 0, TAU)
    g.fill()
    g.fillStyle = '#040408'
    g.beginPath()
    g.arc((0.46 - lift * 0.46) * u, 0, radius * 0.98, 0, TAU)
    g.fill()
    g.fillStyle = '#fdffe9'
    g.fillRect(-w * 0.6, -u * 0.001, w * 1.2, u * 0.002)
  } else if (r.id === 'glitchedBgImg' || r.descended || r.id === 'alienBgImg' || r.id === 'expBgImg') {
    for (let i = 0; i < 32; i++) {
      const y = (i / 32 - 0.5) * h,
        x = Math.sin(i * k + phase) * w * 0.44
      g.fillStyle = i % 2 ? s.a : s.c
      g.fillRect(x, y, u * (0.03 + stars[i].z * 0.19), u * 0.002)
      if (i % 6 === 0) {
        g.font = '600 ' + u * 0.028 + 'px monospace'
        g.fillText(
          r.id === 'expBgImg' ? '902' : r.descended ? (r.id === 'unknownBgImg' ? 'ᔦᔦᔦ' : 'ƐƐƐ') : '404',
          x,
          y - u * 0.01,
        )
      }
    }
  } else if (r.event === 'summer') {
    for (let j = 0; j < 6; j++) {
      g.beginPath()
      for (let i = 0; i <= 80; i++) {
        const x = (i / 80 - 0.5) * w * 1.3
        g.lineTo(x, u * (0.23 + j * 0.03 + Math.sin((x / u) * 6 + phase + j * 0.6) * 0.06))
      }
      g.stroke()
    }
  } else if (r.event || r.id === 'fircraBgImg') {
    const glyph =
      { valentines: '\uf004', easter: '\uf7fb', halloween: '\uf6e2', christmas: '\uf2dc' }[r.event] ||
      '\uf005'
    g.font = '900 ' + Math.max(14, u * 0.036) + 'px OrbitIcons'
    g.fillStyle = s.a
    g.textAlign = 'center'
    for (let j = 0; j < 11; j++) {
      const a = phase * 0.29 + (TAU * j) / 11,
        d = u * (0.25 + reveal * 0.22 + 0.035 * Math.sin(phase + j))
      g.fillText(glyph, Math.cos(a) * d, Math.sin(a) * d)
    }
  } else if (s.family === 'BlackHole' || r.pass || r.id === 'orbitalBgImg' || r.id === 'orbBgImg') {
    g.rotate(-0.32)
    for (let j = 0; j < 8; j++) {
      g.strokeStyle = j % 2 ? '#ffbe5d' : s.b
      g.beginPath()
      g.ellipse(
        0,
        0,
        gap + u * (j * 0.027 + 0.12),
        u * (0.05 + j * 0.012),
        0,
        phase + j,
        phase + j + Math.PI * 1.6,
      )
      g.stroke()
    }
    g.fillStyle = '#03030b'
    g.beginPath()
    g.arc(0, 0, u * 0.15, 0, TAU)
    g.fill()
  } else if (s.tier >= 3) {
    g.rotate(phase * 0.17)
    for (let j = 0; j < 12; j++) {
      g.rotate(TAU / 12)
      g.beginPath()
      g.moveTo(0, gap)
      g.lineTo(u * 0.019, gap + 0.09 * u)
      g.lineTo(0, gap + (0.15 + stars[j].x * 0.15) * u)
      g.lineTo(-u * 0.019, gap + 0.09 * u)
      g.closePath()
      g.strokeStyle = j % 2 ? s.a : s.c
      g.stroke()
    }
  }
  if (!calm) {
    const stage = clamp(q / s.reveal)
    g.globalAlpha = fade * 0.55 * (1 - reveal)
    g.strokeStyle = s.c
    g.beginPath()
    g.arc(0, 0, u * (0.5 - 0.33 * ease(stage)), 0, TAU * stage)
    g.stroke()
  }
  g.restore()
}
