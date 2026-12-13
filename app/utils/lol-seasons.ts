import type { LoLRankedSeasonDto, LoLRankedSeasonsDto, LoLSeasonRankDto, LoLSeasonSplitDto } from '~/lib/types'
import { tierLabel } from '~/utils/lol-tier'

/** « Emerald II · 45 LP », « Master », the LP only when the source gave them. */
export function seasonRankLabel(rank: LoLSeasonRankDto): string {
  const label = tierLabel({ tier: rank.tier, rank: rank.division ?? '' })
  return rank.lp != null ? `${label} · ${rank.lp} LP` : label
}

const SOURCES: Record<string, string> = {
  client: 'Lu dans le client LoL',
  snapshots: 'Relevés de JungleDiff',
  admin: 'Corrigé par un admin',
  opgg: 'Importé d\'OP.GG',
}

/** Where a value comes from, said in a tooltip. */
export function seasonSourceLabel(source: string): string {
  return SOURCES[source] ?? source
}

/** The ranked seasons of one queue, the latest first; empty when nothing is known. */
export function queueSeasons(dto: LoLRankedSeasonsDto | null, queueType: string): LoLRankedSeasonDto[] {
  return dto?.queues.find(queue => queue.queueType === queueType)?.seasons ?? []
}

/** What a rank card says beyond the current rank: the running split's peak, the season's lowest, the split before. */
export interface QueueSeasonSummary {
  peak: LoLSeasonRankDto | null
  lowest: LoLSeasonRankDto | null
  /** The split that ended last, with something known. */
  previous: LoLSeasonSplitDto | null
}

export function queueSeasonSummary(dto: LoLRankedSeasonsDto | null, queueType: string): QueueSeasonSummary | null {
  const seasons = queueSeasons(dto, queueType)
  if (seasons.length === 0) return null
  const splits = seasons.flatMap(season => season.splits)
  const current = splits.find(split => split.current) ?? null
  const currentSeason = seasons.find(season => season.current) ?? null
  const previous = splits.find(split => !split.current && (split.end ?? split.peak)) ?? null
  const summary = { peak: current?.peak ?? null, lowest: currentSeason?.lowest ?? null, previous }
  return summary.peak || summary.lowest || summary.previous ? summary : null
}
