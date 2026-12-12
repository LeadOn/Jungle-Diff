import type { DdragonLoadout } from '#shared/types/ddragon-loadout'
import type { DdragonRuneTree, DdragonSpellFile } from './ddragon-catalog'

/**
 * Builds the match pages' loadout table from the French rune and summoner spell files: every tree and
 * rune with its icon, every spell (ARAM's Mark included, unlike the NuzLoL pickers' Rift-only list).
 */
export function buildDdragonLoadout(version: string, runes: DdragonRuneTree[], spells: DdragonSpellFile): DdragonLoadout {
  const loadout: DdragonLoadout = { version, runes: {}, spells: {} }

  for (const tree of runes) {
    loadout.runes[tree.id] = { name: tree.name, icon: tree.icon ?? '' }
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
