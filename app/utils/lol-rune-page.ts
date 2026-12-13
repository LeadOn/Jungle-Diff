/**
 * A rune page drawn as the League client draws it (`LolRunePage`): the primary tree's column (its keystones, then
 * one rune per row), the secondary tree's column (its rows without the keystones) and the three stat shard rows,
 * every option shown and the chosen ones lit. The match page reads it from Data Dragon's table, NuzLoL from its
 * meta; both hand the same view to the component.
 */

/** A rune, tree or shard as the page draws it. */
export interface RuneCell {
  id: number
  name: string
  /** Full icon URL, `''` when unknown. */
  icon: string
}

/** A tree and its runes, row by row, the keystones first. */
export interface RuneTree {
  tree: RuneCell
  rows: RuneCell[][]
}

/** What a page chose: its trees, its runes (keystone included, any order) and a shard per row. */
export interface RunePicks {
  primary: number | null
  sub: number | null
  runes: readonly number[]
  shards: readonly (number | null)[]
}

export interface RunePageColumn {
  tree: RuneCell
  /** The tree's colour, OKLCH data handed to CSS as `--tree` (like the tier tints). */
  tint: string | null
  rows: RuneCell[][]
}

export interface RunePageView {
  /** `null` until a primary tree is chosen. */
  primary: RunePageColumn | null
  /** The secondary tree's rows, its keystones left out; `null` until chosen. */
  sub: RunePageColumn | null
  shards: RuneCell[][]
  picked: ReadonlySet<number>
  /** The shard chosen in each row: the same shard may sit in two rows. */
  pickedShards: readonly (number | null)[]
}

/** The stat shards, by perk id: Data Dragon's rune file does not list them. */
export const STAT_SHARDS: Record<number, string> = {
  5008: 'Force adaptative',
  5005: 'Vitesse d’attaque',
  5007: 'Accélération de compétence',
  5010: 'Vitesse de déplacement',
  5001: 'PV croissants',
  5011: 'PV',
  5013: 'Ténacité',
  5002: 'Armure',
  5003: 'Résistance magique',
}

/** The client's shard rows, for a source that does not list them (Data Dragon, a NuzLoL API before 8.7.0). */
export const SHARD_ROWS: number[][] = [
  [5008, 5005, 5007],
  [5008, 5010, 5001],
  [5011, 5013, 5001],
]

export const SHARD_ROW_LABELS = ['Offensif', 'Flexible', 'Défensif']

// CommunityDragon's file names, lowercased as it serves them.
const SHARD_ICONS: Record<number, string> = {
  5001: 'statmodshealthplusicon',
  5002: 'statmodsarmoricon',
  5003: 'statmodsmagicresicon',
  5005: 'statmodsattackspeedicon',
  5007: 'statmodscdrscalingicon',
  5008: 'statmodsadaptiveforceicon',
  5010: 'statmodsmovementspeedicon',
  5011: 'statmodshealthscalingicon',
  5013: 'statmodstenacityicon',
}

// Each tree's colour in the client: Precision gold, Domination red, Sorcery violet, Inspiration teal, Resolve green.
const TREE_TINTS: Record<number, string> = {
  8000: 'oklch(0.8 0.12 85)',
  8100: 'oklch(0.64 0.2 25)',
  8200: 'oklch(0.7 0.14 285)',
  8300: 'oklch(0.8 0.1 200)',
  8400: 'oklch(0.74 0.15 145)',
}

/** A rune or tree icon: Data Dragon serves them outside any patch folder. */
export function runeIconUrl(icon: string | null | undefined): string {
  return icon ? `https://ddragon.leagueoflegends.com/cdn/img/${icon}` : ''
}

export function shardCell(id: number): RuneCell {
  const file = SHARD_ICONS[id]
  return {
    id,
    name: STAT_SHARDS[id] ?? `Fragment ${id}`,
    icon: file ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/perk-images/statmods/${file}.png` : '',
  }
}

export function runeTreeTint(id: number | null | undefined): string | null {
  return id ? TREE_TINTS[id] ?? null : null
}

/**
 * The page to draw from its trees and picks; a tree the source does not know leaves its column out. A secondary
 * tree equal to the primary one is never drawn twice.
 */
export function runePageView(trees: ReadonlyMap<number, RuneTree>, picks: RunePicks, shardRows: readonly (readonly number[])[] = SHARD_ROWS): RunePageView {
  const column = (id: number | null, keystones: boolean): RunePageColumn | null => {
    const tree = id ? trees.get(id) : undefined
    return tree ? { tree: tree.tree, tint: runeTreeTint(id), rows: keystones ? tree.rows : tree.rows.slice(1) } : null
  }
  return {
    primary: column(picks.primary, true),
    sub: picks.sub !== picks.primary ? column(picks.sub, false) : null,
    shards: shardRows.map(row => row.map(shardCell)),
    picked: new Set(picks.runes),
    pickedShards: picks.shards,
  }
}
