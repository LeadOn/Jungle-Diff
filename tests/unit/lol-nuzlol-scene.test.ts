import { describe, expect, it } from 'vitest'
import type { LoLNuzlolGameRecord } from '~/lib/types'
import { nuzlolRankLabel, nuzlolTier, nuzlolWinGain, nuzlolWinsToRound } from '~/utils/lol-nuzlol-scene'
import { makeRun } from './fixtures'

const game = (over: Partial<LoLNuzlolGameRecord>) => ({ valid: true, win: true, lpDelta: 20, ...over }) as LoLNuzlolGameRecord

describe('ranks', () => {
  it('reads a tier whatever its case', () => {
    expect(nuzlolTier('emerald')).toBe('EMERALD')
    expect(nuzlolTier('')).toBeNull()
  })

  it('writes a rank in French, without a division from Master up', () => {
    expect(nuzlolRankLabel({ tier: 'PLATINUM', division: 'II', lp: 45 })).toBe('Platine II · 45 LP')
    expect(nuzlolRankLabel({ tier: 'PLATINUM', division: 'II', lp: 45 }, { short: true })).toBe('Platine II')
    expect(nuzlolRankLabel({ tier: 'MASTER', division: 'I', lp: 120 }, { unit: 'pts' })).toBe('Master · 120 pts')
    expect(nuzlolRankLabel(null)).toBe('Non classé')
  })
})

describe('the next round', () => {
  it('averages the last ten winning gains', () => {
    const games = [game({ lpDelta: 10 }), game({ win: false, lpDelta: -20 }), game({ valid: false, lpDelta: 90 }), game({ lpDelta: 30 })]
    expect(nuzlolWinGain(makeRun({ games }))).toBe(20)
    expect(nuzlolWinGain(makeRun())).toBeNull()
  })

  it('counts the wins left at that pace, the next game when one is a capture already', () => {
    const games = [game({ lpDelta: 20 })]
    expect(nuzlolWinsToRound(makeRun({ games, rounds: { pending: 0, progress: 50 } as never }))).toBe(3)
    expect(nuzlolWinsToRound(makeRun({ games, rounds: { pending: 0, progress: 99 } as never }))).toBe(1)
    expect(nuzlolWinsToRound(makeRun({ games, validGames: 1 }))).toBe(0)
    expect(nuzlolWinsToRound(makeRun())).toBeNull()
  })
})
