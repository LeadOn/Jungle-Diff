/**
 * The mountain's easter eggs (`NuzlolScene`): the jungle's monsters, plants and wards hidden along the
 * trail, each with its name on hover (`<title>`). Each one is the game's own portrait (the HUD's round
 * icon, served by Community Dragon) set in a hextech frame like the in-game camp icons: a gold ring,
 * a soft aura for buffs and epic monsters, a shadow on the ground. The token stands on y = 0; it bobs
 * (`egg-bob`) and grows under the pointer (`egg-tok`), both in `nuzlol-scene.css`. The ring reuses the
 * medallions' `nzs-ring-win` gradient and the round cut is `NUZLOL_EGG_DEFS`, both in the track's
 * defs, so an egg only belongs in the track.
 */

export type NuzlolEggKind =
  | 'scuttle' | 'gromp' | 'krugs' | 'wolves' | 'raptors' | 'blue' | 'red' | 'grubs' | 'herald'
  | 'infernal' | 'ocean' | 'mountain' | 'cloud' | 'elder' | 'atakhan' | 'baron'
  | 'poro' | 'ward' | 'blastCone' | 'scryersBloom'

const CHARACTERS = 'https://raw.communitydragon.org/latest/game/assets/characters'

interface Egg {
  title: string
  /** Path under `game/assets/characters`. */
  icon: string
  /** Token size against a camp's. */
  size: number
  /** A glow behind the token: buffs and epic monsters. */
  aura?: string
}

const EGGS: Record<NuzlolEggKind, Egg> = {
  scuttle: { title: 'Le carapateur', icon: 'sru_crab/hud/crab_circle_0.png', size: 1, aura: '#7fd8ff' },
  gromp: { title: 'Le Gromp', icon: 'sru_gromp/hud/gromp_circle.png', size: 1 },
  krugs: { title: 'Les Krugs', icon: 'sru_krug/hud/ancientkrug_circle.png', size: 1 },
  wolves: { title: 'Les loups', icon: 'sru_murkwolf/hud/greatermurkwolf_circle.png', size: 1 },
  raptors: { title: 'Les rapaces', icon: 'sru_razorbeak/hud/razorbeak_circle.png', size: 1 },
  blue: { title: 'Le buff bleu', icon: 'sru_blue/hud/bluesentinel_circle.png', size: 1.1, aura: '#3fb4ff' },
  red: { title: 'Le buff rouge', icon: 'sru_red/hud/brambleback_circle.png', size: 1.1, aura: '#ff5a2a' },
  grubs: { title: 'Les larves du Néant', icon: 'sru_horde/hud/sru_voidgrub_circle.png', size: 1, aura: '#b06cff' },
  herald: { title: 'Le Héraut de la Faille', icon: 'sru_riftherald/hud/sruriftherald_circle.png', size: 1.25, aura: '#b06cff' },
  infernal: { title: 'Le drake infernal', icon: 'sru_dragon_fire/hud/dragon_circle_fire.png', size: 1.25, aura: '#ff6a2a' },
  ocean: { title: 'Le drake de l’océan', icon: 'sru_dragon_water/hud/dragon_circle_water.png', size: 1.25, aura: '#3fd0ff' },
  mountain: { title: 'Le drake de la montagne', icon: 'sru_dragon_earth/hud/dragon_circle_earth.png', size: 1.25, aura: '#d8a24a' },
  cloud: { title: 'Le drake des nuages', icon: 'sru_dragon_air/hud/dragon_air_circle.png', size: 1.25, aura: '#cfe8ff' },
  elder: { title: 'Le dragon ancestral', icon: 'sru_dragon_elder/hud/dragon_circle_elder.png', size: 1.45, aura: '#9fe8ff' },
  atakhan: { title: 'Atakhan', icon: 'sru_atakhan/hud/atakhan_r_circle_128.png', size: 1.4, aura: '#ff3a4a' },
  baron: { title: 'Baron Nashor', icon: 'sru_baron/hud/baron_circle.png', size: 1.5, aura: '#b06cff' },
  poro: { title: 'Le Roi Poro', icon: 'kingporo/hud/kingporo_circle.png', size: 1.1, aura: '#ffffff' },
  ward: { title: 'Une balise', icon: 'sightward/hud/sightward_square.png', size: 0.7, aura: '#f6d23a' },
  blastCone: { title: 'Une plante explosive', icon: 'sru_plant_satchel/hud/sru_plant_satchel_circle.png', size: 0.75 },
  scryersBloom: { title: 'Une fleur de clairvoyance', icon: 'sru_plant_vision/hud/sru_plant_vision_circle.png', size: 0.75 },
}

export const NUZLOL_EGG_TITLES = Object.fromEntries(
  Object.entries(EGGS).map(([kind, egg]) => [kind, egg.title]),
) as Record<NuzlolEggKind, string>

/** The round cut of a portrait (the ward's icon is square), for the track's `<defs>`. */
export const NUZLOL_EGG_DEFS = '<clipPath id="nzs-egg-round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>'

/** A camp's token radius, before the depth scale. */
const RADIUS = 19

const r1 = (n: number) => Math.round(n * 10) / 10

/** One easter egg standing at (x, y), scaled by `s` for depth, its name on hover; `seed` staggers its bob. */
export function nuzlolEgg(kind: NuzlolEggKind, x: number, y: number, s: number, seed = 0): string {
  const egg = EGGS[kind]
  const r = r1(RADIUS * egg.size * s)
  const cy = r1(-r - 7 * s)
  const img = r1(r * 0.88)
  const ring = r1(Math.max(2, r * 0.16))
  const aura = egg.aura ? `<circle cy="${cy}" r="${r1(r * 1.55)}" fill="${egg.aura}" opacity=".2" class="glow-pulse"/>` : ''
  const notch = `M0,${r1(cy + r - 2)} l${r1(r * 0.2)},${r1(r * 0.22)} l${r1(-r * 0.2)},${r1(r * 0.22)} l${r1(-r * 0.2)},${r1(-r * 0.22)} Z`
  return `<g class="sc-egg" transform="translate(${r1(x)},${r1(y)})"><title>${egg.title}</title>`
    + `<ellipse cy="1" rx="${r1(r * 0.8)}" ry="${r1(r * 0.22)}" fill="#000" opacity=".32"/>`
    + `<g class="egg-bob" style="animation-delay:${r1(-seed * 4)}s">${aura}<g class="egg-tok">`
    + `<circle cy="${cy}" r="${r1(r + ring / 2 + 1)}" fill="#010a13"/>`
    + `<image href="${CHARACTERS}/${egg.icon}" x="${-img}" y="${r1(cy - img)}" width="${r1(img * 2)}" height="${r1(img * 2)}" clip-path="url(#nzs-egg-round)" preserveAspectRatio="xMidYMid slice"/>`
    + `<circle cy="${cy}" r="${r}" fill="none" stroke="url(#nzs-ring-win)" stroke-width="${ring}"/>`
    + `<circle cy="${cy}" r="${r1(r + ring / 2 + 0.6)}" fill="none" stroke="#010a13" stroke-opacity=".75" stroke-width="1.2"/>`
    + `<path d="${notch}" fill="url(#nzs-ring-win)" stroke="#010a13" stroke-opacity=".7" stroke-width=".9"/>`
    + '</g></g></g>'
}

/** A camp's trodden clearing, under its monster. */
export const nuzlolCampClearing = (x: number, y: number, s: number, ground: string) => `<ellipse cx="${r1(x)}" cy="${r1(y + 2 * s)}" rx="${r1(46 * s)}" ry="${r1(9 * s)}" fill="${ground}" opacity=".55"/>`
