// All coordinates are centered and measured in units of the short screen edge.
const TAU = Math.PI * 2
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

function glow(g, x, y, radius, color, alpha) {
  const light = g.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, 'transparent')
  g.globalAlpha = alpha
  g.fillStyle = light
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function ellipse(g, x, y, rx, ry, tilt = 0, start = 0, end = TAU) {
  g.beginPath()
  g.ellipse(x, y, rx, ry, tilt, start, end)
  g.stroke()
}

function polygon(g, points, fill) {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  g.stroke()
}

function line(g, x, y, bx, by) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(bx, by)
  g.stroke()
}

function equinox(g, { variant, turn, charge, opening, alpha }) {
  const chroma = ['#62f5ff', '#ff68dc', '#ffdb73']
  g.rotate(-.29 + .12 * Math.sin(turn))
  if (variant === 0) {
    // Horizontal layers line up to form a single black disk.
    for (let i = -7; i <= 7; i++) {
      const y = i * .027
      const half = Math.sqrt(.22 ** 2 - y * y)
      const slip = Math.sin(i * 1.75 - turn * 2) * (1 - charge) * .19
      g.globalAlpha = alpha * (.42 + .48 * (1 - Math.abs(i) / 8))
      g.strokeStyle = i % 3 ? '#b2b9cc' : '#fff'
      g.lineWidth = i % 3 ? .005 : .012
      line(g, -half + slip - opening * .36, y, half + slip + opening * .36, y)
    }
    return
  }
  // CHROMA refracts three colors and 衡 balances two crossing orbits.
  const count = variant === 1 ? 3 : 2
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count + turn
    const distance = .12 * (1 - charge) + .036 + opening * .24
    const x = distance * Math.cos(a), y = distance * Math.sin(a)
    const color = variant === 1 ? chroma[i] : i ? '#f8faff' : '#7195e9'
    glow(g, x, y, .28, color, alpha * .18)
    g.globalAlpha = alpha * .84
    g.strokeStyle = color
    ellipse(g, x, y, .25, variant === 1 ? .21 : .088, a * .75)
    ellipse(g, x, y, .27, variant === 1 ? .23 : .11, a * .75, a, a + Math.PI * 1.2)
  }
}

function fracturedCore(g, { variant, turn, charge, opening, alpha, colors }) {
  const panels = [5, 8, 6, 4][variant % 4]
  g.rotate(turn * (variant === 0 ? -1.15 : .61))
  for (let i = 0; i < panels; i++) {
    if (variant === 2 && i === 1) continue
    const radius = .14 + .12 * (1 - charge) + opening * (.34 + .08 * (i % 2))
    g.save()
    g.rotate(i * TAU / panels)
    g.translate(radius, 0)
    g.strokeStyle = colors[i % 3]
    g.globalAlpha = alpha * .38
    polygon(g, [[-.088, -.065], [.063, 0], [-.064, .074]], colors[i % 3])
    g.globalAlpha = alpha * .9
    polygon(g, [[-.061, -.047], [.092, 0], [-.064, .06]])
    if (variant === 1) g.strokeRect(-.09, -.09, .18, .18)
    if (variant === 3) polygon(g, [[-.031, -.037], [.032, 0], [-.031, .037], [-.065, 0]])
    g.restore()
  }
  g.globalAlpha = alpha * .75
  g.strokeStyle = colors[2]
  polygon(g, [[0, -.095], [.057, -.012], [0, .1], [-.055, .009]], '#10091d')
  line(g, -.021, -.061, .023, .056)
}

function zeefir(g, { variant, turn, charge, opening, alpha, colors }) {
  const radius = .13 + .09 * charge + .14 * opening
  g.rotate(turn * .44)
  for (let i = 0; i < 4; i++) {
    g.globalAlpha = alpha * (.52 - .08 * i)
    g.strokeStyle = colors[i % 3]
    ellipse(g, 0, 0, radius + .035 * i, radius * .64 + .021 * i, turn * .2, i, i + 5.1)
  }
  g.globalAlpha = alpha * .9
  g.strokeStyle = colors[2]
  if (variant === 2) {
    g.beginPath()
    g.moveTo(0, .13)
    g.bezierCurveTo(-.29, -.054, -.127, -.211, 0, -.092)
    g.bezierCurveTo(.127, -.211, .29, -.054, 0, .13)
    g.stroke()
    return
  }
  const rays = variant === 0 ? 7 : 4
  for (let j = 0; j < rays; j++) {
    g.rotate(TAU / rays)
    if (variant === 0) {
      g.beginPath()
      g.moveTo(.035, .05)
      g.bezierCurveTo(.15, -.03, .17, -.16, radius + .15, -.06 - .11 * opening)
      g.quadraticCurveTo(.22, .1, .073, .094)
      g.stroke()
    } else {
      polygon(g, [[.07, 0], [.19, -.027], [radius + .16, 0], [.19, .027]], '#370b18')
    }
  }
}

function blind(g, { variant, turn, charge, opening, alpha, colors }) {
  for (const side of [-1, 1]) {
    const x = side * (.14 + .07 * opening)
    const height = .023 + .043 * charge
    glow(g, x, 0, .19, colors[0], alpha * .35)
    g.save()
    g.translate(x, 0)
    g.rotate(-side * .27)
    g.globalAlpha = alpha * .92
    g.strokeStyle = colors[2]
    g.fillStyle = colors[1]
    g.beginPath()
    g.moveTo(-.12, -height * .48)
    g.quadraticCurveTo(0, height * .14, .12, -height * .48)
    g.quadraticCurveTo(0, height * 2.14, -.12, -height * .48)
    g.fill()
    g.stroke()
    if (variant === 1) {
      g.strokeStyle = colors[0]
      ellipse(g, 0, 0, .154, height + .025, 0, turn, turn + Math.PI)
      line(g, Math.sin(turn) * .081, -.08, Math.sin(turn) * .081, .08)
    }
    g.restore()
  }
}

function greg(g, { charge, opening, alpha, colors }) {
  const lift = .19 * (1 - charge) - opening * .1
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = alpha * (.34 + .14 * i)
    g.strokeStyle = colors[i]
    ellipse(g, 0, .19 + i * .034, .29 - i * .036 + opening * .14, .049)
  }
  g.translate(0, lift)
  glow(g, 0, 0, .33, colors[0], alpha * .52)
  const stone = g.createLinearGradient(-.17, -.2, .18, .22)
  stone.addColorStop(0, '#f4d69d')
  stone.addColorStop(.51, '#856a47')
  stone.addColorStop(1, '#3b3025')
  g.globalAlpha = alpha * .96
  g.strokeStyle = colors[1]
  polygon(g, [[-.18, .145], [-.18, -.025], [-.065, -.066], [.018, -.192], [.067, -.2],
    [.092, -.147], [.065, -.053], [.15, -.048], [.184, -.001], [.153, .115], [.104, .143]], stone)
  g.globalAlpha = alpha * .49
  for (let i = 0; i < 3; i++) line(g, .075, -.013 + i * .044, .164 - i * .009, -.018 + i * .044)
}

function worldend(g, { variant, charge, opening, alpha, turn, colors }) {
  const sectors = variant + 2
  const radius = .17 + .12 * charge
  g.rotate(-.37 + .13 * Math.sin(turn))
  for (let i = 0; i < sectors; i++) {
    const start = TAU * i / sectors, sweep = TAU / sectors
    const middle = start + sweep / 2
    const separation = .014 + .085 * charge ** 4 + .4 * opening
    g.save()
    g.translate(Math.cos(middle) * separation, Math.sin(middle) * separation)
    g.rotate(start)
    const magma = g.createRadialGradient(0, 0, 0, 0, 0, radius)
    magma.addColorStop(0, '#ffe398')
    magma.addColorStop(.28, '#b84616')
    magma.addColorStop(.86, '#1b0b0f')
    magma.addColorStop(1, '#8f3016')
    g.globalAlpha = alpha
    g.fillStyle = magma
    g.strokeStyle = colors[1]
    g.beginPath()
    g.moveTo(radius * .15, radius * .08)
    g.lineTo(radius * .68, radius * .037)
    g.arc(0, 0, radius, .026, sweep - .026)
    g.lineTo(Math.cos(sweep - .16) * radius * .49, Math.sin(sweep - .16) * radius * .49)
    g.closePath()
    g.fill()
    g.stroke()
    g.restore()
  }
  g.globalAlpha = alpha * .67
  g.strokeStyle = colors[0]
  ellipse(g, 0, 0, radius + .15 + opening * .4, .068 + .31 * opening, .17, 0, Math.PI * 1.48)
}

function mintllie(g, { turn, charge, opening, alpha, colors, w, h }) {
  // A stepped gold fireline climbs both sides of the jade mask.
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    const fire = g.createLinearGradient(0, .53 * h, 0, -.43 * h)
    fire.addColorStop(0, '#c54711')
    fire.addColorStop(.5, '#ffb92b')
    fire.addColorStop(1, 'transparent')
    g.strokeStyle = fire
    for (let i = 0; i < 17; i++) {
      const x = .13 + i * w * .038 + .09 * opening
      const y = .49 * h - (.25 + .34 * charge + .12 * Math.sin(turn * 2 + i * 1.9)) * h
      const step = .027 + .012 * (i % 3)
      g.globalAlpha = alpha * (.53 + (i % 3) * .16)
      g.lineWidth = .013 + .005 * (i % 3)
      g.beginPath()
      g.moveTo(x - step * 2, h * .52)
      g.lineTo(x - step * 2, y + .16)
      g.lineTo(x - step, y + .16)
      g.lineTo(x - step, y + .06)
      g.lineTo(x, y + .06)
      g.lineTo(x, y)
      g.stroke()
    }
    g.restore()
  }
  g.lineWidth = .003
  const scale = .55 + .51 * charge + .34 * opening
  g.scale(scale, scale)
  glow(g, 0, 0, .39, colors[0], alpha * .55)
  g.globalAlpha = alpha * .96
  g.strokeStyle = colors[2]
  const jade = g.createLinearGradient(0, -.24, 0, .25)
  jade.addColorStop(0, '#69c987')
  jade.addColorStop(.42, '#245f47')
  jade.addColorStop(1, '#061b20')
  polygon(g, [[0, -.25], [.169, -.195], [.216, -.067], [.161, .136], [.077, .231],
    [-.075, .231], [-.161, .136], [-.216, -.067], [-.169, -.195]], jade)
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    polygon(g, [[.031, -.08], [.16, -.106], [.136, -.024], [.069, -.027]], '#081717')
    g.strokeStyle = colors[1]
    line(g, .075, -.061, .122, -.071)
    g.restore()
  }
  g.strokeStyle = colors[0]
  polygon(g, [[-.039, .089], [.04, .089], [.03, .172], [-.031, .172]], '#071018')
}

function glitched(g, { variant, turn, charge, opening, alpha, colors, w }) {
  // Stacked signal frames shear apart without hard on/off flashes.
  for (let i = 0; i < 12; i++) {
    const z = (i / 12 + turn * .085) % 1
    const radius = .068 / (1.08 - z) + .12 * opening
    const jitter = Math.sin(i * 2.7 + turn * 2) ** 3 * (.023 + .11 * opening)
    g.save()
    g.translate(jitter, z * .07 - .05)
    g.rotate((variant - 1) * .27 + Math.sin(turn + i) * .055)
    g.globalAlpha = alpha * Math.sin(Math.PI * z) * .78
    g.lineWidth = .001 + .005 * z ** 3
    g.strokeStyle = colors[i % 3]
    if (variant === 2) {
      polygon(g, [[-radius, radius * .64], [0, -radius], [radius, radius * .64]])
    } else {
      const bevel = variant ? .41 : .15
      polygon(g, [[-radius, -radius * .64], [radius * (1 - bevel), -radius * .64],
        [radius, -radius * .38], [radius, radius * .64], [-radius, radius * .64]])
    }
    g.restore()
  }
  for (let i = 0; i < 23; i++) {
    const y = (i / 22 - .5) * .5
    const x = Math.sin(i * 9.2 + turn * .7) * w * .33
    const span = .026 + (i % 7) * (.009 + .016 * opening)
    g.globalAlpha = alpha * (.16 + .49 * charge) * (.55 + .4 * Math.sin(i * 2.8 + turn))
    g.fillStyle = colors[i % 3]
    g.fillRect(x, y, span, i % 5 ? .003 : .008)
    g.fillRect(x - .026, y + .004, span * .21, .003)
  }
}

const authored = {
  aboBgImg: { draw: fracturedCore, colors: ['#c34393', '#8754ed', '#ffd1fd'], accent: 9.2 },
  blindBgImg: { draw: blind, colors: ['#28cda4', '#b3ffed', '#8fabff'], accent: 17.08 },
  equinoxBgImg: { draw: equinox, colors: ['#bcc9df', '#838da9', '#fff'], accent: 9.35 },
  gregBgImg: { draw: greg, colors: ['#d4a976', '#ffe2af', '#faf2e4'], accent: 10.86 },
  zeefirBgImg: { draw: zeefir, colors: ['#f9464c', '#e72194', '#ffbe8e'], accent: 14.98 },
  worldendBgImg: { draw: worldend, colors: ['#ff8134', '#ffca69', '#fff0b8'], accent: 13.94 },
  mintllieBgImg: { draw: mintllie, colors: ['#3ddba1', '#ffbc45', '#c5fff0'], accent: 11.78 },
  glitchedBgImg: { draw: glitched, colors: ['#25e8ff', '#fa52bc', '#b38dff'], accent: 18.76 },
}

export function titleChoreography(t, colors, variantSeed) {
  const scene = authored[t.r.id]
  const variant = t.r.entries?.findIndex((entry) => entry.id === t.id) ?? -1
  return {
    ...(scene || { draw: fracturedCore, colors }),
    variant: variant >= 0 ? variant : variantSeed % 4,
  }
}

export function drawTitleScene(g, width, height, time, impact, fade, spec, o, calm) {
  const scene = spec.titleScene
  const unit = Math.min(width, height)
  const w = width / unit, h = height / unit
  const full = spec.mode === 'title-full'
  const elapsed = time - impact
  const charge = smooth(time / impact)
  const opening = smooth((elapsed + .18) / (full ? 1.65 : 1.05))
  const departure = smooth((elapsed - .12) / (full ? 3.7 : 2.3))
  const turn = time * (full ? .39 : .31) + charge ** 3 * (full ? 2.4 : 1.2)
  const alpha = fade * (.27 + .73 * smooth(time * 1.15))
  const pulse = !calm && !o.safe && o.flash ? .16 * (1 - smooth(Math.abs(elapsed) / .45)) : 0
  g.save()
  g.translate(width / 2, height / 2)
  g.scale(unit, unit)
  if (full && !calm && !o.safe && o.shake && elapsed > 0) {
    const push = .012 * (1 - smooth(elapsed / .7))
    g.translate(Math.sin(elapsed * 42) * push, Math.cos(elapsed * 48) * push)
  }
  const [a, b, c] = scene.colors
  glow(g, 0, 0, .67 + opening * .52, a, alpha * (.17 + .17 * charge + pulse))
  glow(g, -.42 * w, .43 * h, .7, b, alpha * (full ? .3 : .17))
  glow(g, .42 * w, -.42 * h, .62, a, alpha * (full ? .22 : .14))
  if (full && !calm) {
    // Wide tilted arcs approach on either side of the focal point before the impact.
    for (let i = 0; i < 5; i++) {
      const depth = (i / 5 + turn * .27) % 1
      const radius = .19 / (1.12 - depth)
      g.globalAlpha = alpha * Math.sin(Math.PI * depth) * (.17 + .29 * charge) * (1 - departure)
      g.strokeStyle = scene.colors[i % 3]
      g.lineWidth = .0014 + depth ** 3 * .008
      const tilt = (i % 2 ? -1 : 1) * (.22 + charge * .44)
      ellipse(g, 0, -.11 * (1 - charge), radius, radius * .46, tilt, turn + i, turn + i + 2.43)
    }
  }
  if (!calm) {
    const count = Math.round(o.particles * (full ? 2.3 : .47))
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + turn * (full ? .36 : .19)
      const z = (i * .61803 + turn * .13 + opening * .46) % 1
      const radius = .13 + z ** 2 * (1.05 + opening * .35)
      const tail = .005 + z ** 3 * (full ? .075 : .022) * (.4 + charge + opening)
      g.globalAlpha = alpha * Math.sin(z * Math.PI) * (full ? .74 : .43)
      g.strokeStyle = scene.colors[i % 3]
      g.lineWidth = .001 + z * .0016
      const x = Math.cos(angle), y = Math.sin(angle)
      line(g, x * radius, y * radius, x * (radius + tail), y * (radius + tail))
    }
  }
  if (departure < 1) {
    g.lineWidth = full ? .0032 : .0023
    scene.draw(g, { ...scene, charge, opening, turn, alpha: alpha * (1 - departure), w, h })
  }
  if (elapsed >= 0 && !calm) {
    // A few restrained rings on the shorter scenes, a sustained burst on the longer ones.
    for (let i = 0; i < (full ? 6 : 2); i++) {
      const travel = (elapsed - i * .14) / (full ? 1.65 : .94)
      if (travel <= 0 || travel >= 1) continue
      const radius = .18 + (1 - (1 - travel) ** 2) * (full ? 1.19 : .71)
      g.globalAlpha = alpha * (1 - travel) ** 2 * (full ? .66 : .37)
      g.strokeStyle = i % 2 ? c : a
      g.lineWidth = .0016 + (1 - travel) * (full ? .009 : .003)
      ellipse(g, 0, 0, radius, radius * (full ? .62 + i * .055 : .74), i * .39)
    }
  }
  g.restore()
}
