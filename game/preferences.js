export const presets = {
  'Maximum Performance': { quality: 0, particles: 0, fps: 30, adapt: true },
  Balanced: { quality: 1, particles: 45, fps: 60, adapt: true },
  'High Quality': { quality: 2, particles: 75, fps: 120, adapt: true },
  Cinematic: { quality: 3, particles: 100, fps: 0, adapt: false },
}
export const settings = {
  General: { scale: ['Interface scale', 85, 125, 5, 100], tips: ['Show gameplay tips', true] },
  Gameplay: {
    backgroundArt: ['Show rolled artwork during manual play', true],
    background: ['Roll while in the background', true],
    autoEquip: ['Equip new discoveries', false],
    skip: ['Discard duplicates below odds of 1 in', 0, 50000000000, 1, 0],
  },
  Graphics: {
    quality: ['Animation quality', ['Minimal', 'Standard', 'High', 'Ultra'], 1],
    particles: ['Particle density', 0, 100, 5, 45],
  },
  Performance: {
    fps: ['Frame limit', [30, 60, 90, 120, 144, 0], 60],
    adapt: ['Automatically reduce effects on slower devices', true],
  },
  Audio: {
    volume: ['Master volume', 0, 100, 1, 40],
    menu: ['Menu music', 0, 100, 1, 30],
    roll: ['Roll sounds', 0, 100, 1, 40],
    music: ['Equipped title music', 0, 100, 1, 50],
    scene: ['Cinematic sounds', 0, 100, 1, 65],
  },
  Cutscenes: {
    cinema: ['Play cutscenes', true],
    threshold: ['Minimum odds of 1 in', 0, 50000000000, 1, 1000],
    onlyNew: ['Only for new discoveries', false],
  },
  Events: { decorations: ['Seasonal themes and decorations', true] },
  Accessibility: {
    reduced: ['Reduce motion', false],
    safe: ['Photosensitive mode', true],
    shake: ['Camera shake', false],
    flash: ['Light pulses', false],
    contrast: ['Higher contrast', false],
  },
  Notifications: {
    notify: ['Discovery notices', true],
    badges: ['Achievement notices', true],
    buffs: ['Potion notices', true],
  },
  'Data / Save': {},
}
export const schema = Object.assign({}, ...Object.values(settings))
export const defaults = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, v.at(-1)]))
export function validSetting(k, v) {
  const cfg = schema[k]
  if (!Object.hasOwn(schema, k)) return false
  if (typeof cfg[1] === 'boolean') return typeof v === 'boolean'
  if (Array.isArray(cfg[1]))
    return k === 'fps' ? cfg[1].includes(v) : Number.isInteger(v) && cfg[1][v] !== undefined
  return Number.isInteger(v) && v >= cfg[1] && v <= cfg[2]
}
