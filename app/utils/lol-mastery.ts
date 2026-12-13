import type { DdragonChampions } from '#shared/types/ddragon-champions'
import type { LoLChampionMasteryDto } from '~/lib/types'

/** « 1,2 M », « 354 k », « 812 »: mastery points as the League client rounds them. */
export function formatMasteryPoints(points: number): string {
  if (!Number.isFinite(points) || points < 0) return '0'
  if (points >= 1_000_000) {
    return `${(points / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: points >= 10_000_000 ? 0 : 1 })} M`
  }
  if (points >= 1_000) return `${Math.floor(points / 1_000).toLocaleString('fr-FR')} k`
  return String(Math.round(points))
}

/** A champion's mastery as the profile and the desktop page draw it, named from Data Dragon. */
export interface MasteryRow {
  championId: number
  /** Data Dragon id (`MonkeyKing`), `null` while the table loads or for a champion it lacks. */
  ddragonId: string | null
  name: string
  level: number
  points: string
  /** « 12/12 marques » toward the next level, `null` when none are needed. */
  marks: string | null
}

/**
 * Names each champion from the Data Dragon table. A champion the table lacks (released since its patch)
 * keeps its row, named by its key, rather than vanishing from the ranking.
 */
export function masteryRows(champions: LoLChampionMasteryDto[], table: DdragonChampions | null): MasteryRow[] {
  return champions.map((mastery) => {
    const entry = table?.champions[String(mastery.championId)] ?? null
    return {
      championId: mastery.championId,
      ddragonId: entry?.id ?? null,
      name: entry?.name ?? `Champion ${mastery.championId}`,
      level: mastery.level,
      points: formatMasteryPoints(mastery.points),
      marks: mastery.marksRequired > 0 ? `${Math.min(mastery.marksEarned, mastery.marksRequired)}/${mastery.marksRequired} marques` : null,
    }
  })
}
