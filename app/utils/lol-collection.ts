import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { LoLCollectionDto } from '~/lib/types'

/** One skin tile of a collection grid. */
export interface SkinTile {
  id: number
  name: string
  champion: string
  /** Data Dragon id of the champion, `null` when the table lacks it (no art then). */
  ddragonId: string | null
  num: number
  /** Lower-case, accent-free name and champion, for the search. */
  haystack: string
}

export const normaliseSearch = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * The skins of a collection, named from Data Dragon, by champion name then skin number. A skin Data Dragon
 * does not know yet (released after its patch) keeps its tile under a plain name.
 */
export function collectionSkinTiles(collection: LoLCollectionDto | null, table: DdragonChampions | null): SkinTile[] {
  if (!collection) return []
  const tiles = collection.skins.flatMap((owned) => {
    const entry = table?.champions[String(owned.championId)] ?? null
    const champion = entry?.name ?? `Champion ${owned.championId}`
    return owned.skinIds.map((id) => {
      const num = id - owned.championId * 1000
      const name = entry?.skins[String(num)] ?? `${champion} · skin ${num}`
      return { id, name, champion, ddragonId: entry?.id ?? null, num, haystack: normaliseSearch(`${name} ${champion}`) }
    })
  })
  return tiles.sort((a, b) => a.champion.localeCompare(b.champion, 'fr') || a.num - b.num)
}

/** The tiles a search keeps: every word of it in the skin's name or champion. */
export function filterSkinTiles(tiles: SkinTile[], query: string): SkinTile[] {
  const words = normaliseSearch(query).split(/\s+/).filter(Boolean)
  return words.length ? tiles.filter(tile => words.every(word => tile.haystack.includes(word))) : tiles
}
