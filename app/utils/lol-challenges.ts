import type { LeaguePlayer } from '~/lib/types'

/** « top 0,4 % », « top 12 % »: Riot's percentile (the share of players above, 0 to 1). */
export function formatTopPercent(percentile: number): string {
  const percent = percentile * 100
  const digits = percent < 1 ? 1 : 0
  return `top ${Math.max(percent, 0.1).toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })} %`
}

/** The challenges chip of a profile: « Défis Diamond · 12 340 pts · top 2 % », `null` before the first reading. */
export function challengesLabel(player: Pick<LeaguePlayer, 'lolChallengeLevel' | 'lolChallengePoints' | 'lolChallengePercentile'>): string | null {
  if (player.lolChallengePoints == null) return null
  const level = player.lolChallengeLevel ? ` ${player.lolChallengeLevel.charAt(0)}${player.lolChallengeLevel.slice(1).toLowerCase()}` : ''
  const parts = [`Défis${level}`, `${player.lolChallengePoints.toLocaleString('fr-FR')} pts`]
  if (player.lolChallengePercentile != null && player.lolChallengePercentile > 0) parts.push(formatTopPercent(player.lolChallengePercentile))
  return parts.join(' · ')
}
