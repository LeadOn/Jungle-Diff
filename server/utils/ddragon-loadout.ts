import type { DdragonLoadout } from '#shared/types/ddragon-loadout'
import type { DdragonRuneTree, DdragonSpellFile } from './ddragon-catalog'

/**
 * Builds the match pages' loadout table from the French rune and summoner spell files: every tree and
 * rune with its icon, each tree's rows (to draw the whole page as the client does), every spell (ARAM's Mark
 * included).
 */
export function buildDdragonLoadout(version: string, runes: DdragonRuneTree[], spells: DdragonSpellFile): DdragonLoadout {
  const trees: Record<string, number[][]> = {}
  const loadout: DdragonLoadout = { version, runes: {}, trees, spells: {} }

  for (const tree of runes) {
    loadout.runes[tree.id] = { name: tree.name, icon: tree.icon ?? '' }
    trees[tree.id] = tree.slots.map(slot => slot.runes.map(rune => rune.id))
    for (const slot of tree.slots) {
      for (const rune of slot.runes) {
        loadout.runes[rune.id] = { name: rune.name, icon: rune.icon ?? '' }
      }
    }
  }

  for (const spell of Object.values(spells.data)) {
    loadout.spells[spell.key] = { name: spell.name, key: spell.id }
  }

  return loadout
}
