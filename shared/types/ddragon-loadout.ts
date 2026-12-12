/**
 * What a match needs to draw a participant's summoner spells and runes: their French name and icon, keyed
 * by Riot id (the match payload's `summoner1Id`, `perkKeystone`, `perkIds`…). Served by
 * `GET /api/ddragon/loadout`, built from the latest patch: ids are stable across patches.
 */
export interface DdragonLoadout {
  version: string
  /** Rune trees and runes, by perk id. */
  runes: Record<string, DdragonLoadoutRune>
  /** Every summoner spell, ARAM's included, by numeric id. */
  spells: Record<string, DdragonLoadoutSpell>
}

export interface DdragonLoadoutRune {
  name: string
  /** Data Dragon's version-less path, under `cdn/img/`. */
  icon: string
}

export interface DdragonLoadoutSpell {
  name: string
  /** Data Dragon id, for the icon (`SummonerFlash`). */
  key: string
}
