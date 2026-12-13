import type { DdragonChampions, DdragonChampionEntry } from '#shared/types/ddragon-champions'

/** The part of Data Dragon's `championFull.json` read here. */
export interface DdragonChampionFullFile {
  data: Record<string, {
    id: string
    key: string
    name: string
    skins?: { num: number, name: string }[]
  }>
}

/**
 * Keeps of `championFull.json` (several megabytes) what the pages draw: id, name and skin names by key.
 * A champion without a numeric key or an id is left out; so is the base skin, which every champion has.
 */
export function buildDdragonChampions(version: string, file: DdragonChampionFullFile): DdragonChampions {
  const champions: Record<string, DdragonChampionEntry> = {}
  for (const champion of Object.values(file.data ?? {})) {
    if (!champion?.id || !/^\d+$/.test(champion.key ?? '')) continue
    const skins: Record<string, string> = {}
    for (const skin of champion.skins ?? []) {
      if (Number.isInteger(skin.num) && skin.num > 0 && skin.name) skins[String(skin.num)] = skin.name
    }
    champions[champion.key] = { id: champion.id, name: champion.name || champion.id, skins }
  }
  return { version, champions }
}
