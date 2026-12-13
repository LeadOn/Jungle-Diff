import type { DdragonLoadout } from '#shared/types/ddragon-loadout'
import type { LoLGameParticipantDto } from '~/lib/types/match'
import { getSummonerSpellIconUrl } from '~/utils/ddragon'
import { runeIconUrl, runePageView } from '~/utils/lol-rune-page'
import type { RuneCell, RunePageView, RuneTree } from '~/utils/lol-rune-page'

export interface LoadoutIcon {
  id: number
  name: string
  url: string
}

/** What a participant took into the game, resolved against the Data Dragon table. */
export interface ParticipantLoadout {
  /** The two summoner spells in their slot order; `null` for an unknown or unrecorded one. */
  spells: (LoadoutIcon | null)[]
  keystone: LoadoutIcon | null
  /** The secondary tree, drawn beside the keystone. */
  secondary: LoadoutIcon | null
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
 * the client carries spells and no rune.
 */
export function participantLoadout(participant: LoLGameParticipantDto, table: DdragonLoadout | null | undefined): ParticipantLoadout | null {
  if (!table) return null
  const spells = [spellOf(participant.summoner1Id, table), spellOf(participant.summoner2Id, table)]
  const keystone = runeOf(participant.perkKeystone, table)
  if (!keystone && spells.every(spell => spell === null)) return null

  return { spells, keystone, secondary: runeOf(participant.perkSubStyle, table) }
}

/** The table's trees for `runePageView`; empty for a table cached before it listed their rows. */
function ddragonRuneTrees(table: DdragonLoadout): Map<number, RuneTree> {
  const cell = (id: number): RuneCell => ({ id, name: table.runes[id]?.name ?? `Rune ${id}`, icon: runeIconUrl(table.runes[id]?.icon) })
  return new Map(Object.entries(table.trees ?? {}).map(([id, rows]) => [Number(id), { tree: cell(Number(id)), rows: rows.map(row => row.map(cell)) }]))
}

/**
 * A participant's whole rune page as the client draws it, for the unfolded scoreboard row; `null` when the game kept
 * no rune (before 2026-12-07, a custom game) or the table does not know the trees.
 */
export function participantRunePage(participant: LoLGameParticipantDto, table: DdragonLoadout | null | undefined): RunePageView | null {
  if (!table || !participant.perkKeystone) return null
  const view = runePageView(ddragonRuneTrees(table), {
    primary: participant.perkPrimaryStyle ?? null,
    sub: participant.perkSubStyle ?? null,
    runes: parseIds(participant.perkIds),
    shards: parseIds(participant.statPerkIds),
  })
  return view.primary ? view : null
}
