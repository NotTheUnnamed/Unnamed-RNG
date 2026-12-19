import { art, animatedArt, item, track } from './catalog.js'
import { motifs } from './motifs.js'
import { palettes } from './palettes.js'
import { byEvent } from './calendar.js'
import { song, beats } from './music.js'
import { spectacle, specialScene } from './spectacle.js'
import { creatorScene, supporterScene } from './exclusive-scenes.js'
import { drawTitleScene, titleChoreography } from './title-scenes.js'
import { artworkColors } from './art-colors.js'
import { drawEvent, equinoxScene, fractures, geezerParticles, hasEventScene } from './showpieces.js'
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
const exclusive = {
  creator: { draw: creatorScene, duration: 26000, drop: 35.1, lead: 36 * 60 / 110 },
  supporter: { draw: supporterScene, duration: 18000, drop: beats.Petrichor[1], lead: 32 * 60 / 174 },
}
function sceneMode(r) {
  const odds = r.rank
  if (r.pass || r.discord || r.descended || odds < 100 || odds >= 1e9) return 'classic'
  if (odds < 1000) return 'tiny'
  if (odds < 100000) return 'classic'
  if (odds < 1e6) return 'advanced'
  if (odds < 1e7) return 'extreme'
  return odds < 1e8 ? 'title' : 'title-full'
}
export function sceneDuration(odds) {
  // Logarithmic growth through 50 billion. Equinox anchors the curve.
  const scale = Math.log(Math.max(2.5, odds) / 2.5) / Math.log(25000000 / 2.5)
  return Math.round(2100 + 11900 * scale ** 1.55)
}
export function sceneSpec(t, fools = false) {
  const r = t.r,
    k = seed(r.id)
  const mode = sceneMode(r)
  const show = exclusive[r.id]
  const odds = r.pass ? 1e8 : r.descended ? (r.id === 'unknownBgImg' ? 1e9 : 2e8) : r.rank
  const tier = [100, 1000, 10000, 100000, 1000000, 100000000, 1000000000].reduce(
    (n, floor) => n + Number(odds >= floor),
    1,
  )
  const geezer = r.id === 'geezerBgGif'
  let duration = show?.duration ?? (geezer ? 9000 : sceneDuration(odds))
  if (mode === 'tiny') duration = 920
  else if (mode === 'advanced') duration += 450
  else if (mode === 'extreme') duration += 1300
  else if (mode === 'title') duration = 15300
  else if (mode === 'title-full') duration = 22300
  const theme = byEvent.get(r.event)
  const motif = motifs[r.id] || {}
  const fallback = palettes[r.id] || [
    rareColors[r.id] || theme?.color || 'hsl(' + (k % 360) + ' 78% 67%)',
    '#937bfa',
    '#fff1c2',
    k % 6,
  ]
  const colors = artworkColors[r.id] ?? fallback
  const titleScene = mode === 'title' || mode === 'title-full' ? titleChoreography(t, colors, seed(t.id || r.id)) : null
  const [a, b, c] = titleScene?.colors ?? colors
  const family = motif.sequence || ''
  const music = song(r, fools)
  let intro = titleScene || mode === 'tiny' ? music : motif.cue || music
  if (r.id === 'unknownBgImg') intro = 'unknownCutscene'
  if (fools && !show && mode !== 'tiny') intro = 'legacy-suspence'
  const [start, accent] = beats[intro] || [0, 0]
  const seconds = duration / 1000
  const lead = mode === 'title-full' ? .52 : mode === 'title' ? .48 : .33 + tier * .027
  const target = show?.lead ?? seconds * lead
  const drop = show?.drop ?? (fools ? undefined : titleScene?.accent) ?? accent
  const entry = Math.max(start, drop - target)
  const hit = drop - entry
  const reveal = geezer ? 7.2 / 9 : hit >= seconds * 0.3 ? hit / seconds : target / seconds
  const symbol = tier >= 6 ? null
    : tier === 5 ? 'cutscene_star_big'
    : tier === 4 ? 'cutscene_star'
    : 'cutscene_star_small'
  return {
    k,
    tier,
    mode,
    titleScene,
    a,
    b,
    c,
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

function creditMarkup(t, spec) {
  const { r } = t
  if (r.pass || r.discord) return '<img alt="' + esc(r.name + ' · ' + r.label) + '" src="' + art(r) + '">'
  const heading = '<h2 class="aura-type" style="' + titleType(t) + '">' + esc(t.name === r.type ? r.name : t.name) + '</h2>'
  const label = '<p>' + esc(r.label) + '</p>'
  if (spec.mode === 'tiny')
    return '<img alt="" src="' + item(spec.symbol) + '"><div>' + heading + label + '</div>'
  if (spec.titleScene) return '<img alt="" src="' + art(r) + '">' + heading + label
  return '<div class="kicker">' + esc(r.name) + '</div>' + heading + label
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
    const tiny = s.mode === 'tiny'
    this.el.dataset.scene = s.mode
    this.canvas.hidden = tiny
    if (!tiny) this.g = size(this.canvas, this.o)
    const animation = tiny || s.titleScene ? null : animatedArt(r)
    this.motionArt.hidden = !animation || quiet(this.o) || this.o.safe || r.id === 'geezerBgGif' || animation === art(r)
    this.motionArt.style.opacity = 0
    if (!this.motionArt.hidden) this.motionArt.src = animation
    this.icon = !tiny && s.symbol ? new Image() : null
    if (this.icon) this.icon.src = item(s.symbol)
    this.revealed = false
    this.text.innerHTML = creditMarkup(t, s)
    this.text.style.opacity = 0
    this.text.hidden = true
    this.el.showModal()
    if (!tiny)
      this.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: quiet(this.o) ? 0 : 380, easing: 'linear' })
    this.onPlayback?.(true)
    this.mixer.busy = true
    this.mixer.ambient()
    const channel = this.mixer.play('scene', s.cue, s.entry)
    this.songChannel = s.cue === s.music ? channel : null
    this.text.dataset.theme = r.discord ? r.id : r.event || r.bucket
    this.text.style.setProperty('--scene-color', s.a)
    this.start = performance.now()
    this.duration = quiet(this.o) ? Math.min(1650, s.duration) : s.duration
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
      reveal = calm ? 1 : ease((p - s.reveal) * 6),
      fade = calm ? 1 : clamp((1 - p) * 9)
    if ((calm || p >= s.handoff) && !this.revealed) {
      this.revealed = true
      if (s.cue !== s.music) {
        this.mixer.channels.scene.pause()
        this.songChannel = this.mixer.play('reveal', s.music)
      }
    }
    if (s.mode === 'tiny') {
      this.text.hidden = false
      this.text.style.opacity = calm ? 1 : ease(p * 8) * fade
      this.text.style.transform = calm ? 'none' : 'translateY(' + (1 - ease(p * 8)) * 4 + 'px)'
      this.text.style.textShadow = ''
      return
    }
    const g = this.g,
      w = this.canvas.width,
      h = this.canvas.height,
      u = Math.min(w, h)
    g.clearRect(0, 0, w, h)
    this.text.hidden = reveal === 0
    if (s.titleScene) {
      const channel = this.mixer.channels.scene
      const playing = channel.dataset.name === s.cue && !channel.paused && channel.readyState >= 2
      const audioTime = channel.currentTime - s.entry
      const time = playing && Math.abs(audioTime - seconds) < 1 ? Math.max(0, audioTime) : seconds
      const impact = s.reveal * s.duration / 1000
      const show = calm ? 1 : ease((time - impact) * (s.mode === 'title-full' ? 1.28 : 1.95))
      this.text.hidden = !calm && time < impact
      this.text.style.opacity = show * fade
      this.text.style.transform = calm ? 'none' : 'scale(' + (.94 + .06 * show) + ')'
      this.text.style.textShadow = ''
      drawTitleScene(g, w, h, calm ? impact + .85 : time, impact, fade, s, o, calm)
      return
    }
    if (t.r.discord) {
      const channel = this.mixer.channels.scene
      const playing = channel.dataset.name === s.music && !channel.paused && channel.readyState >= 2
      const audioTime = channel.currentTime - s.entry
      const time = playing && Math.abs(audioTime - seconds) < 1 ? Math.max(0, audioTime) : seconds
      const impact = s.reveal * s.duration / 1000
      this.text.hidden = !calm && time < impact
      this.text.style.opacity = calm ? 1 : ease((time - impact) * 1.8) * fade
      this.text.style.transform = 'none'
      this.text.style.textShadow = 'none'
      exclusive[t.r.id].draw(g, w, h, calm ? impact + 3 : time, impact, fade, o, calm)
      return
    }
    if (!this.motionArt.hidden) this.motionArt.style.opacity = .24 * reveal
    if (geezer && !calm) geezerParticles(g, u, w, h, seconds, s.particles, o.particles)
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
    const q = calm ? 0.65 : p
    spectacle(g, t, s, q, reveal, u, w, h, fade, calm, o.particles)
    if (event) drawEvent(g, t.r.id, s, p, u, w, h, seconds, calm)
    if (equinox) equinoxScene(g, u, calm ? 0 : Math.floor(beat / 2), pulse, intense)
    if (abomination) fractures(g, u, calm ? 0 : seconds, s.particles, intense, pulse)
    if (t.r.id === 'alienBgImg' || t.r.id === 'orbitalBgImg' || t.r.pass || s.family === 'BlackHole')
      constellation(g, t.r, s, q, reveal, u, w, h, fade)
    if (!calm && s.tier < 6) {
      const n = Math.round(([0, 8, 18, 40, 85, 165][s.tier] * o.particles) / 65)
      for (let i = 0; i < n; i++) {
        const z = stars[i]
        const theta = TAU * z.x + q * z.z * s.tier
        const distance = u * (0.12 + z.y * 0.7) * (1 - 0.5 * build + reveal * 1.28)
        g.fillStyle = s.particles[i % 3]
        g.globalAlpha = fade * (0.46 + 0.52 * z.z) * (1 - reveal * 0.4)
        sparkle(g, Math.cos(theta) * distance, Math.sin(theta) * distance, u * (0.002 + 0.007 * z.z))
      }
      if (this.icon?.naturalWidth && reveal < 1) {
        const r = u * (0.07 + 0.028 * s.tier) * (0.4 + 0.6 * ease(build) + 0.9 * reveal)
        g.globalAlpha = fade * (1 - reveal)
        g.rotate([0, 0, 0.15, 1.57, -0.79, 2.36][s.tier] * (1 - ease(build)) + reveal * 0.5)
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
function constellation(g, r, s, q, reveal, u, w, h, fade) {
  const phase = q * TAU
  const gap = (0.1 + 0.4 * reveal) * u
  g.save()
  g.globalAlpha = fade * (0.57 - 0.23 * reveal)
  g.lineWidth = Math.max(1, u / 500)
  g.strokeStyle = s.a
  if (r.id === 'alienBgImg') {
    g.font = '600 ' + u * 0.028 + 'px monospace'
    for (let i = 0; i < 32; i++) {
      const y = (i / 32 - 0.5) * h,
        x = Math.sin(i * s.k + phase) * w * 0.44
      g.fillStyle = i % 2 ? s.a : s.c
      g.fillRect(x, y, u * (0.03 + stars[i].z * 0.19), u * 0.002)
      if (i % 6 === 0) g.fillText('404', x, y - u * 0.01)
    }
  } else {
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
  }
  g.restore()
}
