import type { LoLApexDto } from '~/lib/types'

/** Where an apex player stands against the tier above, or how far they are above their own tier's floor. */
export type ApexDistance =
  | { kind: 'below', target: 'GRANDMASTER' | 'CHALLENGER', missing: number, places: number }
  | { kind: 'holding', tier: 'GRANDMASTER' | 'CHALLENGER', margin: number, places: number }

/**
 * How many LP a Master or Grandmaster player lacks to reach the fewest LP the tier above held at the last
 * reading, or, for a Challenger, how far above the last Challenger they stand (a Grandmaster or Challenger
 * under their tier's floor gets nothing: the cutoff is a day old and the ladder moves in between). `null`
 * below Master, without a reading, or for a tier the reading lacks.
 */
export function apexDistance(rank: { tier: string, leaguePoints: number } | null, apex: LoLApexDto | null): ApexDistance | null {
  if (!rank || !apex) return null
  const tier = rank.tier.toUpperCase()
  const floor = (name: 'GRANDMASTER' | 'CHALLENGER') => apex.tiers.find(entry => entry.tier === name) ?? null

  if (tier === 'MASTER' || tier === 'GRANDMASTER') {
    const target = tier === 'MASTER' ? 'GRANDMASTER' : 'CHALLENGER'
    const cutoff = floor(target)
    if (!cutoff) return null
    const missing = cutoff.minLp - rank.leaguePoints
    return missing > 0
      ? { kind: 'below', target, missing, places: cutoff.places }
      : { kind: 'holding', tier: target, margin: -missing, places: cutoff.places }
  }

  if (tier === 'CHALLENGER') {
    const cutoff = floor('CHALLENGER')
    if (!cutoff) return null
    const margin = rank.leaguePoints - cutoff.minLp
    return margin >= 0 ? { kind: 'holding', tier: 'CHALLENGER', margin, places: cutoff.places } : null
  }

  return null
}

const APEX_NAMES = { GRANDMASTER: 'Grandmaster', CHALLENGER: 'Challenger' } as const

/** « 38 LP de Grandmaster », « 120 LP au-dessus du seuil Challenger ». */
export function apexDistanceLabel(distance: ApexDistance): string {
  return distance.kind === 'below'
    ? `${distance.missing} LP de ${APEX_NAMES[distance.target]}`
    : distance.margin === 0
      ? `Au seuil ${APEX_NAMES[distance.tier]}`
      : `${distance.margin} LP au-dessus du seuil ${APEX_NAMES[distance.tier]}`
}
