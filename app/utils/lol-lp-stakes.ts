import type { LoLRankChangeEntryDto } from '~/lib/types'

/** What the next ranked game is worth at the recent pace: the average LP of the last wins and losses. */
export interface LpStakes {
  /** Average LP won, rounded; null without a measured win. */
  gain: number | null
  /** Average LP lost, as a positive figure; null without a measured loss. */
  loss: number | null
  /** How many games the averages read. */
  games: number
}

/** How many of each the averages read. */
export const LP_STAKES_SAMPLE = 10

const average = (values: number[]): number | null =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null

/**
 * The stakes of the next game from a queue's latest rank changes (newest first, as the API lists them). A game
 * without a measured change (`null`) is left out, never counted as 0, and so is a change of 0 (a shield, a remake).
 */
export function lpStakes(changes: readonly LoLRankChangeEntryDto[]): LpStakes | null {
  const wins: number[] = []
  const losses: number[] = []
  for (const entry of changes) {
    const change = entry.rankChange?.leaguePointsChange
    if (change == null || change === 0) continue
    if (entry.win && change > 0 && wins.length < LP_STAKES_SAMPLE) wins.push(change)
    else if (!entry.win && change < 0 && losses.length < LP_STAKES_SAMPLE) losses.push(-change)
  }
  if (!wins.length && !losses.length) return null
  return { gain: average(wins), loss: average(losses), games: wins.length + losses.length }
}
