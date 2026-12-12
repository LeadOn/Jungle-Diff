import type { LoLNuzlolGameEvent, LoLNuzlolGameRecord, LoLNuzlolRank, LoLNuzlolRunState } from '~/lib/types'
import { NUZLOL_TIERS, nuzlolAbsLp, nuzlolChampion, nuzlolNextIsCapture, nuzlolPlainText, nuzlolShortName } from '~/utils/lol-nuzlol'
import { NUZLOL_EGG_DEFS, type NuzlolEggKind, nuzlolEgg } from '~/utils/lol-nuzlol-scene-monsters'
import { tierEmblemUrl } from '~/utils/lol-tier'

/**
 * The run's mountain, ported from the standalone NuzLoL app's `scene.js`: every game is a step of a
 * trail whose altitude follows the LP, on the road to the Challenger summit; the weather follows the
 * results.
 *
 * Nothing here is drawn by hand: the landscape is the game client's own lobby paintings (the Rift by
 * night, the Rift at dusk, the Howling Abyss), one per stretch of the climb, cross-faded by
 * `NuzlolScene` as the trail scrolls by; tiers are the official rank emblems, monsters the in-game
 * portraits (`lol-nuzlol-scene-monsters.ts`), all served by Community Dragon. Over them the trail is
 * client UI: a gold hextech route, navy plates, medallions. The output is markup built from numbers
 * and from texts that go through `esc`; the component injects it with `v-html`.
 */

/** Height of the SVG frame; the scene is scaled to the element's height. */
export const NUZLOL_SCENE_HEIGHT = 600
const H = NUZLOL_SCENE_HEIGHT
const HORIZON = 312
const PAD_L = 250
const STEP = 150
/** Steps drawn ahead of the last game: as many as the API announces (`dto.upcoming`), closer together so most fit in view. */
const FUTURE = 10
const STEP_AHEAD = 115
const Y_TOP = 382
const Y_BOT = 506
const AHEAD = { div: 170, apex: 560, gap: 300, tail: 820 }

type Tier = typeof NUZLOL_TIERS[number]
type Weather = 'clear' | 'sunny' | 'rain' | 'storm' | 'snow' | 'fog' | 'blizzard'

const CLIENT_ART = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/content/src/leagueclient/gamemodeassets'

/** The client's lobby paintings the climb goes through, from the jungle floor to the frozen summit. */
export type NuzlolSceneArt = 'rift' | 'dusk' | 'abyss'
const ART: Record<NuzlolSceneArt, string> = {
  rift: `${CLIENT_ART}/classic_sru/img/gameflow-background.jpg`,
  dusk: `${CLIENT_ART}/jade/jade_sr_mapbackground.png`,
  abyss: `${CLIENT_ART}/aram/img/gameflow-background.jpg`,
}

interface Biome {
  label: string
  art: NuzlolSceneArt
  /** Fireflies along the trail. */
  night?: boolean
  /** No jungle plants nor wards in the snow. */
  snowy?: boolean
}

type BiomeKey = Tier | 'UNRANKED'

const BIOMES: Record<BiomeKey, Biome> = {
  UNRANKED: { label: 'Orée de la jungle', art: 'rift', night: true },
  IRON: { label: 'Marais oubliés', art: 'rift', night: true },
  BRONZE: { label: 'Lisière sauvage', art: 'rift', night: true },
  SILVER: { label: 'Bois des brumes', art: 'rift', night: true },
  GOLD: { label: 'Jungle dorée', art: 'dusk' },
  PLATINUM: { label: 'Rives turquoise', art: 'dusk' },
  EMERALD: { label: 'Cœur de la jungle', art: 'dusk' },
  DIAMOND: { label: 'Glaciers', art: 'abyss', snowy: true },
  MASTER: { label: 'Crêtes aurorales', art: 'abyss', night: true, snowy: true },
  GRANDMASTER: { label: 'Tempête de crête', art: 'abyss', night: true, snowy: true },
  CHALLENGER: { label: 'Le sommet', art: 'abyss', snowy: true },
}

/** The zip's tier names (French) and their medallion colours. */
export const NUZLOL_TIER_FR: Record<Tier, string> = {
  IRON: 'Fer', BRONZE: 'Bronze', SILVER: 'Argent', GOLD: 'Or', PLATINUM: 'Platine',
  EMERALD: 'Émeraude', DIAMOND: 'Diamant', MASTER: 'Master', GRANDMASTER: 'Grandmaster', CHALLENGER: 'Challenger',
}
export const NUZLOL_TIER_COLOR: Record<Tier, string> = {
  IRON: '#8a7f78', BRONZE: '#b0714a', SILVER: '#a9b4bf', GOLD: '#e0b04f', PLATINUM: '#4fb5a8',
  EMERALD: '#2fc274', DIAMOND: '#6b8cff', MASTER: '#b35cf0', GRANDMASTER: '#e5484d', CHALLENGER: '#f4d06f',
}

export const NUZLOL_WEATHER_FR: Record<Weather, string> = {
  clear: 'Clair', sunny: 'Grand soleil', rain: 'Pluie', storm: 'Orage', snow: 'Neige', fog: 'Brouillard', blizzard: 'Blizzard',
}

const DIVS = ['IV', 'III', 'II', 'I']

// ───────── rank helpers ─────────
export function nuzlolTier(tier: string | null | undefined): Tier | null {
  const t = (tier ?? '').toUpperCase()
  return (NUZLOL_TIERS as readonly string[]).includes(t) ? t as Tier : null
}

function fromAbs(abs: number): LoLNuzlolRank {
  const a = Math.max(0, Math.round(abs))
  if (a >= 2800) return { tier: 'MASTER', division: 'I', lp: a - 2800 }
  return { tier: NUZLOL_TIERS[Math.floor(a / 400)] ?? 'IRON', division: DIVS[Math.floor((a % 400) / 100)] ?? 'IV', lp: a % 100 }
}

/** Master and up: one division, and tiers the absolute LP cannot tell apart (the ladder's cut-offs move). */
const apexTier = (tier: string | null | undefined): boolean => NUZLOL_TIERS.indexOf(nuzlolTier(tier) ?? 'IRON') >= NUZLOL_TIERS.indexOf('MASTER')

/**
 * The rank held at each point of the trail. Below Master the absolute LP says it; from Master up it cannot, so the
 * rank each game recorded (`rankAfter`) is read, carried over a game that recorded none. The start, which has no game,
 * takes the current rank while nothing was played, else the first game's when it is Master or higher (wrong only if
 * that very game crossed a tier), else Master. Never the run's current tier for a game long past.
 */
function ranksPassed(run: LoLNuzlolRunState, pts: readonly { abs: number | null, game: LoLNuzlolGameRecord | null }[]): (LoLNuzlolRank | null)[] {
  const apexOf = (rank: LoLNuzlolRank | null | undefined, abs: number): LoLNuzlolRank | null => {
    const tier = nuzlolTier(rank?.tier)
    return tier && apexTier(tier) ? { tier, division: 'I', lp: rank?.lp ?? abs - 2800 } : null
  }
  let carried: LoLNuzlolRank | null = null
  return pts.map((p, idx) => {
    if (p.abs == null) return null
    if (run.mode === 'normal') return virtualRank(p.abs)
    if (p.abs < 2800) {
      carried = null
      return fromAbs(p.abs)
    }
    const recorded = idx === 0
      ? apexOf(run.games.length ? run.games[0]!.rankAfter : run.rank, p.abs)
      : apexOf(p.game?.rankAfter, p.abs)
    carried = recorded ?? (carried ? { ...carried, lp: p.abs - 2800 } : fromAbs(p.abs))
    return carried
  })
}

/** Normal queue: the virtual rank, with Grandmaster at 3200 and Challenger at 3600. */
function virtualRank(abs: number): LoLNuzlolRank {
  const a = Math.max(0, Math.round(abs))
  if (a >= 3600) return { tier: 'CHALLENGER', division: 'I', lp: a - 2800 }
  if (a >= 3200) return { tier: 'GRANDMASTER', division: 'I', lp: a - 2800 }
  return fromAbs(a)
}

/** "Platine II · 45 LP", "Platine II" with `short`, "Non classé" without a tier. */
export function nuzlolRankLabel(rank: LoLNuzlolRank | null | undefined, opts: { short?: boolean, unit?: string } = {}): string {
  const t = nuzlolTier(rank?.tier)
  if (!rank || !t) return 'Non classé'
  const apex = NUZLOL_TIERS.indexOf(t) >= 7
  const div = apex ? '' : ` ${(rank.division || '').toUpperCase()}`
  if (opts.short) return `${NUZLOL_TIER_FR[t]}${div}`
  return `${NUZLOL_TIER_FR[t]}${div} · ${rank.lp || 0} ${opts.unit ?? 'LP'}`
}

/** The altitude shown on the mountain: 2 m per LP. */
export const nuzlolAltitude = (abs: number | null | undefined): number => (abs == null ? 0 : Math.round(abs * 2))

export const nuzlolLpUnit = (run: LoLNuzlolRunState): string => (run.mode === 'normal' ? 'pts' : 'LP')

// ───────── small utilities ─────────
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}
const r1 = (n: number) => Math.round(n * 10) / 10
const fr = (n: number) => Math.round(n || 0).toLocaleString('fr-FR')
type Pt = [number, number]
const pathD = (pts: Pt[]) => (pts.length ? `M${pts.map(p => `${r1(p[0])},${r1(p[1])}`).join(' L')}` : '')

/** Escapes a text for SVG markup (content and attributes). */
function esc(text: string | number | null | undefined): string {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[ch] ?? ch))
}

function initials(name: string): string {
  return name.split(/[\s'’.-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }).replace('.', '').toUpperCase()

/** Paris day number of the run, 1 on the day it started. */
function dayOfRun(run: LoLNuzlolRunState, iso: string): number {
  if (!run.startedOn) return 1
  const day = (value: string) => {
    const [y, m, d] = new Date(value).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }).split('-').map(Number)
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)
  }
  return Math.round((day(iso) - day(run.startedOn)) / 86400000) + 1
}

function catmull(pts: Pt[], samples = 12): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[i + 2] ?? p2
    for (let s = 0; s < samples; s++) {
      const t = s / samples
      const t2 = t * t
      const t3 = t2 * t
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ])
    }
  }
  const lastPt = pts[pts.length - 1]
  if (lastPt) out.push(lastPt)
  return out
}

// ───────── easter eggs ─────────
/** Which jungle camp lives along which tier's stretch of the trail. */
const CAMPS: Record<BiomeKey, NuzlolEggKind[]> = {
  UNRANKED: ['wolves', 'raptors', 'gromp', 'scuttle'],
  IRON: ['krugs', 'wolves', 'grubs', 'scuttle'],
  BRONZE: ['raptors', 'krugs', 'red', 'grubs'],
  SILVER: ['wolves', 'gromp', 'blue', 'herald', 'scuttle'],
  GOLD: ['blue', 'raptors', 'red', 'infernal', 'herald'],
  PLATINUM: ['gromp', 'red', 'blue', 'ocean', 'mountain', 'scuttle'],
  EMERALD: ['blue', 'red', 'raptors', 'cloud', 'atakhan'],
  DIAMOND: ['poro', 'krugs', 'cloud'],
  MASTER: ['poro', 'elder'],
  GRANDMASTER: ['poro', 'elder'],
  CHALLENGER: [],
}
const PLANTS: NuzlolEggKind[] = ['blastCone', 'scryersBloom']

/**
 * The segment's easter eggs: a camp every other segment or so, now and then a jungle plant or a ward.
 * They keep to the band under the trail, clear of its steps and their plates.
 */
function easterEggs(i: number, x0: number, key: BiomeKey, trailY: (x: number) => number, rand: () => number, stepXs: number[]) {
  const out: { y: number, svg: string }[] = []
  const place = (kind: NuzlolEggKind) => {
    for (let tries = 0; tries < 8; tries++) {
      const x = x0 + STEP * (0.15 + rand() * 0.7)
      const top = trailY(x) + (stepXs.some(nx => Math.abs(nx - x) < 80) ? 120 : 70)
      if (top > 560) continue
      const y = top + rand() * (560 - top)
      out.push({ y, svg: nuzlolEgg(kind, x, y, 0.85 + ((y - HORIZON) / (H - HORIZON)) * 0.45, rand()) })
      return
    }
  }
  const camps = CAMPS[key]
  if (i % 2 === 1 && camps.length && rand() < 0.8) place(camps[Math.floor(rand() * camps.length)]!)
  if (!BIOMES[key].snowy && rand() < 0.3) place(PLANTS[Math.floor(rand() * PLANTS.length)]!)
  if (!BIOMES[key].snowy && rand() < 0.12) place('ward')
  return out
}

// ───────── trail ─────────
interface TrailPoint {
  i: number
  abs: number | null
  game: LoLNuzlolRunState['games'][number] | null
  biome: BiomeKey
  x: number
  y: number
}

const biomeOf = (rank: LoLNuzlolRank | null | undefined): BiomeKey => nuzlolTier(rank?.tier) ?? 'UNRANKED'

function computeTrail(run: LoLNuzlolRunState) {
  const games = run.games
  const firstKnown = games.find(g => g.absAfter != null)
  const baseAbs = firstKnown?.absAfter != null ? firstKnown.absAfter - (firstKnown.lpDelta ?? 0) : nuzlolAbsLp(run.rank)
  let lastAbs = baseAbs
  const pts: TrailPoint[] = [{ i: 0, abs: baseAbs, game: null, biome: biomeOf(baseAbs != null ? fromAbs(baseAbs) : null), x: 0, y: 0 }]
  games.forEach((g, k) => {
    if (g.absAfter != null) lastAbs = g.absAfter
    pts.push({ i: k + 1, abs: lastAbs, game: g, biome: biomeOf(lastAbs != null ? fromAbs(lastAbs) : null), x: 0, y: 0 })
  })
  const known = pts.map(p => p.abs).filter((v): v is number => v != null)
  let lo: number | null = null
  let hi: number | null = null
  if (known.length) {
    lo = Math.min(...known) - 40
    hi = Math.max(...known) + 40
    if (hi - lo < 240) {
      const m = (hi + lo) / 2
      lo = m - 120
      hi = m + 120
    }
  }
  const yOf = (abs: number | null, i: number) => (abs == null || lo == null || hi == null ? 452 + Math.sin(i * 1.3) * 10 : Y_BOT - ((abs - lo) / (hi - lo)) * (Y_BOT - Y_TOP))
  for (const p of pts) {
    p.x = PAD_L + p.i * STEP
    p.y = yOf(p.abs, p.i)
  }
  return { pts, lo, hi, yOf }
}

/** The weather follows the results: fog when paused or someone is sad, storms after deaths, sun on a streak. */
export function nuzlolWeather(run: LoLNuzlolRunState): Weather {
  const valid = run.games.filter(g => g.valid)
  const deaths = valid.slice(-3).filter(g => g.died).length
  const lastG = valid[valid.length - 1]
  const biome = BIOMES[biomeOf(run.rank)]
  if (run.status === 'paused' || run.team.some(uid => nuzlolChampion(run, uid)?.sad)) return 'fog'
  if (deaths >= 2) return biome.snowy ? 'blizzard' : 'storm'
  if (lastG && !lastG.win) return biome.snowy ? 'snow' : 'rain'
  if (run.streak >= 3) return 'sunny'
  return biome.snowy ? 'snow' : 'clear'
}

/** What a win has brought lately: the average gain of the last ten wins that gained LP (or points), or null before any. */
export function nuzlolWinGain(run: LoLNuzlolRunState): number | null {
  const gains = run.games.filter(g => g.valid && g.win && (g.lpDelta ?? 0) > 0).slice(-10).map(g => g.lpDelta!)
  return gains.length ? gains.reduce((a, b) => a + b, 0) / gains.length : null
}

/**
 * How many wins still open the next capture round at the recent pace (losses take nothing from it): the capture
 * game is the one after them. 0 when the next game already is one; null without a pace to go by.
 */
export function nuzlolWinsToRound(run: LoLNuzlolRunState): number | null {
  if (nuzlolNextIsCapture(run)) return 0
  const gain = nuzlolWinGain(run)
  if (!gain) return null
  return Math.max(1, Math.ceil(Math.max(0, run.rules.roundEveryLP - (run.rounds.progress || 0)) / gain))
}

/** When the next capture round opens, in words, with the wins it takes at the recent pace. */
export function nuzlolNextRoundText(run: LoLNuzlolRunState): string {
  // Every placement game is a capture game.
  if (nuzlolNextIsCapture(run)) return 'prochaine game'
  const r = run.rules
  const wins = nuzlolWinsToRound(run)
  const pace = wins ? ` · ≈ ${wins} victoire${wins > 1 ? 's' : ''}` : ''
  return `dans ${Math.max(0, r.roundEveryLP - (run.rounds.progress || 0))} ${nuzlolLpUnit(run)} gagnés${pace}`
}

// ───────── road to Challenger ─────────
interface Mark { x: number, abs?: number, tier: Tier, division?: string, major: boolean }

/** Milestones of the road left: each division up to Master, then Grandmaster and the Challenger summit. */
function roadAhead(run: LoLNuzlolRunState, startX: number) {
  const cur = nuzlolAbsLp(run.rank)
  const tier = nuzlolTier(run.rank?.tier)
  const ti = tier ? NUZLOL_TIERS.indexOf(tier) : -1
  const marks: Mark[] = []
  let x = startX
  let abs = cur ?? 0
  if (ti < 7) {
    for (let next = Math.floor(abs / 100) * 100 + 100; next <= 2800; next += 100) {
      x += Math.max(80, ((next - abs) / 100) * AHEAD.div)
      abs = next
      const r = fromAbs(next)
      marks.push({ x, abs: next, tier: nuzlolTier(r.tier) ?? 'IRON', division: r.division, major: next % 400 === 0 })
    }
  }
  if (ti < 8) {
    x += AHEAD.apex
    marks.push({ x, tier: 'GRANDMASTER', major: true })
  }
  x += ti < 9 ? AHEAD.apex : AHEAD.gap
  return { marks, summitX: x }
}

/** A tier's milestone: its official emblem over the route, its name and altitude on a plate. */
function milestone(x: number, y: number, tier: Tier, sub: string): string {
  const label = NUZLOL_TIER_FR[tier].toUpperCase()
  const w = Math.max(label.length * 9 + 26, sub.length * 6.6 + 26)
  return `<g class="sc-mile" transform="translate(${r1(x)},${r1(y)})">`
    + `<circle cy="-58" r="46" fill="${NUZLOL_TIER_COLOR[tier]}" opacity=".18" class="glow-pulse"/>`
    + `<image href="${tierEmblemUrl({ tier })}" x="-64" y="-124" width="128" height="128"/>`
    + `<rect x="${r1(-w / 2)}" y="-12" width="${r1(w)}" height="${sub ? 36 : 24}" rx="3" class="sc-plate win"/>`
    + `<text y="2" class="sc-mile-t">${esc(label)}</text>${sub ? `<text y="17" class="sc-mile-s">${esc(sub)}</text>` : ''}</g>`
}

/** A division on the road ahead: a waypoint on the route, its name on a small plate under it. */
function kmStone(x: number, y: number, text: string): string {
  const w = text.length * 5.6 + 14
  return `<g class="sc-km" transform="translate(${r1(x)},${r1(y)})"><path d="M0,-35 L5,-30 L0,-25 L-5,-30 Z" class="sc-km-dot"/><rect x="${r1(-w / 2)}" y="-17" width="${r1(w)}" height="14" rx="2"/><text y="-7">${esc(text)}</text></g>`
}

/**
 * A rank passed on the trail behind: the stone the road ahead had there, kept, with the tier's emblem — larger on a
 * new tier, red when the game took the division back.
 */
function pastStone(x: number, y: number, rank: LoLNuzlolRank, kind: 'up' | 'tier' | 'down' | 'start'): string {
  const tier = nuzlolTier(rank.tier) ?? 'IRON'
  const apex = NUZLOL_TIERS.indexOf(tier) >= 7
  const text = `${NUZLOL_TIER_FR[tier].toUpperCase()}${apex ? '' : ` ${rank.division}`}`
  const w = text.length * 6.2 + 16
  const size = kind === 'tier' ? 46 : 30
  return `<g class="sc-past sc-past-${kind}" transform="translate(${r1(x)},${r1(y)})"><title>${esc(kind === 'start' ? `Départ · ${text}` : kind === 'down' ? `Redescendu · ${text}` : `Atteint · ${text}`)}</title>`
    + `<image href="${tierEmblemUrl({ tier })}" x="${-size / 2}" y="${-size - 16}" width="${size}" height="${size}"/>`
    + `<rect x="${r1(-w / 2)}" y="-17" width="${r1(w)}" height="15" rx="2"/><text y="-6.5">${esc(text)}</text></g>`
}

// ───────── trail pieces ─────────
function portrait(icon: string, name: string, r: number, key: string, cls = ''): string {
  return `<clipPath id="nzs-cp-${key}"><circle r="${r}"/></clipPath><circle r="${r}" fill="hsl(${(name.length * 47) % 360} 30% 26%)"/>`
    + `<text class="sc-ini" dy="4" style="font-size:${Math.round(r * 0.75)}px">${esc(initials(name))}</text>`
    + (icon ? `<image href="${esc(icon)}" x="${-r}" y="${-r}" width="${r * 2}" height="${r * 2}" clip-path="url(#nzs-cp-${key})" class="${cls}" preserveAspectRatio="xMidYMid slice"/>` : '')
}

type NodeKind = 'win' | 'loss' | 'dead' | 'invalid' | 'start'

function medallion(icon: string, name: string, kind: NodeKind, key: string, current: boolean): string {
  const ring = { win: 'nzs-ring-win', loss: 'nzs-ring-loss', dead: 'nzs-ring-loss', invalid: 'nzs-ring-grey', start: 'nzs-ring-start' }[kind]
  const cls = kind === 'dead' ? 'sc-dead-img' : kind === 'invalid' ? 'sc-dim' : ''
  const notch = (y: number) => `<path d="M0,${y} L5,${y + 6 * Math.sign(-y)} L0,${y + 11 * Math.sign(-y)} L-5,${y + 6 * Math.sign(-y)} Z" fill="url(#${ring})" stroke="#010a13" stroke-width="1"/>`
  return '<ellipse cy="34" rx="26" ry="6" fill="#000" opacity=".38"/>'
    + `<g filter="url(#nzs-node-shadow)">${notch(-38)}${notch(38)}<circle r="31.5" fill="#010a13"/><circle r="30" fill="url(#${ring})"/><circle r="26.5" fill="#010a13"/></g>`
    + '<circle r="28.2" fill="none" stroke="#010a13" stroke-opacity=".5" stroke-width=".8"/>'
    + portrait(icon, name, 25, key, cls)
    + '<circle r="25.2" fill="none" stroke="#c8aa6e" stroke-opacity=".5" stroke-width="1"/>'
    + (kind === 'dead' ? '<path d="M-14,-14 L14,14 M14,-14 L-14,14" stroke="#e5484d" stroke-width="3" stroke-linecap="round" opacity=".85"/>' : '')
    + (current ? '<circle r="32.5" fill="none" stroke="#f0e6d2" stroke-width="1.4" opacity=".9"/>' : '')
}

/**
 * A game ahead: what it is worth as the API announces it (a quest marker in the client's colours — a wheel
 * for a capture game, chevrons for double XP, a target for an objective — over a plate naming it, the
 * details on hover), a plain step for a game without an event (`null`; the one the next round should fall on
 * at the recent pace shows a dashed wheel), or a question mark when the API does not say (a build before
 * `upcoming`).
 */
function futureNode(x: number, y: number, k: number, ev: LoLNuzlolGameEvent | null | undefined, roundAt: number | null): string {
  if (ev === null) {
    const at = `<g transform="translate(${r1(x)},${r1(y)})" opacity="${r1(1 - k * 0.05)}">`
    if (k === roundAt) {
      return `${at}<title>${esc(`${k + 1}e game à venir : game de capture si tu gagnes celles d’avant, au rythme de tes dernières victoires.`)}</title>`
        + '<ellipse cy="18" rx="15" ry="4" fill="#000" opacity=".3"/><circle r="16" class="sc-future"/><g class="sc-ico capture maybe">'
        + '<circle r="7"/><path d="M0,-7 V7 M-7,0 H7 M-4.9,-4.9 L4.9,4.9 M4.9,-4.9 L-4.9,4.9"/></g></g>'
    }
    return `${at}<title>${esc(`${k === 0 ? 'Prochaine game' : `${k + 1}e game à venir`} : sans événement.`)}</title><ellipse cy="12" rx="10" ry="3" fill="#000" opacity=".25"/><circle r="9" class="sc-future"/><circle r="2.6" class="sc-pip"/></g>`
  }
  if (!ev) {
    return `<g transform="translate(${r1(x)},${r1(y)})" opacity="${r1(1 - k * 0.08)}"><ellipse cy="14" rx="12" ry="3.5" fill="#000" opacity=".25"/><circle r="12" class="sc-future"/><text class="sc-q" dy="4">?</text></g>`
  }
  const kind = ev.kind === 'capture' ? 'capture' : ev.kind === 'doubleXp' ? 'xp' : 'goal'
  const icon = {
    capture: '<circle r="7"/><path d="M0,-7 V7 M-7,0 H7 M-4.9,-4.9 L4.9,4.9 M4.9,-4.9 L-4.9,4.9"/>',
    xp: '<path d="M-6,1 L0,-5 L6,1 M-6,7 L0,1 L6,7"/>',
    goal: '<circle r="7"/><circle r="3.5"/><circle r="1.3" class="dot"/>',
  }[kind]
  const tag = kind === 'capture' ? 'CAPTURE' : kind === 'xp' ? 'DOUBLE XP' : `+${fr(ev.gold)} OR`
  const label = nuzlolPlainText(ev.label)
  const what = kind === 'capture'
    ? 'game de capture'
    : kind === 'xp'
      ? 'double XP, une victoire vaut deux niveaux'
      : `objectif, ${label.charAt(0).toLowerCase()}${label.slice(1)} (+${fr(ev.gold)} or)`
  // Only a round opened by LP changes what is announced, and it cannot change the very next game.
  const maybe = k > 0 && kind !== 'capture' ? ', sauf si un round de capture s’ouvre avant' : ''
  const w = tag.length * 8.4 + 18
  return `<g transform="translate(${r1(x)},${r1(y)})" opacity="${r1(1 - k * 0.04)}"><title>${esc(`${k === 0 ? 'Prochaine game' : `${k + 1}e game à venir`} : ${what}${maybe}.`)}</title>`
    + '<ellipse cy="22" rx="18" ry="5" fill="#000" opacity=".3"/>'
    + `<circle r="20" class="sc-future ${kind}"/><g class="sc-ico ${kind}" transform="scale(1.4)">${icon}</g>`
    + `<g class="sc-tag ${kind}" transform="translate(0,31)"><rect x="${r1(-w / 2)}" y="0" width="${r1(w)}" height="20" rx="2"/><text y="14.5">${esc(tag)}</text></g></g>`
}

type CalloutKind = 'dark' | 'gold' | 'red' | 'light' | 'green' | 'shiny'

function callout(x: number, y: number, text: string, kind: CalloutKind = 'dark', sub = '', pulse = false): string {
  const w = Math.max(text.length * 8.4, sub.length * 6.9) + 26
  const h = sub ? 36 : 22
  return `<g class="sc-call sc-call-${kind}${pulse ? ' pulse' : ''}" transform="translate(${r1(x)},${r1(y)})">`
    + `<rect x="${r1(-w / 2)}" y="${-h}" width="${r1(w)}" height="${h}" rx="4"/><text y="${sub ? -21 : -7}">${esc(text)}</text>`
    + (sub ? `<text y="-7" class="sub">${esc(sub)}</text>` : '')
    + '<path d="M-5,0 L0,7 L5,0 Z" class="tip"/></g>'
}

/** A day's sign under the trail: a navy plate with a gold edge. */
function signpost(x: number, y: number, text: string): string {
  const w = text.length * 7.6 + 20
  return `<g class="sc-sign" transform="translate(${r1(x)},${r1(Math.min(y, H - 30))})"><rect x="0" y="-18" width="${r1(w)}" height="19" rx="2"/><rect x="0" y="-18" width="3" height="19" class="edge"/><text x="11" y="-5">${esc(text)}</text></g>`
}

/** A rank-up or a badge on a step: the tier's official emblem over a plate. */
function crestSign(x: number, y: number, label: string, tier: Tier): string {
  const w = label.length * 7.2 + 18
  return `<g class="sc-crest" transform="translate(${r1(x)},${r1(y)})"><image href="${tierEmblemUrl({ tier })}" x="-28" y="-62" width="56" height="56"/>`
    + `<rect x="${r1(-w / 2)}" y="-16" width="${r1(w)}" height="18" rx="3" class="sc-plate win"/><text y="-6" class="sc-crest-t">${esc(label.toUpperCase())}</text></g>`
}

// ───────── backdrop ─────────
/** The client's paintings, stacked: `NuzlolScene` shows the one of the stretch in view (`data-art`). */
function renderArt(): string {
  return (Object.keys(ART) as NuzlolSceneArt[]).map(k => `<div class="sc-art sc-art-${k}" style="background-image:url('${ART[k]}')"></div>`).join('')
}

function weatherLayer(weather: Weather): string {
  const r = rng(99)
  if (weather === 'rain' || weather === 'storm') {
    let drops = ''
    for (let i = 0; i < 120; i++) drops += `<i style="left:${r1(r() * 100)}%;animation-delay:${r1(-r() * 1.2)}s;animation-duration:${r1(0.55 + r() * 0.35)}s;opacity:${r1(0.25 + r() * 0.5)}"></i>`
    return `<div class="sc-weather rain">${drops}</div>${weather === 'storm' ? '<div class="sc-flash"></div>' : ''}`
  }
  if (weather === 'snow' || weather === 'blizzard') {
    const n = weather === 'blizzard' ? 170 : 80
    let flakes = ''
    for (let i = 0; i < n; i++) flakes += `<i style="left:${r1(r() * 100)}%;animation-delay:${r1(-r() * 8)}s;animation-duration:${r1((weather === 'blizzard' ? 2.5 : 7) + r() * 4)}s;width:${r1(2 + r() * 3)}px;height:${r1(2 + r() * 3)}px;opacity:${r1(0.4 + r() * 0.5)}"></i>`
    return `<div class="sc-weather snow ${weather}">${flakes}</div>`
  }
  if (weather === 'fog') return '<div class="sc-weather fog"></div>'
  if (weather === 'sunny') return '<div class="sc-weather sunny"></div>'
  return ''
}

// ───────── the scene ─────────
export interface NuzlolSceneTick {
  top: string
  label: string
  altitude: string
}

export interface NuzlolSceneModel {
  weather: Weather
  weatherLabel: string
  biomeKey: BiomeKey
  biomeLabel: string
  /** The client's paintings behind the trail, the trail (the scrolling SVG) and the weather. */
  art: string
  track: string
  weatherHtml: string
  /** The painting of the current tier, and where along the trail (frame units) each painting starts. */
  artKey: NuzlolSceneArt
  artZones: { x: number, art: NuzlolSceneArt }[]
  /** The trail's width in the 600-high frame, and where the last step stands. */
  width: number
  focusX: number
  ticks: NuzlolSceneTick[]
  here: { top: string, label: string }
  rankColor: string | null
  rankLabel: string
  sub: string
  mmr: string | null
}

export interface NuzlolSceneOptions {
  /** A champion's square icon (Data Dragon); an empty string falls back to initials. */
  icon: (championId: string) => string
  /**
   * What the next games are worth, the next one first (`dto.upcoming`): `null` for a game without an event; absent,
   * the steps ahead are question marks.
   */
  upcoming?: (LoLNuzlolGameEvent | null)[]
}

export function nuzlolScene(run: LoLNuzlolRunState, opts: NuzlolSceneOptions): NuzlolSceneModel {
  const { pts, lo, hi, yOf } = computeTrail(run)
  const last = pts[pts.length - 1]!
  const curKey = biomeOf(run.rank)
  const B = BIOMES[curKey]
  const weather = nuzlolWeather(run)
  const seed = run.number * 7919 + 17 + run.playerId * 131

  const future: Pt[] = []
  for (let k = 1; k <= FUTURE; k++) future.push([last.x + k * STEP_AHEAD, Math.max(Y_TOP - 6, last.y - k * 8 + Math.sin((last.i + k) * 1.7) * 7)])
  const trailPts: Pt[] = pts.map(p => [p.x, p.y])
  const first = trailPts[0]!
  const curve = catmull([[0, first[1] + 18], [PAD_L * 0.5, first[1] + 6], ...trailPts], 14)
  const futureCurve = catmull([trailPts[trailPts.length - 1]!, ...future], 14)

  // The road goes on to the Challenger summit: never a visible end.
  const fEnd = future[future.length - 1]!
  const { marks, summitX } = roadAhead(run, fEnd[0])
  const W = summitX + AHEAD.tail
  const baseX = summitX - 300
  const baseY = HORIZON + 46
  const aheadPts: Pt[] = [fEnd]
  for (let x = fEnd[0] + 130; x < baseX; x += 130) {
    const t = (x - fEnd[0]) / (baseX - fEnd[0])
    aheadPts.push([x, fEnd[1] + (baseY - fEnd[1]) * t + Math.sin(x / 170) * 10 * (1 - t)])
  }
  aheadPts.push([baseX, baseY])
  const aheadCurve = catmull(aheadPts, 10)
  const climb = catmull([[baseX, baseY], [summitX - 250, 322], [summitX - 110, 286], [summitX - 205, 242], [summitX - 60, 204], [summitX - 128, 160], [summitX - 4, 116], [summitX + 40, 54]], 10)
  const all = [...curve, ...futureCurve, ...aheadCurve]
  // The trail's height at x, asked for every egg, stone and mark: the points run left to right, so a binary search
  // finds the segment (a linear scan made a long run's mountain quadratic). Should a curve fold back on itself, the
  // segment found may not hold x: the scan then settles it.
  const trailY = (x: number): number => {
    if (x <= all[0]![0]) return all[0]![1]
    if (x >= all[all.length - 1]![0]) return all[all.length - 1]![1]
    let lo = 0
    let hi = all.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (all[mid]![0] <= x) lo = mid
      else hi = mid
    }
    const at = (i: number) => {
      const a = all[i]!
      const b = all[i + 1]!
      return a[1] + (b[1] - a[1]) * ((x - a[0]) / ((b[0] - a[0]) || 1))
    }
    if (x >= all[lo]![0] && x <= all[lo + 1]![0]) return at(lo)
    for (let i = 0; i < all.length - 1; i++) if (x >= all[i]![0] && x <= all[i + 1]![0]) return at(i)
    return all[all.length - 1]![1]
  }
  const zones: [number, Tier][] = marks.filter(m => m.major).map(m => [m.x, m.tier])
  zones.push([summitX - 420, 'CHALLENGER'])
  const segBiome = (x: number): BiomeKey => {
    const idx = Math.round((x - PAD_L) / STEP)
    if (idx <= 0) return pts[0]!.biome
    if (idx < pts.length) return pts[idx]!.biome
    let b: BiomeKey = curKey
    for (const [zx, t] of zones) if (x >= zx) b = t
    return b
  }
  // Which painting is behind each stretch of the trail.
  const artZones: { x: number, art: NuzlolSceneArt }[] = []
  for (let x = 0; x <= W; x += STEP / 2) {
    const art = BIOMES[segBiome(x)].art
    if (artZones[artZones.length - 1]?.art !== art) artZones.push({ x, art })
  }

  // The easter eggs: the jungle's monsters as in-game icons, in depth order.
  const stepXs = [...pts.map(p => p.x), ...future.map(f => f[0])]
  const eggs: { y: number, svg: string }[] = []
  for (let i = 1; PAD_L + (i + 0.5) * STEP < summitX - 700; i++) {
    const x0 = PAD_L + (i - 0.5) * STEP
    eggs.push(...easterEggs(i, x0, segBiome(x0 + STEP / 2), trailY, rng(seed + i * 977 + 3), stepXs))
  }
  eggs.sort((a, b) => a.y - b.y)

  // Steps and labels
  const wheelsByGame = new Map(run.wheels.map(w => [w.gameNo, w]))
  const nodes: string[] = []
  const labels: string[] = []
  let curDay = 0
  pts.forEach((p, idx) => {
    const g = p.game
    if (!g) {
      const starter = run.champions.find(c => c.obtainedHow === 'starter')
      nodes.push(`<g transform="translate(${r1(p.x)},${r1(p.y)})">${medallion(starter ? opts.icon(starter.championId) : '', starter?.name ?? '?', 'start', 'n0', pts.length === 1)}<g transform="translate(0,46)"><rect x="-30" y="-10" width="60" height="18" rx="3" class="sc-plate"/><text class="sc-no">DÉPART</text></g></g>`)
      if (run.startedOn) {
        curDay = 1
        labels.push(signpost(p.x - 20, p.y + 84, `JOUR 1 · ${dateLabel(run.startedOn)}`))
      }
      return
    }
    const day = dayOfRun(run, g.endedOn)
    if (day !== curDay) {
      curDay = day
      labels.push(signpost(p.x - 70, p.y + 84, `JOUR ${day} · ${dateLabel(g.endedOn)}`))
    }
    const isLast = idx === pts.length - 1
    const ch = nuzlolChampion(run, g.uid)
    const id = ch?.championId ?? g.championId ?? ''
    const name = ch ? nuzlolShortName(ch) : g.championName
    const kind: NodeKind = !g.valid ? 'invalid' : g.died ? 'dead' : g.win ? 'win' : 'loss'
    const result = g.valid ? (g.win ? 'Victoire' : 'Défaite') : 'Hors run'
    let n = `<g class="sc-node sc-${kind}" transform="translate(${r1(p.x)},${r1(p.y)})" data-no="${g.no}" role="button" tabindex="0" aria-label="${esc(`Game ${g.no} · ${name} · ${result} ${g.kills}/${g.deaths}/${g.assists}`)}"><title>${esc(`#${g.no} · ${name} · ${result} ${g.kills}/${g.deaths}/${g.assists}`)}</title>`
    if (isLast) n += '<circle r="40" class="sc-halo"/>'
    n += medallion(id ? opts.icon(id) : '', name, kind, `g${g.no}`, isLast)
    const plate = g.died ? `#${g.no} · MORT` : !g.valid ? `#${g.no} · HORS RUN` : `#${g.no}`
    const pw = plate.length * 7 + 16
    n += `<g transform="translate(0,46)"><rect x="${r1(-pw / 2)}" y="-10" width="${r1(pw)}" height="18" rx="3" class="sc-plate ${kind}"/><text class="sc-no">${esc(plate)}</text></g>`
    const w = wheelsByGame.get(g.no)
    const lift = (g.no % 2) * 26
    let stack = 0
    if (w?.status === 'done' && w.resultUid && w.kind !== 'sanction') {
      const cap = nuzlolChampion(run, w.resultUid)
      if (cap) {
        n += `<g transform="translate(22,-22)"><circle r="13" fill="#0c0d12" stroke="#e0a84a" stroke-width="2.5"/>${portrait(opts.icon(cap.championId), cap.name, 11, `cap${g.no}`)}</g>`
        labels.push(callout(p.x, p.y - 52 - lift, `CAPTURE · ${cap.name.toUpperCase()}`, 'gold'))
        stack++
      }
    } else if (w && w.kind !== 'sanction' && (w.status === 'ready' || w.status === 'spun')) {
      labels.push(callout(p.x, p.y - 52 - lift, 'ROUE PRÊTE', 'gold', '', true))
      stack++
    } else if (g.captureResult === 'lost' || g.captureResult === 'none') {
      labels.push(callout(p.x, p.y - 52 - lift, 'CAPTURE PERDUE', 'red'))
      stack++
    } else if (g.captureResult === 'postponed') {
      labels.push(callout(p.x, p.y - 52 - lift, 'CAPTURE REPORTÉE', 'light'))
      stack++
    }
    for (const d of g.drops) {
      const cap = nuzlolChampion(run, d.uid)
      labels.push(callout(p.x, p.y - 52 - lift - stack * 26, `${d.shiny ? '✦ SHINY · ' : 'DROP · '}${(cap?.name ?? d.name).toUpperCase()}`, d.shiny ? 'shiny' : 'green'))
      stack++
    }
    if (g.mvp && g.valid) {
      labels.push(callout(p.x, p.y - 52 - lift - stack * 26, 'MVP', 'light'))
      stack++
    }
    const nextG = run.games[idx]
    if (g.valid && g.streak >= 3 && !(nextG && nextG.valid && nextG.win)) labels.push(callout(p.x, p.y - 52 - lift - stack * 26, `SÉRIE ${g.streak}`, 'light'))
    const won = Object.entries(run.badges).filter(([, bd]) => bd.gameNo === g.no && !bd.initial).map(([t]) => nuzlolTier(t)).filter((t): t is Tier => !!t)
    if (won.length) {
      const top = won.sort((a, b) => NUZLOL_TIERS.indexOf(b) - NUZLOL_TIERS.indexOf(a))[0]!
      labels.push(crestSign(p.x + 80, p.y + 10, `Badge ${NUZLOL_TIER_FR[top]}`, top))
    }
    nodes.push(`${n}</g>`)
  })

  const live = run.status === 'active' || run.status === 'paused'
  // The game the next round should fall on: after the wins it still takes at the recent pace (not the next game,
  // unless it already is a capture game). Further than the steps drawn, the last one carries the callout.
  const winsToRound = nuzlolWinsToRound(run)
  const roundAt = winsToRound == null ? 0 : Math.min(FUTURE - 1, winsToRound)
  const futNodes = future.map(([fx, fy], k) => futureNode(fx, fy, k, live ? opts.upcoming?.[k] : undefined, winsToRound != null && winsToRound < FUTURE ? winsToRound : null)).join('')
  // The ranks passed: a stone between the two games where the division changed, and the starting rank at the start.
  const pastRanks = ranksPassed(run, pts)
  const rankKey = (r: LoLNuzlolRank) => `${r.tier}${apexTier(r.tier) ? '' : r.division}`
  const pastSvg = pts.map((p, idx) => {
    const here = pastRanks[idx]
    if (p.abs == null || !here) return ''
    if (idx === 0) return pastStone(p.x - STEP / 2, trailY(p.x - STEP / 2) + 30, here, 'start')
    const prev = pts[idx - 1]!
    const before = pastRanks[idx - 1]
    if (prev.abs == null || !before) return ''
    if (rankKey(before) === rankKey(here)) return ''
    const x = (prev.x + p.x) / 2
    const kind = p.abs < prev.abs ? 'down' : before.tier !== here.tier ? 'tier' : 'up'
    return pastStone(x, trailY(x) + 30, here, kind)
  }).join('')
  const marksSvg = marks.map((m) => {
    const y = trailY(m.x)
    if (m.major) return milestone(m.x, y, m.tier, m.abs != null ? `${fr(nuzlolAltitude(m.abs))} m` : '')
    return kmStone(m.x, y + 30, `${NUZLOL_TIER_FR[m.tier].toUpperCase()} ${m.division ?? ''}`)
  }).join('')
  // The summit: Challenger's emblem at the top of the climb.
  const peak = `<g transform="translate(${r1(summitX + 40)},86)"><circle r="78" fill="url(#nzs-summit)" class="glow-pulse"/><image href="${tierEmblemUrl({ tier: 'CHALLENGER' })}" x="-84" y="-96" width="168" height="168"/></g>`
    + callout(summitX - 120, 52, 'CHALLENGER', 'gold', 'le sommet')
  const gm = marks.find(m => m.tier === 'GRANDMASTER')
  const baron = gm ? nuzlolEgg('baron', gm.x + 230, 522, 1.3) : ''
  const roundStep = future[roundAt]!
  const capture = nuzlolNextIsCapture(run)
  if (live) labels.push(callout(roundStep[0], roundStep[1] - 42, capture ? 'GAME DE CAPTURE' : 'PROCHAIN ROUND', capture ? 'gold' : 'dark', nuzlolNextRoundText(run), capture))

  const fireflies = B.night
    ? Array.from({ length: 14 }, (_, i) => {
        const r = rng(seed + 300 + i)
        const fx = last.x - 600 + r() * 1300
        const fy = HORIZON + 40 + r() * 200
        return `<circle cx="${r1(fx)}" cy="${r1(fy)}" r="1.8" class="firefly" style="animation-delay:${r1(-r() * 6)}s;animation-duration:${r1(4 + r() * 4)}s"/>`
      }).join('')
    : ''

  const track = `<svg class="sc-track-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMin meet" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${NUZLOL_EGG_DEFS}
      <linearGradient id="nzs-ring-win" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f0e6d2"/><stop offset=".35" stop-color="#c8aa6e"/><stop offset=".7" stop-color="#a07c3c"/><stop offset="1" stop-color="#5b3e14"/></linearGradient>
      <linearGradient id="nzs-ring-loss" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffcbbf"/><stop offset=".35" stop-color="#d6483e"/><stop offset=".7" stop-color="#a02a24"/><stop offset="1" stop-color="#4b0f0c"/></linearGradient>
      <linearGradient id="nzs-ring-grey" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e0e4e8"/><stop offset=".35" stop-color="#8f979f"/><stop offset=".7" stop-color="#5d646c"/><stop offset="1" stop-color="#262b31"/></linearGradient>
      <linearGradient id="nzs-ring-start" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d8fffb"/><stop offset=".35" stop-color="#0ac8b9"/><stop offset=".7" stop-color="#0a8a9c"/><stop offset="1" stop-color="#00405c"/></linearGradient>
      <radialGradient id="nzs-summit"><stop offset="0" stop-color="${NUZLOL_TIER_COLOR.CHALLENGER}" stop-opacity=".5"/><stop offset="1" stop-color="${NUZLOL_TIER_COLOR.CHALLENGER}" stop-opacity="0"/></radialGradient>
      <filter id="nzs-node-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".55"/></filter>
    </defs>
    <line x1="0" x2="${r1(fEnd[0] + 120)}" y1="${r1(last.y)}" y2="${r1(last.y)}" class="sc-proj"/>
    <path d="${pathD(aheadCurve)} ${pathD(climb).replace('M', 'L')}" class="sc-route-far"/>
    <path d="${pathD(futureCurve)}" class="sc-route-next"/>
    <path d="${pathD(curve)}" class="sc-route-shadow"/>
    <path d="${pathD(curve)}" class="sc-route-edge"/>
    <path d="${pathD(curve)}" class="sc-route"/>
    <path d="${pathD(curve)}" class="sc-route-glint"/>
    ${marksSvg}
    ${pastSvg}
    ${eggs.map(e => e.svg).join('')}
    ${baron}
    ${futNodes}
    ${nodes.join('')}
    ${fireflies}
    ${peak}
    ${labels.join('')}
  </svg>`

  // The ruler on the left: ticks every division (or tier on a long climb), and "you are here".
  const pct = (y: number) => `${r1((y / H) * 100)}%`
  const ticks: NuzlolSceneTick[] = []
  if (lo != null && hi != null) {
    const step = hi - lo > 900 ? 400 : 100
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      const y = yOf(v, 0)
      if (y < 330 || y > H - 20 || Math.abs(y - last.y) < 34) continue
      ticks.push({ top: pct(y), label: nuzlolRankLabel(run.mode === 'normal' ? virtualRank(v) : fromAbs(v), { short: true }).toUpperCase(), altitude: `${fr(nuzlolAltitude(v))} m` })
    }
  }
  const unit = nuzlolLpUnit(run)
  const curAbs = nuzlolAbsLp(run.rank)
  const tier = nuzlolTier(run.rank?.tier)

  return {
    weather,
    weatherLabel: NUZLOL_WEATHER_FR[weather],
    biomeKey: curKey,
    biomeLabel: B.label,
    art: renderArt(),
    track,
    weatherHtml: weatherLayer(weather),
    artKey: B.art,
    artZones,
    width: W,
    focusX: Math.round(last.x),
    ticks,
    here: { top: pct(last.y), label: `${nuzlolRankLabel(run.rank, { unit }).toUpperCase()} · ${fr(nuzlolAltitude(curAbs))} m` },
    rankColor: tier ? NUZLOL_TIER_COLOR[tier] : null,
    rankLabel: nuzlolRankLabel(run.rank, { unit }).toUpperCase(),
    sub: `GAME #${run.games.length} · ALT. ${fr(nuzlolAltitude(curAbs))} m`,
    mmr: run.mode === 'normal' && run.rules.normalPoints !== 'flat' && run.mmr != null
      ? `MMR SIMULÉ ≈ ${nuzlolRankLabel(virtualRank(run.mmr), { short: true }).toUpperCase()}`
      : null,
  }
}

