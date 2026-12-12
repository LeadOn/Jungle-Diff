import { getItemIconUrl, getSummonerSpellIconUrl } from '~/utils/ddragon'
import { NUZLOL_SPELLS, nuzlolPlainText, nuzlolRuneIcon } from '~/utils/lol-nuzlol'
import { normalizeSearchText } from '~/utils/player-search'
import type { LoLNuzlolMetaDto } from '~/lib/types'
import type { DdragonCatalog } from '#shared/types/ddragon-catalog'

/**
 * The NuzLoL pickers (extra items, keystones, extra summoner spells): one option per choice, built from
 * the API's meta (French names, the finished items, the keystones) and, once loaded, Data Dragon's
 * catalog (English names, stats, descriptions). Without the catalog an option still has its French
 * name and its icon.
 */
export interface NuzlolPickerOption {
  id: number
  name: string
  nameEn: string | null
  icon: string
  /** Section it is listed under (a rune's tree). */
  group: string | null
  groupIcon: string | null
  /** Filter keys (`NUZLOL_ITEM_FILTERS`). */
  tags: string[]
  cost: number | null
  /** Detail lines: an item's stats. */
  lines: string[]
  /** Its passives and actives, by name. */
  passives: string[]
  description: string
  /** Why it cannot be picked, `null` when it can. */
  disabled: string | null
}

export interface NuzlolPickerFilter {
  key: string
  label: string
}

/** The item categories, on Data Dragon's tags. */
export const NUZLOL_ITEM_FILTERS: NuzlolPickerFilter[] = [
  { key: 'Damage', label: 'Dégâts' },
  { key: 'CriticalStrike', label: 'Critique' },
  { key: 'AttackSpeed', label: 'Vitesse d’attaque' },
  { key: 'SpellDamage', label: 'Puissance' },
  { key: 'AbilityHaste', label: 'Accélération' },
  { key: 'Mana', label: 'Mana' },
  { key: 'Health', label: 'PV' },
  { key: 'Armor', label: 'Armure' },
  { key: 'SpellBlock', label: 'Résistance magique' },
  { key: 'Boots', label: 'Bottes' },
]

// Data Dragon spells some categories two ways.
const TAG_ALIASES: Record<string, string> = {
  CooldownReduction: 'AbilityHaste',
  ManaRegen: 'Mana',
  MagicResist: 'SpellBlock',
}

const option = (o: Partial<NuzlolPickerOption> & Pick<NuzlolPickerOption, 'id' | 'name' | 'icon'>): NuzlolPickerOption => ({
  nameEn: null,
  group: null,
  groupIcon: null,
  tags: [],
  cost: null,
  lines: [],
  passives: [],
  description: '',
  disabled: null,
  ...o,
})

/** The finished items, by French name; `taken` ones (already in the build) are shown but not pickable. */
export function nuzlolItemOptions(meta: LoLNuzlolMetaDto | null, catalog: DdragonCatalog | null, taken: ReadonlySet<number>): NuzlolPickerOption[] {
  if (!meta) return []
  return meta.items
    // An API from before 2026-12-10 still lists other modes' copies (six-digit ids) as Rift items.
    .filter(item => item.finished && item.id < 10000)
    .map((item) => {
      const extra = catalog?.items[item.id]
      return option({
        id: item.id,
        name: nuzlolPlainText(item.name),
        nameEn: extra?.en ?? null,
        icon: getItemIconUrl(item.id, meta.version),
        tags: [...new Set((extra?.tags ?? []).map(tag => TAG_ALIASES[tag] ?? tag))],
        cost: item.gold || null,
        lines: extra?.stats ?? [],
        passives: extra?.passives ?? [],
        description: extra?.plain ?? '',
        disabled: taken.has(item.id) ? 'Déjà dans son build' : null,
      })
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Every keystone, under its tree; `taken` ones are shown but not pickable, with the reason given. */
export function nuzlolKeystoneOptions(meta: LoLNuzlolMetaDto | null, catalog: DdragonCatalog | null, taken: ReadonlyMap<number, string>): NuzlolPickerOption[] {
  if (!meta) return []
  return meta.runes.flatMap(tree => tree.keystones.map((rune) => {
    const extra = catalog?.runes[rune.id]
    return option({
      id: rune.id,
      name: rune.name,
      nameEn: extra?.en ?? null,
      icon: nuzlolRuneIcon(rune.icon),
      group: tree.name,
      groupIcon: nuzlolRuneIcon(tree.icon),
      description: extra?.desc ?? '',
      disabled: taken.get(rune.id) ?? null,
    })
  }))
}

/** The Rift's summoner spells; `taken` ones (imposed or already allowed) are shown but not pickable. */
export function nuzlolSpellOptions(version: string, catalog: DdragonCatalog | null, taken: ReadonlySet<number>): NuzlolPickerOption[] {
  return Object.entries(NUZLOL_SPELLS).map(([key, spell]) => {
    const id = Number(key)
    const extra = catalog?.spells[key]
    return option({
      id,
      name: spell.name,
      nameEn: extra?.en ?? null,
      icon: version ? getSummonerSpellIconUrl(spell.key, version) : '',
      description: extra?.desc ?? '',
      disabled: taken.has(id) ? 'Déjà autorisé' : null,
    })
  })
}

/** Lowercase, accent-free, without apostrophes: "Rabadon's" and "Rabadons", "d’infini" and "d'infini" agree. */
const norm = (value: string): string => normalizeSearchText(value).replace(/['’]/g, '')

/** "Blade of the Ruined King" → "botrk", "Infinity Edge" → "ie": what players type. */
function initials(name: string): string {
  return norm(name).split(/[^a-z0-9]+/).filter(Boolean).map(word => word[0]).join('')
}

/**
 * How well an option answers a query, lower is better, `null` when it does not: a name (French or English)
 * starting with it, its initials, a name containing it, then its stats, passives or description. Every
 * word of the query must be found somewhere. Under three letters only names count, from a word's start:
 * « ie » finds Infinity Edge, not every name with "ie" inside.
 */
export function nuzlolPickerScore(o: NuzlolPickerOption, query: string): number | null {
  return scoreNeedle(searchIndex(o), norm(query))
}

/** What a search reads of an option, normalised once: the pickers search on every keystroke. */
interface SearchIndex {
  names: string[]
  nameWords: string[][]
  initials: string[]
  all: string
}

const indexes = new WeakMap<NuzlolPickerOption, SearchIndex>()

function searchIndex(o: NuzlolPickerOption): SearchIndex {
  let index = indexes.get(o)
  if (!index) {
    const names = [o.name, o.nameEn ?? ''].map(norm)
    index = {
      names,
      nameWords: names.map(name => name.split(/[^a-z0-9]+/)),
      initials: [o.name, o.nameEn ?? ''].filter(Boolean).map(initials),
      all: norm([...names, ...o.lines, ...o.passives, o.description, o.group ?? ''].join(' ')),
    }
    indexes.set(o, index)
  }
  return index
}

function scoreNeedle(index: SearchIndex, needle: string): number | null {
  if (!needle) return 0
  if (index.names.some(name => name.startsWith(needle))) return 0
  const compact = needle.replace(/\s+/g, '')
  if (index.initials.includes(compact)) return 1
  const short = needle.length < 3
  if (short ? index.nameWords.some(words => words.some(word => word.startsWith(needle))) : index.names.some(name => name.includes(needle))) return 2
  if (short) return null
  const words = needle.split(/\s+/).filter(Boolean)
  return words.every(word => index.all.includes(word)) ? 3 : null
}

/** The options a query and a category keep, best first, the list's own order kept within a score. */
export function nuzlolPickerFilter(options: readonly NuzlolPickerOption[], query: string, tag: string): NuzlolPickerOption[] {
  const needle = norm(query)
  return options
    .filter(o => !tag || o.tags.includes(tag))
    .map((o, index) => ({ o, index, score: scoreNeedle(searchIndex(o), needle) }))
    .filter((x): x is { o: NuzlolPickerOption, index: number, score: number } => x.score != null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(x => x.o)
}
