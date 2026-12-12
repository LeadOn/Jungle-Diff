import type { DdragonLoadout } from '#shared/types/ddragon-loadout'
import type { LoLGameParticipantDto } from '~/lib/types/match'
import { getSummonerSpellIconUrl } from '~/utils/ddragon'

/** The rune page's stat shards, by perk id: Data Dragon's rune file does not list them. */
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

export interface LoadoutIcon {
  id: number
  name: string
  url: string
}

export interface LoadoutTree {
  tree: LoadoutIcon | null
  runes: LoadoutIcon[]
}

/** What a participant took into the game, resolved against the Data Dragon table. */
export interface ParticipantLoadout {
  /** The two summoner spells in their slot order; `null` for an unknown or unrecorded one. */
  spells: (LoadoutIcon | null)[]
  keystone: LoadoutIcon | null
  /** The secondary tree, drawn beside the keystone. */
  secondary: LoadoutIcon | null
  /** The whole page, for the detailed view; `null` when the API kept no rune for this game. */
  page: { primary: LoadoutTree, sub: LoadoutTree, shards: string[] } | null
}

/** A rune or tree icon: Data Dragon serves them outside any patch folder. */
export function runeIconUrl(icon: string): string {
  return icon ? `https://ddragon.leagueoflegends.com/cdn/img/${icon}` : ''
}

const parseIds = (value: string | null | undefined): number[] =>
  (value ?? '').split(',').map(Number).filter(id => Number.isInteger(id) && id > 0)

function runeOf(id: number | null | undefined, table: DdragonLoadout): LoadoutIcon | null {
  if (!id) return null
  const rune = table.runes[id]
  return rune ? { id, name: rune.name, url: runeIconUrl(rune.icon) } : null
}

function spellOf(id: number | undefined, table: DdragonLoadout): LoadoutIcon | null {
  if (!id) return null
  const spell = table.spells[id]
  return spell ? { id, name: spell.name, url: getSummonerSpellIconUrl(spell.key, table.version) } : null
}

/**
 * A participant's summoner spells and runes, or `null` when there is nothing to draw: the table is not
 * loaded yet, or the game predates the API keeping them (spells read 0, runes null). A custom game from
 * the client carries spells and no rune. Riot lists the four primary runes first, then the two secondary.
 */
export function participantLoadout(participant: LoLGameParticipantDto, table: DdragonLoadout | null | undefined): ParticipantLoadout | null {
  if (!table) return null
  const spells = [spellOf(participant.summoner1Id, table), spellOf(participant.summoner2Id, table)]
  const keystone = runeOf(participant.perkKeystone, table)
  if (!keystone && spells.every(spell => spell === null)) return null

  const runes = parseIds(participant.perkIds).map(id => runeOf(id, table)).filter(rune => rune !== null)
  const page = keystone
    ? {
        primary: { tree: runeOf(participant.perkPrimaryStyle, table), runes: runes.slice(0, 4) },
        sub: { tree: runeOf(participant.perkSubStyle, table), runes: runes.slice(4) },
        shards: parseIds(participant.statPerkIds).map(id => STAT_SHARDS[id] ?? `Fragment ${id}`),
      }
    : null

  return { spells, keystone, secondary: runeOf(participant.perkSubStyle, table), page }
}
