import { art, animatedArt, item, track } from './catalog.js'
import { motifs } from './motifs.js'
import { palettes } from './palettes.js'
import { byEvent } from './calendar.js'
import { song, beats } from './music.js'
import { spectacle, specialScene } from './spectacle.js'
import { artworkColors } from './art-colors.js'
import { creatorScene, drawEvent, equinoxScene, fractures, geezerParticles, hasEventScene } from './showpieces.js'
import { esc } from './views.js'
import { titleType } from './typography.js'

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
// Leave a short tail on stingers so even long reveals have continuous audio.
const cueEnd = { unknownCutscene: 3.8, geezer_suspence: 9.7, scare_suspence: 3.8, suspence: 7 }
const symbols = {
  heartBgImg: 'cutscene_heart',
  msfuBgImg: 'msfu_star',
  esteggBgImg: 'cutscene_star_easter',
  estbunBgImg: 'cutscene_star_easter',
}
export function sceneDuration(odds) {
  // Logarithmic growth through 50 billion. Equinox anchors the curve.
  const scale = Math.log(Math.max(2.5, odds) / 2.5) / Math.log(25000000 / 2.5)
  return Math.round(2100 + 11900 * scale ** 1.55)
}
export function sceneSpec(t, fools = false) {
  const r = t.r,
    k = seed(r.id)
  const odds = r.pass ? 1e8 : r.descended ? (r.id === 'unknownBgImg' ? 1e9 : 2e8) : r.rank
  const tier = [100, 1000, 10000, 100000, 1000000, 100000000, 1000000000].reduce(
    (n, floor) => n + Number(odds >= floor),
    1,
  )
  const geezer = r.id === 'geezerBgGif'
  const duration = geezer ? 9000 : r.creator ? 26000 : sceneDuration(odds)
  const theme = byEvent.get(r.event)
  const motif = motifs[r.id] || {}
  const fallback = palettes[r.id] || [
    rareColors[r.id] || theme?.color || 'hsl(' + (k % 360) + ' 78% 67%)',
    '#937bfa',
    '#fff1c2',
    k % 6,
  ]
  const [a, b, c] = artworkColors[r.id] ?? fallback
  const pattern = fallback[3]
  const family = motif.sequence || ''
  const music = song(r, fools)
  const intro = fools
    ? 'legacy-suspence'
    : r.id === 'unknownBgImg'
      ? 'unknownCutscene'
      : motif.cue || music
  const [start, accent] = beats[intro] || [0, 0]
  const seconds = duration / 1000
  const target = seconds * (0.33 + tier * 0.027)
  const entry = Math.max(start, accent - target)
  const hit = accent - entry
  const reveal = geezer ? 7.2 / 9 : r.creator ? .76 : hit >= seconds * 0.3 ? hit / seconds : target / seconds
  const symbol =
    symbols[r.id] ||
    (family === 'A5Shenvii'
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
    pattern: tier < 3 ? tier + 1 : pattern,
    cue: intro,
    entry,
    music,
    handoff: Math.min(reveal, ((cueEnd[intro] ?? Infinity) - entry) / seconds),
    special: specialScene(r.id),
    symbol,
    family,
    particles: [a, b, c],
    duration,
    reveal,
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
    for (const a of Object.values(this.channels)) a.preload = 'none'
  }
  setVolume(id) {
    const a = this.channels[id]
    // These two original masters have very quiet opening passages.
    const gain =
      id === 'menu' ? this.menuGain : a.dataset.name === 'fatre' || a.dataset.name === 'fro' ? 2 : 1
    const channel = this.o[id === 'reveal' ? 'scene' : id] / 100
    a.volume = (this.o.volume / 100) * (1 - (1 - channel) ** gain)
  }
  configure(o) {
    this.o = o
    for (const id in this.channels) this.setVolume(id)
  }
  fadeInMenu(name) {
    this.menuMusic = name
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
    this.active = true
    this.ambient()
  }
  play(id, name, start = beats[name]?.[0] || 0) {
    const a = this.channels[id]
    if (!this.active || !name || (document.hidden && id !== 'roll') || !a.volume) {
      a.pause()
      return
    }
    const changed = a.dataset.name !== name || !!a.error
    if (changed) {
      a.dataset.name = name
      this.setVolume(id)
      a.src = track(name)
    }
    a.loop = id === 'menu' || id === 'music' || (id === 'reveal' && name === 'polarr')
    if (changed || !a.loop || id === 'reveal') a.currentTime = start
    if (a.paused || changed)
      a.play().catch((error) => {
        if (error.name !== 'AbortError') console.warn('Playback failed', name, error.name)
      })
    return id
  }
  ambient() {
    const [id, name] = this.inMenu
      ? ['menu', this.menuMusic || 'mainEvent3']
      : ['music', this.equipped]
    this.channels[this.inMenu ? 'music' : 'menu'].pause()
    this.play(id, this.busy ? null : name)
  }
  finish(name, channel) {
    // Auto Roll can equip a newer title while a reveal is still open.
    if (channel && name === this.equipped) {
      const playing = this.channels[channel]
      this.channels[channel] = this.channels.music
      this.channels.music = playing
      this.setVolume(channel)
      this.setVolume('music')
    }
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
    this.motionArt = document.createElement('img')
    this.motionArt.className = 'scene-motion'
    this.motionArt.alt = ''
    this.motionArt.hidden = true
    this.canvas.before(this.motionArt)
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
  enqueue(t, rolled = false) {
    const queued = t.id === this.current?.t.id ? this.current : this.queue.get(t.id)
    if (queued) queued.rolled ||= rolled
    else this.queue.set(t.id, { t, rolled })
    this.next()
  }
  next() {
    if (this.current || !this.queue.size || document.hidden || this.blocked) return
    this.current = this.queue.values().next().value
    const { t } = this.current
    this.queue.delete(t.id)
    const { r } = t
    const s = (this.spec = sceneSpec(t, this.fools))
    this.g = size(this.canvas, this.o)
    const animation = animatedArt(r)
    this.motionArt.hidden = quiet(this.o) || this.o.safe || r.id === 'geezerBgGif' || animation === art(r)
    this.motionArt.style.opacity = 0
    if (!this.motionArt.hidden) this.motionArt.src = animation
    this.icon = new Image()
    this.icon.src = item(s.symbol)
    this.revealed = false
    this.text.innerHTML = r.pass
      ? '<img alt="Seasoned · Unnamed’s Pass Exclusive" src="art/seasoned.webp">'
      : '<div class="kicker">' +
        esc(r.name) +
        '</div><h2 class="aura-type" style="' + titleType(t) + '">' +
        esc(t.name === r.type ? r.name : t.name) +
        '</h2><p>' +
        esc(r.label) +
        '</p>'
    this.text.style.opacity = 0
    this.el.showModal()
    this.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, easing: 'linear' })
    this.onPlayback?.(true)
    this.mixer.busy = true
    this.mixer.ambient()
    const channel = this.mixer.play('scene', s.cue, s.entry)
    this.songChannel = s.cue === s.music ? channel : null
    this.text.dataset.theme = r.event || r.bucket
    this.text.style.setProperty('--scene-color', s.a)
    this.start = performance.now()
    this.duration = quiet(this.o) && r.id !== 'geezerBgGif' ? 1650 : s.duration
    this.timer = setTimeout(() => this.finish(), this.duration)
    this.last = -1000
    this.frame(this.start)
  }
  finish(keepMusic = true) {
    cancelAnimationFrame(this.animation)
    clearTimeout(this.timer)
    if (!this.current) return
    const name = keepMusic && this.current.rolled ? this.spec.music : null
    this.current = null
    this.el.close()
    this.motionArt.hidden = true
    this.motionArt.removeAttribute('src')
    this.text.replaceChildren()
    this.canvas.width = this.canvas.height = 1
    this.icon = null
    this.mixer.finish(name, this.songChannel)
    this.next()
    if (!this.current) this.onPlayback?.(false)
  }
  clear(keepMusic = false) {
    this.queue.clear()
    this.finish(keepMusic)
  }
  frame(now) {
    const t = this.current?.t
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
    const calm = quiet(o), seconds = elapsed / 1000,
      geezer = t.r.id === 'geezerBgGif',
      reveal = calm && !geezer ? 1 : ease((p - s.reveal) * 6),
      fade = calm ? 1 : clamp((1 - p) * 9)
    if ((calm || p >= s.handoff) && !this.revealed) {
      this.revealed = true
      if (s.cue !== s.music) {
        this.mixer.channels.scene.pause()
        this.songChannel = this.mixer.play('reveal', s.music)
      }
    }
    const g = this.g,
      w = this.canvas.width,
      h = this.canvas.height,
      u = Math.min(w, h)
    g.clearRect(0, 0, w, h)
    if (seconds < 1) return
    if (!this.motionArt.hidden) this.motionArt.style.opacity = .24 * ease((seconds - 1) * 1.5)
    if (geezer) {
      geezerParticles(g, u, w, h, seconds, s.particles, calm ? 0 : o.particles)
      this.text.style.opacity = reveal * fade
      this.text.style.transform = 'none'
      return
    }
    g.save()
    g.globalAlpha = fade
    g.translate(w / 2, h / 2)
    const build = clamp(p / s.reveal)
    const pull = s.tier >= 6 ? Math.sin(build ** 4 * Math.PI) * 0.13 : 0
    const zoom = calm ? 1 : 0.85 + 0.2 * ease(p * 2) + 0.08 * reveal - pull
    g.scale(zoom, zoom)
    if (!o.safe && o.shake && !calm) g.translate(Math.sin(p * 88) * 3 * reveal * (1 - reveal), 0)
    const equinox = t.r.id === 'equinoxBgImg'
    const abomination = t.r.id === 'aboBgImg'
    const event = hasEventScene(t.r.id)
    const intense = !calm && !o.safe && o.flash
    const audio = this.mixer.channels.scene
    // Equinox's opening percussion is about 179 BPM. Use the playing track
    // as the clock so buffering and playback offsets do not move the visual beat.
    const trackTime = audio.dataset.name === 'equinox' && !audio.paused
      ? audio.currentTime
      : (equinox ? s.entry : 0) + seconds
    const beat = Math.max(0, (trackTime - .05) / .335)
    const pulse = calm ? .25 : Math.exp(-5.5 * (beat % 1))
    if (t.r.creator) creatorScene(g, p, u, seconds, calm)
    if (event) drawEvent(g, t.r.id, s, p, u, w, h, seconds, calm)
    if (equinox) equinoxScene(g, u, Math.floor(beat / 2), pulse, intense)
    if (abomination) fractures(g, u, seconds, s.particles, intense, pulse)
    const q = calm ? 0.65 : p,
      angle = (s.k % 628) / 100
    const bespoke = event || equinox || t.r.creator
    if (!bespoke && !s.special && s.tier > 1) constellation(g, t.r, s, q, reveal, u, w, h, fade, calm)
    if (!bespoke && (s.special || s.tier >= 3)) spectacle(g, t, s, q, reveal, u, w, h, fade, calm)
    const layers = s.special || bespoke ? 0 : s.tier >= 6 ? 3 : s.tier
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
        const distance =
          u * ((s.special ? 0.36 : 0.05) + z.y * 0.69) * (1 - 0.55 * ease(q * 2) + reveal * 1.2)
        const x = Math.cos(theta) * distance,
          y = Math.sin(theta) * distance
        g.fillStyle = s.particles[i % s.particles.length]
        g.globalAlpha = fade * (0.5 + 0.5 * z.z) * (1 - reveal * 0.56)
        const d = u * (0.003 + 0.009 * z.z)
        if (s.pattern % 2) g.fillRect(x, y, d * 0.7, d * 0.7)
        else sparkle(g, x, y, d)
      }
      if ((!bespoke && !s.special || t.r.id === 'msfuBgImg') && this.icon.naturalWidth && reveal < 1) {
        const r = u * (0.05 + 0.12 * ease(p * 2.5) + reveal * 0.18)
        g.globalAlpha = 1 - reveal
        g.rotate(t.r.event === 'valentines' ? Math.sin(q * 5) * 0.18 : q * 2)
        g.drawImage(this.icon, -r, -r, r * 2, r * 2)
      }
    }
    g.restore()
    if (s.tier >= 6 && !calm) {
      const bar = h * (0.035 + 0.055 * build) * (1 - reveal)
      g.fillStyle = '#03040b'
      g.fillRect(0, 0, w, bar)
      g.fillRect(0, h - bar, w, bar)
    }
    this.text.style.opacity = reveal * fade
    const bob = equinox && !calm ? -pulse * (intense ? 22 : 7) : 0
    this.text.style.transform = 'translateY(' + bob + 'px) scale(' + (0.84 + 0.16 * reveal) + ')'
    this.text.style.textShadow = '0 2px 10px #000, 0 0 50px ' + s.a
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
  } else if (r.id === 'alienBgImg') {
    g.font = '600 ' + u * 0.028 + 'px monospace'
    for (let i = 0; i < 32; i++) {
      const y = (i / 32 - 0.5) * h,
        x = Math.sin(i * k + phase) * w * 0.44
      g.fillStyle = i % 2 ? s.a : s.c
      g.fillRect(x, y, u * (0.03 + stars[i].z * 0.19), u * 0.002)
      if (i % 6 === 0) g.fillText('404', x, y - u * 0.01)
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
  } else if (s.family === 'BlackHole' || r.pass || r.id === 'orbitalBgImg') {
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
