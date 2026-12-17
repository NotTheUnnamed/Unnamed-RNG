const families = {
  arcane: ["Cinzel Decorative","Uncial Antiqua","Metamorphous","Almendra","IM Fell English SC","Cormorant Unicase","Marcellus SC","Lancelot","MedievalSharp","Alegreya SC"],
  mechanical: ["Orbitron","Oxanium","Audiowide","Chakra Petch","Michroma","Syncopate","Tomorrow","Space Grotesk","Rajdhani","Electrolize","Quantico","Aldrich"],
  nature: ["Fraunces","Bricolage Grotesque","Bodoni Moda","Gelasio","Lora","Newsreader","Averia Serif Libre","Alegreya","Cardo","Vollkorn","Eczar","Spectral","Prata","Goudy Bookletter 1911"],
  ethereal: ["Italiana","Bellefair","Josefin Sans","Julius Sans One","Lora","Megrim","Poiret One","Della Respira","Cormorant Garamond","Forum","El Messiri"],
  aggressive: ["Rubik Dirt","Black Ops One","Metal Mania","Nosifer","Creepster","Pirata One","Jolly Lodger","Germania One","New Rocker","Rye","Tourney"],
  playful: ["Chewy","Lilita One","Luckiest Guy","Titan One","Coiny","Jua","Sigmar","Bangers","Bubblegum Sans","Righteous","Bowlby One SC","Sniglet","Passero One"],
  flowing: ["Kaushan Script","Satisfy","Yellowtail","Marck Script","Lobster Two","Yesteryear","Great Vibes","Dancing Script","Courgette","Allura","Delius Swash Caps","Quintessential"],
  clean: ["Outfit","Geist","Atkinson Hyperlegible","Manrope","Sora","Barlow Semi Condensed","Red Hat Display","Archivo Black","Sen","Figtree","Unbounded","Plus Jakarta Sans","Rubik","Montserrat","Kanit","Public Sans","Albert Sans"],
}

const byTheme = [
  ['mechanical', /robot|metal|signal|computer|tech|code|glitch|equino|pixel|digital|\b902\b|android|error|matrix|artificial|astral|plasma|orbital/i],
  ['aggressive', /fear|dark|death|hell|abomin|demon|blood|fright|ghoul|witch|chaos|void|haunt|scare|inferno|skull|grim|doom|corrupt/i],
  ['flowing', /tide|wave|sea|river|water|ocean|marin|broo[k]|rain|wind|surf|coast|sandy|pond|love|dream/i],
  ['playful', /egg|bunn|candy|cheer|ginger|pumpkin|car\b|cat|food|party|alien|geezer|polarr|fool|joke|jolly/i],
  ['nature', /tree|grove|thorn|ash|fire|wood|meadow|flora|moss|leaf|mount|stone|sun|storm|earth|wild|redwood|frost|snow|burn|ember|willow|dune/i],
  ['ethereal', /cosm|celest|eclipse|orb|star|galax|nebula|night|radiant|glow|light|moon|aurora|shade|spectr|wisp|ghost/i],
  ['arcane', /ancient|veil|deity|divine|myst|creator|king|queen|crown|keeper|sage|pass|seasoned|arcane|relic|vestige|legend|knight|dragon/i],
]
const featured = {
  creator: 'Cinzel Decorative', supporter: 'Outfit', seasoned: 'Marcellus SC', geezerBgGif: 'Jolly Lodger',
  aboBgImg: 'Rubik Dirt', msfuBgImg: 'Metal Mania', tidalwaveBgImg: 'Yellowtail',
  wildfireBgImg: 'IM Fell English SC',
}
const seen = new Set()
const treatments = new Map()
export function registerType(t) {
  const { id, name, r } = t
  const themed = byTheme.find(([, matches]) => matches.test(name)) ??
    byTheme.find(([, matches]) => matches.test(r.name))
  const options = families[themed?.[0] ?? 'clean']
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.codePointAt(0), 16777619)
  hash >>>= 0
  const family = featured[r.id] ?? options[hash % options.length]
  const longTitle = name.length > 23
  let spacing = longTitle ? -38 + (hash % 37) : -22 + (hash % 102)
  let size = (longTitle ? 76 : 92) + ((hash >>> 10) % 15)
  while (seen.has([family, spacing, size].join('/'))) {
    spacing += 1
    if (spacing > 100) { spacing = -40; size -= 1 }
  }
  seen.add([family, spacing, size].join('/'))
  treatments.set(id, `--title-font:'${family}', 'Segoe UI', system-ui, sans-serif;--title-spacing:${spacing / 1000}em;--title-size:${size / 100}`)
}
export const titleType = (t) => treatments.get(t.id)
