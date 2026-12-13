/**
 * Every champion by Riot's numeric key (`"266"`), with its Data Dragon id (`Aatrox`, for the art), its
 * French name and its skins' French names by skin number. Served by `GET /api/ddragon/champions`, built
 * from the latest patch: what the API sends by id (mastery, collection) is named and drawn from it.
 */
export interface DdragonChampions {
  version: string
  champions: Record<string, DdragonChampionEntry>
}

export interface DdragonChampionEntry {
  /** Data Dragon id (`MonkeyKing`), for the icon and the loading art. */
  id: string
  name: string
  /** Skin names by skin number, the base skin (0) left out. */
  skins: Record<string, string>
}
