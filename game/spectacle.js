// All geometry here is in units of the short screen edge, centered on the stage.
const tau = Math.PI * 2
const special = {
  unknownBgImg: 'singularity',
  destitBgImg: 'descent',
  orbBgImg: 'plasma',
  expBgImg: 'scanner',
  blindBgImg: 'gaze',
  glitchedBgImg: 'signal',
  msfuBgImg: 'seal',
  crazeBgImg: 'flame',
  iriBgImg: 'iris',
  aboBgImg: 'fracture',
  shenviiBgImg: 'infinity',
  veilBgImg: 'gate',
}
export const specialScene = (id) => special[id]
function ring(g, radius, start = 0, arc = tau, height = radius) {
  g.beginPath()
  g.ellipse(0, 0, radius, height, 0, start, start + arc)
  g.stroke()
}
function path(g, points, fill = false) {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  if (fill) g.fill()
  else g.stroke()
}
function core(g, radius, colors) {
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, radius)
  colors.forEach((color, i) => glow.addColorStop(i / (colors.length - 1), color))
  g.fillStyle = glow
  g.fillRect(-radius, -radius, 2 * radius, 2 * radius)
}

function specialArt(g, mode, name, p, open, phase, w, h) {
  g.lineWidth = 0.0025
  switch (mode) {
    case 'singularity':
    case 'descent': {
      const abyss = mode === 'singularity'
      g.rotate(abyss ? -0.24 : 0.38)
      const r = 0.08 + 0.14 * p + 0.22 * open
      const light = abyss ? '#9ac5ff' : '#ff3b22'
      core(g, r * 1.85, ['#000', '#000', light, 'transparent'])
      g.strokeStyle = light
      g.fillStyle = light
      for (let i = 0; i < 17; i++) {
        const a = 4 * phase + i * 2.4
        ring(g, r * (1.1 + i / 11), a, 1 + i * 0.12, r * (0.18 + i * 0.022))
        if (!abyss) {
          const x = (Math.sin(i * 7) * w) / 2
          const y = (((phase / 3 + i / 17) % 1) - 0.5) * h
          path(
            g,
            [
              [x, y],
              [x + 0.008, y + 0.08],
              [x - 0.008, y + 0.2],
            ],
            true,
          )
        }
      }
      g.fillStyle = '#010208'
      g.beginPath()
      g.arc(0, 0, r, 0, tau)
      g.fill()
      ring(g, r, phase, tau * 0.94)
      if (abyss) {
        g.fillStyle = '#d5daff'
        g.font = 'bold 0.04px monospace'
        if (open < 0.1) g.fillText('ᔦ ᔦ ᔦ', 0, 0.015)
      }
      break
    }
    case 'plasma':
      core(g, 0.26 + 0.22 * open, ['white', '#ffbd35', '#e96719', '#1365bc', '#8fe9ff', 'transparent'])
      g.strokeStyle = '#cffaff'
      for (let j = 0; j < 6; j++) {
        const pts = []
        for (let i = -64; i <= 64; i++) {
          const x = (i * w) / 100
          const a = Math.sin(i * 7 + j * 3 + phase * 5) * Math.cos(i * 3 - phase)
          pts.push([x, (0.035 * a + 0.062 * Math.sin(x * 7 + phase + j)) * Math.min(1, Math.abs(x * 4))])
        }
        path(g, pts)
        ring(g, 0.16 + j * 0.009 + 0.22 * open, j + phase * 3, 3.4)
      }
      break
    case 'scanner': {
      const scan = 0.26 * Math.sin(phase * 3)
      g.strokeStyle = '#78cafa'
      for (let i = -9; i <= 9; i++) {
        const x = i * 0.08
        path(g, [
          [x, -0.32],
          [x, 0.32],
        ])
        path(g, [
          [-0.72, x / 2],
          [0.72, x / 2],
        ])
      }
      g.fillStyle = '#ff679b'
      g.fillRect(-0.72, scan, 1.44, 0.006)
      g.fillStyle = '#f4fdff'
      g.font = 'bold 0.084px monospace'
      if (open < 0.1) g.fillText('[' + (p > 0.85 ? name : Math.floor(1200 + p * 708)) + ']', 0, 0.025)
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2)
        const d = 0.34 - 0.16 * p + 0.3 * open
        path(g, [
          [d, d - 0.06],
          [d, d],
          [d - 0.06, d],
        ])
      }
      break
    }
    case 'gaze':
      for (const side of [-1, 1]) {
        g.save()
        g.scale(side, 1)
        g.translate(0.16 + 0.24 * open, 0)
        g.rotate(-0.3)
        g.scale(1, 0.1 + 0.6 * p)
        core(g, 0.2, ['#fff', '#10ffb8', 'transparent'])
        g.fillStyle = '#ebfff6'
        path(
          g,
          [
            [-0.12, 0],
            [0.12, -0.045],
            [0.058, 0.056],
            [-0.04, 0.035],
          ],
          true,
        )
        g.restore()
      }
      break
    case 'flame':
      g.fillStyle = '#ffa32b'
      for (let i = 0; i < 34; i++) {
        const x = Math.sin(53 * i) * w * 0.45,
          y = 0.65 - ((i / 34 + phase * 0.3) % 1) * 1.3
        path(
          g,
          [
            [x, y],
            [x + 0.02, y - 0.14],
            [x + 0.025, y - 0.026],
          ],
          true,
        )
      }
      g.strokeStyle = '#ff9724'
      g.lineWidth = 0.018
      ring(g, 0.135, 0.34, Math.PI - 0.68)
      for (const x of [-0.067, 0.067]) g.fillRect(x - 0.014, -0.06, 0.028, 0.034)
      break
    case 'infinity':
      for (let j = 0; j < 9; j++) {
        const pts = []
        for (let i = 0; i < 100; i++) {
          const a = i * 0.053 + phase * 2 - j * 0.18
          pts.push([Math.sin(a) * (0.32 + 0.24 * open), Math.sin(a * 2) * (0.13 + 0.005 * j)])
        }
        g.strokeStyle = j % 2 ? '#eed3ff' : '#ff89cc'
        path(g, pts)
      }
      break
    case 'gate':
      for (let j = 0; j < 10; j++) {
        const depth = (j / 10 + phase * 0.21) % 1
        const r = 0.05 + depth ** 2 * 0.72
        g.strokeStyle = j % 2 ? '#a382f8' : '#ffca73'
        path(g, [
          [-r, 0.5],
          [-r, -r * 0.6],
          [0, -r * 1.4],
          [r, -r * 0.6],
          [r, 0.5],
        ])
      }
      core(g, 0.22, ['#fff', '#ffc476', 'transparent'])
      break
    case 'signal':
      g.font = 'bold 0.05px monospace'
      for (let i = 0; i < 54; i++) {
        const x = Math.sin(i * 9 + phase) * w * 0.48,
          y = (i / 54 - 0.5) * h
        g.fillStyle = i % 2 ? '#43ffee' : '#f34c99'
        g.fillRect(x, y, 0.05 + (i % 7) * 0.033, 0.002 + (i % 3) * 0.002)
        if (i % 8 === 0) g.fillText('404', x, y)
      }
      break
    case 'iris':
    case 'seal':
    case 'fracture': {
      const iris = mode === 'iris',
        seal = mode === 'seal'
      const n = iris ? 48 : seal ? 8 : 17
      g.rotate(phase * (seal ? -0.6 : 0.45))
      g.strokeStyle = iris ? '#c999ff' : seal ? '#ff1a3a' : '#ff71ca'
      for (let i = 0; i < n; i++) {
        g.rotate(tau / n)
        const d = 0.04 + 0.08 * (1 - p) + 0.38 * open
        const end = iris ? 0.22 : seal ? 0.36 : 0.31 + 0.14 * Math.sin(i * 5 + phase)
        path(g, [
          [0, d],
          [seal ? 0.082 : 0.024, end * 0.76],
          [0, end],
          [-0.026, d + 0.03],
          [0, d],
        ])
        if (seal) g.strokeRect(-0.1, -0.1, 0.2, 0.2)
      }
      if (iris) ring(g, 0.23)
      break
    }
  }
}

function diamondAperture(g, s, p, open) {
  g.save()
  g.rotate(Math.PI / 4)
  for (let j = 0; j < 5; j++) {
    const d = .14 + .046 * j + (1 - p) ** 2 * .34 + open * .45
    g.save()
    g.rotate((1 - p) * (j - 2) * .64 + open * j * .16)
    g.strokeStyle = s.particles[j % 3]
    g.lineWidth = j === 1 ? .005 : .0018
    for (let side = 0; side < 4; side++) {
      g.rotate(Math.PI / 2)
      path(g, [[-d * .73, d], [d, d], [d, d * .94]])
      g.fillStyle = s.c
      path(g, [[d, d], [d - .047, d], [d, d - .047]], true)
    }
    g.restore()
  }
  g.restore()
}

function anticipation(g, s, p, phase, open, alpha) {
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha = alpha * (.47 + .38 * p)
  const spread = .14 + .035 * s.tier + open * .3
  core(g, spread, ['white', s.a, 'transparent'])
  g.lineWidth = .0018
  if (s.tier <= 2) {
    g.scale(1, .023)
    core(g, .1 + .48 * p + open * .48, ['white', s.b, 'transparent'])
  } else if (s.tier === 3) {
    for (let i = 0; i < 3; i++) {
      g.save()
      g.rotate(i * Math.PI / 3 + phase * .36)
      const radius = .32 - .09 * p + open * .34
      const a = i * 2.4 + phase * 2.5
      g.strokeStyle = s.particles[i]
      ring(g, radius, a - 4.8, 4.8, radius * .42)
      g.translate(radius * Math.cos(a), radius * .42 * Math.sin(a))
      core(g, .026, ['white', s.c, 'transparent'])
      g.restore()
    }
  } else {
    diamondAperture(g, s, p, open)
  }
  g.restore()
}

function enhancedAperture(g, s, q, p, phase, open, fade, calm, density) {
  const extreme = s.mode === 'extreme'
  const charge = p ** 3
  const spread = .24 + .13 * charge + .3 * open
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha = fade * (1 - .52 * open) * (extreme ? .57 : .46)
  core(g, spread, [s.c, s.b, 'transparent'])

  // Offset gates approach the diamond aperture through a moving vanishing point.
  const gates = extreme ? 12 : 5
  for (let i = 0; i < gates; i++) {
    const depth = (i / gates + phase * (.026 + .02 * charge) + open * .22) % 1
    const radius = (extreme ? .112 : .145) / (1.08 - depth)
    const shift = extreme ? Math.sin(phase * .8 + depth * 2.8) * .095 * depth * (1 - open) : 0
    g.save()
    g.translate(shift, -shift * .55)
    g.rotate(Math.PI / 4 + phase * .18 + depth * (extreme ? 1.25 : .52))
    g.strokeStyle = s.particles[i % 3]
    g.lineWidth = .0015 + depth ** 3 * (extreme ? .008 : .003)
    g.globalAlpha = fade * Math.sin(Math.PI * depth) * (1 - open * .57) * (extreme ? .78 : .58)
    for (let side = 0; side < 4; side++) {
      g.rotate(Math.PI / 2)
      path(g, [[-radius * .74, radius], [radius * .74, radius], [radius, radius * .74]])
    }
    g.restore()
  }
  g.globalAlpha = fade * (1 - .68 * open) * (.61 + .39 * charge)
  diamondAperture(g, s, p, open * (extreme ? 1.13 : .67))

  const facets = extreme ? 16 : 8
  for (let i = 0; i < facets; i++) {
    const a = i * tau / facets + phase * (extreme ? .76 : .33)
    const radius = .26 + (1 - p) * .16 + open * (extreme ? .84 : .48)
    const length = .054 + charge * (extreme ? .12 : .052)
    g.save()
    g.rotate(a)
    g.translate(radius, 0)
    g.globalAlpha = fade * (.22 + .52 * charge) * (1 - .8 * open)
    g.strokeStyle = s.particles[i % 3]
    g.lineWidth = .0022
    path(g, [[-length / 2, 0], [0, -.024], [length, 0], [0, .024], [-length / 2, 0]])
    if (extreme) {
      g.fillStyle = s.particles[i % 3]
      path(g, [[0, -.024], [length, 0], [0, .024]], true)
    }
    g.restore()
  }
  if (extreme && !calm) {
    const streaks = Math.round(density * 1.7)
    for (let i = 0; i < streaks; i++) {
      const z = (i * .618 + phase * .24 + charge * .72 + open * .6) % 1
      const a = i * 2.399 + phase * (.47 + .48 * z)
      const distance = .1 + z * z * (1.02 + open * .34)
      const length = .012 + z ** 3 * (.075 + .25 * charge + .17 * open)
      const x = Math.cos(a), y = Math.sin(a)
      g.globalAlpha = fade * Math.sin(Math.PI * z) * .7
      g.lineWidth = .001 + z * z * .004
      g.strokeStyle = s.particles[i % 3]
      path(g, [[x * distance, y * distance], [x * (distance + length), y * (distance + length)]])
    }
  }
  if (!calm) {
    for (let wave = 0; wave < (extreme ? 6 : 3); wave++) {
      const travel = (q - s.reveal - wave * .032) * (extreme ? 3.4 : 4.3)
      if (travel <= 0 || travel >= 1) continue
      g.globalAlpha = fade * (1 - travel) ** 2 * (extreme ? .91 : .64)
      g.strokeStyle = s.particles[wave % 3]
      g.lineWidth = .002 + .009 * (1 - travel)
      const radius = .21 + travel * (extreme ? 1.22 : .81)
      if (wave % 2) ring(g, radius, phase, tau * .83, radius * .67)
      else path(g, [[0, -radius], [radius, 0], [0, radius], [-radius, 0], [0, -radius]])
    }
  }
  g.restore()
}

// For million-class rolls the entire field spirals into a dark horizon.
function vortex(g, s, phase, p, open, fade, density) {
  const hole = .17 - .07 * p ** 3 + open * .24
  g.save()
  g.rotate((s.k % 5 - 2) * .21)
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha = fade * (.82 - open * .43)
  core(g, hole * 2.8, ['transparent', '#040312', s.a, s.b, 'transparent'])
  g.scale(1, .68 + p * .28)
  const strands = 14 + Math.round(density * .55)
  for (let i = 0; i < strands; i++) {
    g.save()
    const z = i / strands
    g.rotate(phase * (1.5 + z * .24) + i * 2.4)
    g.beginPath()
    g.moveTo(hole, 0)
    g.bezierCurveTo(hole, .21, -.27, .24 + z * .27, -.68 - z * .32, -.16)
    g.strokeStyle = s.particles[i % 3]
    g.lineWidth = i % 5 ? .0015 : .013
    g.globalAlpha = fade * (.24 + .52 * z) * (1 - .65 * open)
    g.stroke()
    g.restore()
  }
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = fade
  g.fillStyle = '#03020c'
  g.beginPath()
  g.arc(0, 0, hole, 0, tau)
  g.fill()
  g.strokeStyle = '#f0f6ff'
  g.lineWidth = .0026
  ring(g, hole)
  g.rotate(-.25)
  g.scale(1, .05)
  g.globalCompositeOperation = 'lighter'
  core(g, hole * 4.6, ['white', s.c, s.b, 'transparent'])
  g.restore()
}

export function spectacle(g, t, s, q, reveal, unit, width, height, fade, calm, density) {
  g.save()
  g.scale(unit, unit)
  const p = Math.min(q / s.reveal, 1),
    phase = q * tau
  g.globalAlpha = fade * (1 - .76 * reveal)
  g.strokeStyle = s.b
  g.fillStyle = s.a
  g.textAlign = 'center'
  g.lineWidth = .0016
  const upgraded = s.mode === 'advanced' || s.mode === 'extreme'
  if (upgraded) enhancedAperture(g, s, q, p, phase, reveal, fade, calm, density)
  else if (s.tier < 6) anticipation(g, s, p, phase, reveal, g.globalAlpha)
  else if (!s.special && t.r.id !== 'equinoxBgImg')
    vortex(g, s, phase, p, reveal, fade, calm ? 0 : density)
  if (s.special) {
    g.save()
    specialArt(g, s.special, t.name, p, reveal, phase, width / unit, height / unit)
    g.restore()
  }
  if (!upgraded && s.tier >= 3 && s.tier < 6 && !calm && reveal > 0) {
    for (let i = 0; i < s.tier - 2; i++) {
      const wave = Math.max(0, (q - s.reveal - i * .042) * 3.4)
      g.strokeStyle = s.particles[i]
      g.globalAlpha = fade * .76 * Math.max(0, 1 - wave)
      g.lineWidth = .003 + wave * .012
      ring(g, .12 + wave)
    }
  }
  if (!upgraded && s.tier >= 6 && !calm) {
    g.globalCompositeOperation = 'lighter'
    // Pull stacked concentric arcs through the camera as the core opens.
    // The vanishing point drifts off-axis only for the two highest tiers.
    if (s.tier >= 7) {
      g.save()
      for (let i = 0; i < 12; i++) {
        const z = (i / 12 + q * 0.9 + p ** 4 + reveal * 0.4) % 1
        const radius = 0.07 / (1.07 - z)
        g.save()
        g.translate(
          Math.sin(phase * 2 + z * 3) * 0.09 * (1 - p),
          Math.cos(phase + z * 3) * 0.06 * (1 - p),
        )
        g.rotate(i * 0.6 + phase)
        g.lineWidth = 0.009 * z ** 2
        g.globalAlpha = fade * Math.sin(Math.PI * z) * (0.62 - 0.46 * reveal)
        g.strokeStyle = i % 2 ? s.a : s.c
        const segments = s.tier === 8 ? 6 : 3
        for (let j = 0; j < segments; j++) ring(g, radius, (j * tau) / segments, (tau * 0.68) / segments)
        g.restore()
      }
      g.restore()
    }
    for (let i = 0; i < Math.round(density * 1.6); i++) {
      const a = i * 2.4,
        z = (i * 0.371 + q * 2) % 1
      const far = 0.2 + z * z * 1.1,
        near = far - (0.01 + 0.16 * z * z) * (0.5 + p)
      const x = Math.cos(a),
        y = Math.sin(a)
      g.strokeStyle = i % 2 ? s.a : s.c
      g.globalAlpha = fade * z * (1 - z) * 2.1
      path(g, [
        [near * x, near * y],
        [far * x, far * y],
      ])
    }
    for (let j = 0; j < (s.tier >= 8 ? 5 : 2); j++) {
      const burst = Math.min(1, Math.max(0, (q - s.reveal - j * 0.034) * 4))
      g.globalAlpha = fade * 0.62 * (1 - burst)
      g.lineWidth = 0.002 + 0.016 * burst
      g.strokeStyle = j % 2 ? s.a : s.c
      ring(g, burst * 1.1)
    }
  }
  g.restore()
}
