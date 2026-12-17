// Petrichor's opening build runs for 32 beats before the first drop.
// Coordinates are relative to the short edge, so the jewel also fits portrait screens.
const tau = Math.PI * 2
const gold = '#ffd58a', ice = '#57ddff', violet = '#ae73ff'
const colors = [ice, violet, gold, '#fff7dd']
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))

function bloom(g, x, y, radius, color, alpha) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(.13, color)
  gradient.addColorStop(1, 'transparent')
  g.globalAlpha = alpha
  g.fillStyle = gradient
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

// Four mirrored curtains of light, each made from a fan of cubic curves.
function aurora(g, w, h, t, energy, burst, fade, quality) {
  const n = 12 + 6 * quality
  for (let i = 0; i < 4; i++) {
    g.save()
    g.scale(i % 2 ? -1 : 1, i < 2 ? 1 : -1)
    const color = i === 0 || i === 3 ? ice : violet
    const y = .11 * Math.sin(t * .82 + i) + burst * .23
    bloom(g, w * .37, h * .41, .65, color, fade * (.1 + .18 * energy))
    for (let j = 0; j < n; j++) {
      const f = j / n
      g.globalAlpha = fade * (j % 6 === 0 ? .42 : .1 + .17 * f)
      g.strokeStyle = j === n - 1 ? gold : color
      g.lineWidth = j % 6 === 0 ? .0014 : .0038
      g.beginPath()
      g.moveTo(w * .63, h * (.2 + f * .4) + y)
      g.bezierCurveTo(w * .29, -.11 + y + f * .5, .28, h * .71 - f * .25,
        -.06 - .15 * f, h * .61 + y)
      g.stroke()
    }
    g.restore()
  }
}

// The orbit plane tilts through the camera. Split each arc at its depth
// crossings so its front half can pass in front of the rotating jewel.
function orbits(g, t, phase, radius, fade, front) {
  for (let i = 0; i < 5; i++) {
    g.save()
    g.rotate(i * tau / 5 + t * .26)
    const r = radius * (1 + i * .035)
    const height = r * (.38 + .21 * Math.sin(t * .71 + i))
    const a = (phase + i * 1.27) % tau
    const from = front ? 0 : Math.PI
    const color = colors[i % colors.length]
    g.globalAlpha = fade * (front ? .73 : .4)
    g.strokeStyle = color
    g.lineWidth = .0014
    g.beginPath()
    g.ellipse(0, 0, r, height, 0, from, from + Math.PI)
    g.stroke()
    if ((a < Math.PI) === front) {
      for (let j = 0; j < 15; j++) {
        const f = j / 15
        g.lineWidth = .005 * (1 - f)
        g.globalAlpha = fade * (1 - f)
        g.beginPath()
        g.ellipse(0, 0, r, height, 0, a - f - .07, a - f)
        g.stroke()
      }
      bloom(g, Math.cos(a) * r, Math.sin(a) * height, .028, color, fade)
    }
    g.restore()
  }
}

// Project two beveled octagons and their tips. Painter's order keeps the
// facet edges crisp as the crystal spins and breaks apart on the downbeat.
function jewel(g, yaw, tilt, scale, scatter, fade) {
  const project = (x, y, z) => {
    const v = y * Math.cos(tilt) - z * Math.sin(tilt)
    const depth = y * Math.sin(tilt) + z * Math.cos(tilt)
    const size = scale * 4 / (4 - depth)
    return [x * size, v * size, depth]
  }
  const ring = (y, rotation) => Array.from({ length: 8 }, (_, i) => {
    const a = i * tau / 8 + rotation
    return project(Math.cos(a) * .64, y, Math.sin(a) * .64)
  })
  const top = project(0, -1, 0), bottom = project(0, 1, 0)
  const a = ring(-.14, yaw), b = ring(.14, yaw + tau / 16)
  const faces = []
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    faces.push([top, a[i], a[j]], [a[i], a[j], b[i]], [b[i], b[j], a[j]], [bottom, b[i], b[j]])
  }
  g.save()
  g.globalCompositeOperation = 'source-over'
  g.rotate(.22 * Math.sin(yaw * .55))
  const depth = (f) => f[0][2] + f[1][2] + f[2][2]
  const shards = faces.map((face, i) => ({ face, i, z: depth(face) }))
  shards.sort((a, b) => a.z - b.z)
  for (const { face, i, z } of shards) {
    const [a, b, c] = face
    const angle = i * 2.4
    g.save()
    const distance = scatter * (1.2 + .37 * Math.sin(i))
    g.translate(Math.cos(angle) * distance, Math.sin(angle) * distance)
    g.rotate(scatter * (i % 7 - 3))
    const fill = g.createLinearGradient(a[0], a[1], c[0], c[1])
    fill.addColorStop(0, '#fff8c7')
    fill.addColorStop(.38, z > .68 ? '#ffca68' : '#ad5a36')
    fill.addColorStop(.78, i % 3 === 0 ? '#8b65df' : '#622b23')
    fill.addColorStop(1, i % 2 ? ice : gold)
    g.fillStyle = fill
    g.globalAlpha = fade
    g.beginPath()
    g.moveTo(a[0], a[1])
    g.lineTo(b[0], b[1])
    g.lineTo(c[0], c[1])
    g.closePath()
    g.fill()
    g.lineWidth = .0018
    g.strokeStyle = '#ffedaf'
    g.stroke()
    g.restore()
  }
  g.restore()
}

export function supporterScene(g, width, height, t, impact, fade, o, calm) {
  const u = Math.min(width, height)
  const w = width / u, h = height / u
  const build = clamp(t / impact), dt = t - impact
  const surge = build ** 5
  const phase = t * 1.34 + surge * 7
  const burst = 1 - (1 - clamp(dt / 1.3)) ** 3
  const collapse = smooth((dt + .76) / .68)
  const pulse = !calm && !o.safe && o.flash ? Math.exp(-6 * ((build * 32) % 1)) : 0
  g.save()
  g.translate(width / 2, height / 2)
  g.scale(u, u)
  g.globalCompositeOperation = 'lighter'
  bloom(g, 0, 0, .81, '#3921a1', fade * .43)
  aurora(g, w, h, t, surge, burst, fade, o.quality)
  const count = calm ? 0 : Math.round(o.particles * (2 + o.quality))
  for (let i = 0; i < count; i++) {
    const z = (i * .314159 + t * .14 + surge * .72 + burst) % 1
    const a = i * 2.4 + t * .09
    const r = (.09 + z ** 3) * (1 + burst * .48)
    const x = Math.cos(a), y = Math.sin(a)
    const length = .002 + z ** 3 * (.012 + .16 * surge + .24 * burst) * (1 - burst * .8)
    g.strokeStyle = colors[i % 4]
    g.lineWidth = .0008 + z * .0023
    g.globalAlpha = fade * Math.sin(Math.PI * z) ** 2
    g.beginPath()
    g.moveTo(x * r, y * r)
    g.lineTo(x * (r + length), y * (r + length))
    g.stroke()
  }
  if (dt < 1.3) {
    const radius = (.18 + .12 * smooth(t / 3) + .03 * surge) * (1 - .86 * collapse)
    bloom(g, 0, 0, .38 + .08 * pulse, '#804eff', fade * (.44 + .3 * surge))
    g.save()
    g.rotate(-t * .18 - surge)
    for (let band = 0; band < 3; band++) {
      const r = (.34 + band * .056) * (1 - .88 * collapse) + burst
      g.globalAlpha = fade * smooth(t / 2 - band * .34) * (1 - burst)
      g.strokeStyle = band === 1 ? gold : violet
      g.lineWidth = band === 1 ? .0025 : .001
      g.beginPath()
      g.arc(0, 0, r, 0, tau)
      g.stroke()
      for (let i = 0; i < 96; i++) {
        g.rotate(tau / 96)
        g.fillStyle = i % 8 ? colors[band] : '#fff6cc'
        g.fillRect(-.001, r + .005, .002, i % 8 ? .007 : .022)
      }
    }
    g.restore()
    const alpha = fade * smooth(t * 1.3) * (1 - burst)
    orbits(g, t, phase, radius, alpha, false)
    jewel(g, phase * .64, .33 * Math.sin(t), .19 * (.58 + .42 * build) * (1 - .77 * collapse),
      burst, alpha)
    orbits(g, t, phase, radius, alpha, true)
  }
  if (dt > -.8) {
    const light = fade * collapse * (1 - burst)
    bloom(g, 0, 0, .21 + burst, gold, light * (.7 + pulse * .3))
    g.save()
    g.scale(1, .026)
    bloom(g, 0, 0, 1.1, '#ffffff', light)
    g.restore()
    for (let i = 0; i < 6; i++) {
      const wave = clamp((dt - i * .105) / 1.45)
      g.globalAlpha = fade * (1 - wave)
      g.lineWidth = .012 * (1 - wave) + .001
      g.strokeStyle = colors[i % 3]
      g.beginPath()
      g.arc(0, 0, wave * 1.45, 0, tau)
      g.stroke()
    }
  }
  g.restore()
}

// Creator: the two halves of a tesseract exchange places as it turns in XW.
// Project 4D to 3D, then rotate in 3D and project into the camera.
const spectrum = ['#4fffe9', '#607fff', '#ed4bff', '#ff8a56', '#ffe498']
function tesseract(g, a, r, alpha, detail) {
  const ca = Math.cos(a), sa = Math.sin(a)
  const cb = Math.cos(a * .63), sb = Math.sin(a * .63)
  const cc = Math.cos(a * .38), sc = Math.sin(a * .38)
  const vertices = []
  for (let i = 0; i < 16; i++) {
    const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1
    const z = i & 4 ? 1 : -1, w = i & 8 ? 1 : -1
    const size = 2 / (3.2 - x * sa - w * ca)
    const rx = (x * ca - w * sa) * size
    const depth = rx * sb + z * cb * size
    const rz = y * size * sc + depth * cc
    const d = r * 3.2 / (4 - rz)
    vertices.push([(rx * cb - z * size * sb) * d, (y * size * cc - depth * sc) * d, rz])
  }
  g.save()
  g.rotate(a * .23)
  for (let i = 0; i < 16; i++) {
    const [x, y, z] = vertices[i]
    if (detail) bloom(g, x, y, .012 + .005 * (1 + z), spectrum[i % 5], alpha * .9)
    for (let axis = 0; axis < 4; axis++) {
      const j = i ^ (1 << axis)
      if (j < i) continue
      const [tx, ty, tz] = vertices[j]
      const light = alpha * clamp(.62 + (z + tz) * .18)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(tx, ty)
      g.strokeStyle = spectrum[(axis + (i >> 3)) % 5]
      if (detail) {
        g.globalAlpha = light * .2
        g.lineWidth = r * .071
        g.stroke()
      }
      g.globalAlpha = light
      g.lineWidth = r * .016
      g.stroke()
      if (detail) {
        g.strokeStyle = '#fffce7'
        g.lineWidth = r * .005
        g.stroke()
      }
    }
  }
  g.restore()
}

// Pairs of blade-like feathers unfurl, then fold into the horizon.
function wings(g, span, t, power, fade) {
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side * span, 1)
    const fill = g.createLinearGradient(.1, 0, .9, 0)
    fill.addColorStop(0, '#ffdb88')
    fill.addColorStop(.27, '#ff66e4')
    fill.addColorStop(.66, '#775bff')
    fill.addColorStop(1, '#38f7ff')
    for (let i = 0; i < 30; i++) {
      const f = i / 29
      const x = .43 + .49 * (1 - f) + .03 * Math.sin(i * 12)
      const y = -.43 + f * .83 + .07 * Math.sin(t * 2 - 2.5 * f)
      const arc = .34 + .13 * Math.cos(t * 1.8 + f)
      g.beginPath()
      g.moveTo(.06, f * .1)
      g.bezierCurveTo(.28, -.21, .55, y + arc, x, y)
      g.quadraticCurveTo(.46, y + arc * .68 + .05, .09, .07 + f * .12)
      g.strokeStyle = fill
      g.fillStyle = fill
      g.globalAlpha = fade * (.026 + .032 * power)
      g.fill()
      g.globalAlpha = fade * (i % 3 ? .22 : .66)
      g.lineWidth = i % 3 ? .0015 : .0027
      g.stroke()
      if (i % 3 === 0) bloom(g, x, y, .018, i % 2 ? violet : ice, fade)
    }
    g.restore()
  }
}

function rifts(g, t, charge, fade) {
  g.save()
  for (let i = 0; i < 12; i++) {
    g.rotate(tau / 12)
    const phase = t * 2.6 + i * 3.8
    const power = fade * (.58 + .35 * Math.sin(phase))
    g.beginPath()
    for (let j = 0; j <= 46; j++) {
      const d = j / 46
      const noise = Math.sin(j * 8 + phase) * Math.cos(j * 3.2 + t)
      const y = d * (.18 * Math.sin(phase + d * 5) + .062 * noise)
      g.lineTo(.06 + d * 1.04, y)
    }
    g.strokeStyle = spectrum[i % 5]
    g.globalAlpha = power * .24
    g.lineWidth = .012 + .013 * charge
    g.stroke()
    g.globalAlpha = power
    g.lineWidth = .0035
    g.stroke()
    g.strokeStyle = '#fff'
    g.lineWidth = .0013
    g.stroke()
  }
  g.restore()
}

export function creatorScene(g, width, height, t, impact, fade, o, calm) {
  const u = Math.min(width, height), w = width / u, h = height / u
  const dt = t - impact, beat = t * 110 / 60
  const wake = smooth((beat - 3) / 5), flight = smooth((beat - 9) / 6)
  const ignition = smooth((beat - 18) / 5), rush = smooth((beat - 25) / 10)
  const collapse = smooth((dt + 1.44) / 1.34)
  const blast = 1 - (1 - clamp(dt / 2.1)) ** 4
  const power = !o.safe && o.flash && !calm ? Math.exp(-5 * (beat % 1)) : 0
  const drive = t * .46 + flight * 1.5 + rush * 3.4 + blast * 1.6
  const live = fade * (1 - blast)
  g.save()
  g.translate(width / 2, height / 2)
  g.scale(u, u)
  if (!o.safe && o.shake && !calm) {
    const kick = .012 * (rush * (1 - collapse) + (1 - blast) * collapse)
    g.translate(kick * Math.sin(t * 36), kick * Math.cos(t * 43))
  }
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 4; i++) {
    const a = t * .26 + tau * i / 4
    bloom(g, .65 * w * Math.cos(a), .6 * h * Math.sin(a), .8, spectrum[i],
      fade * (.09 + .13 * flight))
  }
  // A twisting corridor of nested gates opens into a high-speed flight.
  g.save()
  g.rotate(drive * .19)
  for (let i = 0; i < 18; i++) {
    const z = (i / 18 + drive * .26) % 1
    const radius = .075 / (1.04 - z) * (1 - .82 * collapse + blast * 2.6)
    const light = fade * (.27 + .57 * wake) * Math.sin(z * Math.PI) ** 2
    g.save()
    g.rotate(z * 3.4 + Math.sin(t * .9 - z * 4) * .46)
    g.strokeStyle = spectrum[i % 5]
    g.globalAlpha = light
    g.lineWidth = .001 + z ** 4 * .009
    for (let j = 0; j < 4; j++) {
      g.rotate(Math.PI / 2)
      g.beginPath()
      g.moveTo(-radius * .93, radius)
      g.lineTo(radius * .85, radius)
      g.lineTo(radius, radius * .85)
      g.stroke()
    }
    g.restore()
  }
  g.restore()
  const density = calm ? 0 : Math.round(o.particles * (3 + o.quality))
  for (let i = 0; i < density; i++) {
    const z = (i * .618034 + drive * .44) % 1
    const a = i * 2.4 + drive * .2
    const r = .07 + z ** 3 * 1.2
    const head = r + (.02 + flight * .22 + rush * .32) * z ** 3
    g.globalAlpha = fade * Math.sin(z * Math.PI) * (.44 + .5 * wake)
    g.strokeStyle = spectrum[i % 5]
    g.lineWidth = .001 + z ** 3 * .003
    g.beginPath()
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    g.lineTo(Math.cos(a) * head, Math.sin(a) * head)
    g.stroke()
  }
  if (flight) wings(g, w * .59, t, rush, fade * flight * (1 - collapse + blast * .8))
  if (ignition && !calm) {
    g.save()
    g.rotate(drive * .32)
    rifts(g, t, rush, live * ignition * (1 - collapse * .74))
    g.restore()
  }
  if (dt < 2.1) {
    for (let i = 0; i < 10; i++) {
      const a = i * tau / 10 + drive
      const entry = smooth((beat - 4 - i * .68) / 2.6)
      if (!entry) continue
      const r = (.31 + .13 * Math.sin(a * 2 + t) + (1 - entry) * .69) * (1 - collapse) + blast * 1.4
      g.save()
      g.translate(Math.cos(a) * r * 1.26, Math.sin(a) * r * .92)
      tesseract(g, t * 1.5 + i, .041 * entry, live * entry, false)
      g.restore()
    }
    const size = (.086 + .076 * wake + .047 * rush + .012 * power) * (1 - .94 * collapse) + blast * 1.2
    bloom(g, 0, 0, size * 1.68, '#6a1aca', live * .83)
    tesseract(g, drive + t * .17, size, live, true)
    if (ignition) tesseract(g, -drive * 1.13, size * 1.52, live * ignition * .52, false)
  }
  if (dt > -1.44) {
    // The singularity tears open in staggered shock waves on the bass drop.
    const light = collapse * live
    bloom(g, 0, 0, .1 + .24 * collapse + .82 * blast, '#ff76d1', light)
    g.save()
    g.scale(1, .034)
    bloom(g, 0, 0, 1.42, gold, light)
    g.restore()
    for (let i = 0; i < 10; i++) {
      const f = clamp((dt - .117 * i) * .59)
      if (f <= 0 || f >= 1) continue
      g.strokeStyle = spectrum[i % 5]
      g.lineWidth = .003 + .03 * (1 - f) ** 3
      g.globalAlpha = fade * (1 - f)
      g.beginPath()
      g.ellipse(0, 0, f * 1.46, f * (.63 + .28 * Math.sin(i)), i * .77 + f, 0, tau)
      g.stroke()
    }
  }
  g.restore()
}
