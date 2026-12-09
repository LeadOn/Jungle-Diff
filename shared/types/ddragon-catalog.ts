/**
 * What the NuzLoL pickers need from Data Dragon on top of the API's meta: the English names (a search
 * works in French or English), the stats of an item and the description of a rune or a spell. Served by
 * `GET /api/ddragon/catalog?version=`, one patch per answer, keyed by Riot id.
 */
export interface DdragonCatalog {
  version: string
  items: Record<string, DdragonCatalogItem>
  runes: Record<string, DdragonCatalogRune>
  spells: Record<string, DdragonCatalogSpell>
}

export interface DdragonCatalogItem {
  fr: string
  en: string
  /** One line per stat, as the shop shows them ("+75 dégâts d'attaque"). */
  stats: string[]
  /** The names of its passives and actives. */
  passives: string[]
  /** The shop's one-line summary. */
  plain: string
  /** Data Dragon's tags (`Damage`, `SpellDamage`, `Boots`…), for the category chips. */
  tags: string[]
}

export interface DdragonCatalogRune {
  fr: string
  en: string
  /** Its short description, markup removed. */
  desc: string
}

export interface DdragonCatalogSpell {
  fr: string
  en: string
  /** Data Dragon id, for the icon (`SummonerFlash`). */
  key: string
  desc: string
}
