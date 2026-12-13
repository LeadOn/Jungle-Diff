import { describe, expect, it } from 'vitest'
import { formatMasteryPoints, masteryRows } from '~/utils/lol-mastery'
import { apexDistance, apexDistanceLabel } from '~/utils/lol-apex'
import { queueSeasonSummary, seasonRankLabel, seasonSourceLabel } from '~/utils/lol-seasons'
import { collectionSkinTiles, filterSkinTiles } from '~/utils/lol-collection'
import { buildDdragonChampions } from '../../server/utils/ddragon-champions'
import type { LoLApexDto, LoLRankedSeasonsDto } from '~/lib/types'

const table = buildDdragonChampions('16.24.1', {
  data: {
    Aatrox: { id: 'Aatrox', key: '266', name: 'Aatrox', skins: [{ num: 0, name: 'default' }, { num: 1, name: 'Aatrox justicier' }] },
    MonkeyKing: { id: 'MonkeyKing', key: '62', name: 'Wukong', skins: [{ num: 0, name: 'default' }, { num: 3, name: 'Wukong général' }] },
    Broken: { id: '', key: 'x', name: 'Rien' },
  },
})

describe('buildDdragonChampions', () => {
  it('keys champions by numeric key, without the base skin or a champion it cannot key', () => {
    expect(Object.keys(table.champions).sort()).toEqual(['266', '62'])
    expect(table.champions['62']).toEqual({ id: 'MonkeyKing', name: 'Wukong', skins: { 3: 'Wukong général' } })
  })
})

describe('formatMasteryPoints', () => {
  it('rounds like the client', () => {
    expect(formatMasteryPoints(812)).toBe('812')
    expect(formatMasteryPoints(354_912)).toBe('354 k')
    expect(formatMasteryPoints(1_234_567)).toBe('1,2 M')
    expect(formatMasteryPoints(-4)).toBe('0')
  })
})

describe('masteryRows', () => {
  it('names from Data Dragon and keeps a champion it lacks', () => {
    const rows = masteryRows([
      { championId: 62, level: 12, points: 140_000, lastPlayedOn: null, seasonMilestone: 0, marksRequired: 2, marksEarned: 1 },
      { championId: 999, level: 3, points: 9_000, lastPlayedOn: null, seasonMilestone: 0, marksRequired: 0, marksEarned: 0 },
    ], table)
    expect(rows[0]).toMatchObject({ ddragonId: 'MonkeyKing', name: 'Wukong', points: '140 k', marks: '1/2 marques' })
    expect(rows[1]).toMatchObject({ ddragonId: null, name: 'Champion 999', marks: null })
  })
})

describe('apexDistance', () => {
  const apex: LoLApexDto = {
    day: '2026-12-13T00:00:00Z',
    queueType: 'RANKED_SOLO_5x5',
    tiers: [{ tier: 'GRANDMASTER', places: 700, minLp: 230 }, { tier: 'CHALLENGER', places: 300, minLp: 812 }],
  }

  it('says what a Master lacks for Grandmaster', () => {
    const distance = apexDistance({ tier: 'MASTER', leaguePoints: 192 }, apex)
    expect(distance).toEqual({ kind: 'below', target: 'GRANDMASTER', missing: 38, places: 700 })
    expect(apexDistanceLabel(distance!)).toBe('38 LP de Grandmaster')
  })

  it('says a Challenger\'s margin, and nothing below Master or without a reading', () => {
    expect(apexDistanceLabel(apexDistance({ tier: 'CHALLENGER', leaguePoints: 932 }, apex)!)).toBe('120 LP au-dessus du seuil Challenger')
    expect(apexDistance({ tier: 'CHALLENGER', leaguePoints: 700 }, apex)).toBeNull()
    expect(apexDistance({ tier: 'DIAMOND', leaguePoints: 99 }, apex)).toBeNull()
    expect(apexDistance({ tier: 'MASTER', leaguePoints: 10 }, null)).toBeNull()
  })
})

describe('seasons', () => {
  const dto: LoLRankedSeasonsDto = {
    queues: [{
      queueType: 'RANKED_SOLO_5x5',
      seasons: [{
        name: 'S2026',
        current: true,
        startsOn: '2026-01-08T00:00:00Z',
        endsOn: '2027-01-06T23:59:00Z',
        end: null,
        peak: { tier: 'PLATINUM', division: 'I', lp: null, source: 'client' },
        lowest: { tier: 'SILVER', division: 'I', lp: 50, source: 'snapshots' },
        splits: [
          { seasonId: 23, name: '2026 · Split 3', startsOn: '2026-07-29T00:00:00Z', endsOn: '2027-01-06T23:59:00Z', current: true, peak: { tier: 'PLATINUM', division: 'I', lp: null, source: 'client' }, end: null },
          { seasonId: 22, name: '2026 · Split 2', startsOn: '2026-04-29T00:00:00Z', endsOn: '2026-07-28T22:59:59Z', current: false, peak: { tier: 'GOLD', division: 'II', lp: null, source: 'client' }, end: { tier: 'GOLD', division: 'III', lp: null, source: 'client' } },
        ],
      }],
    }],
  }

  it('sums up the running split, the season\'s lowest and the split before', () => {
    const summary = queueSeasonSummary(dto, 'RANKED_SOLO_5x5')!
    expect(seasonRankLabel(summary.peak!)).toBe('Platinum I')
    expect(seasonRankLabel(summary.lowest!)).toBe('Silver I · 50 LP')
    expect(summary.previous?.seasonId).toBe(22)
    expect(queueSeasonSummary(dto, 'RANKED_FLEX_SR')).toBeNull()
    expect(seasonRankLabel({ tier: 'MASTER', division: null, lp: 120, source: 'snapshots' })).toBe('Master · 120 LP')
    expect(seasonSourceLabel('admin')).toBe('Corrigé par un admin')
  })
})

describe('collectionSkinTiles', () => {
  const tiles = collectionSkinTiles({
    readOn: null,
    ownedChampionIds: [62, 266],
    skinCount: 3,
    skins: [{ championId: 266, skinIds: [266001] }, { championId: 62, skinIds: [62003, 62009] }],
  }, table)

  it('names each skin, by champion then number, and keeps one Data Dragon lacks', () => {
    expect(tiles.map(tile => tile.name)).toEqual(['Aatrox justicier', 'Wukong général', 'Wukong · skin 9'])
    expect(tiles[1]).toMatchObject({ ddragonId: 'MonkeyKing', num: 3 })
  })

  it('searches every word, accents ignored', () => {
    expect(filterSkinTiles(tiles, 'wukong GENERAL').map(tile => tile.id)).toEqual([62003])
    expect(filterSkinTiles(tiles, '  ')).toHaveLength(3)
  })
})

describe('challengesLabel', () => {
  it('says the level, the points and the rank among players', async () => {
    const { challengesLabel, formatTopPercent } = await import('~/utils/lol-challenges')
    expect(challengesLabel({ lolChallengeLevel: 'DIAMOND', lolChallengePoints: 12340, lolChallengePercentile: 0.02 }))
      .toBe('Défis Diamond · 12 340 pts · top 2 %')
    expect(challengesLabel({ lolChallengeLevel: null, lolChallengePoints: null, lolChallengePercentile: null })).toBeNull()
    expect(formatTopPercent(0.004)).toBe('top 0,4 %')
    expect(formatTopPercent(0)).toBe('top 0,1 %')
  })
})
