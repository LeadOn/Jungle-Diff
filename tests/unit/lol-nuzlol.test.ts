import { describe, expect, it } from 'vitest'
import type { LoLNuzlolKit, LoLNuzlolMetaDto } from '~/lib/types'
import {
  NUZLOL_STATUS_LABELS,
  nuzlolAbsLp,
  nuzlolExtraSlots,
  nuzlolItemName,
  nuzlolKitSource,
  nuzlolLpUnit,
  nuzlolNextIsCapture,
  nuzlolOwnsInLeague,
  nuzlolPlainText,
  nuzlolRunInProgress,
  nuzlolSpellIcon,
  nuzlolSpellName,
  nuzlolSpellSlots,
  nuzlolWholeKit,
} from '~/utils/lol-nuzlol'
import { makeRun } from './fixtures'

describe('nuzlolPlainText', () => {
  it('keeps a text without markup as is', () => {
    expect(nuzlolPlainText('Lame d’infini')).toBe('Lame d’infini')
    expect(nuzlolPlainText(null)).toBeNull()
  })

  it('drops the client markup and joins the parts of a line break', () => {
    expect(nuzlolPlainText('<rarityLegendary>Fire at Will</rarityLegendary><br><subtitleLeft>500 serpents</subtitleLeft>'))
      .toBe('Fire at Will — 500 serpents')
  })
})

describe('nuzlolAbsLp', () => {
  it('counts 400 a tier and 100 a division from Iron IV', () => {
    expect(nuzlolAbsLp({ tier: 'IRON', division: 'IV', lp: 0 })).toBe(0)
    expect(nuzlolAbsLp({ tier: 'GOLD', division: 'II', lp: 40 })).toBe(1440)
    expect(nuzlolAbsLp({ tier: 'diamond', division: 'i', lp: 99 })).toBe(2799)
  })

  it('puts every tier from Master up on one scale from 2800', () => {
    expect(nuzlolAbsLp({ tier: 'MASTER', division: '', lp: 50 })).toBe(2850)
    expect(nuzlolAbsLp({ tier: 'CHALLENGER', division: 'I', lp: 900 })).toBe(3700)
  })

  it('answers null without a known tier', () => {
    expect(nuzlolAbsLp(null)).toBeNull()
    expect(nuzlolAbsLp({ tier: 'UNRANKED', division: '', lp: 0 })).toBeNull()
  })
})

describe('nuzlolItemName', () => {
  const meta = { items: [{ id: 3006, name: 'Jambières du <b>berserker</b>' }] } as unknown as LoLNuzlolMetaDto

  it('names an item from the patch data, without markup', () => {
    expect(nuzlolItemName(meta, 3006)).toBe('Jambières du berserker')
  })

  it('falls back on its id when the patch or the item is unknown', () => {
    expect(nuzlolItemName(meta, 1)).toBe('Objet 1')
    expect(nuzlolItemName(null, 5)).toBe('Objet 5')
  })
})

describe('nuzlolOwnsInLeague', () => {
  it('tells nothing from an API that does not know, and « inconnu » while the app has not said', () => {
    expect(nuzlolOwnsInLeague(undefined, 'Ahri')).toBeUndefined()
    expect(nuzlolOwnsInLeague(null, 'Ahri')).toBeNull()
  })

  it('reads the list the desktop app sent', () => {
    const owned = ['Ahri', 'Garen']
    expect(nuzlolOwnsInLeague(owned, 'Ahri')).toBe(true)
    expect(nuzlolOwnsInLeague(owned, 'Zed')).toBe(false)
  })
})

describe('kit and rules', () => {
  it('imposes the whole kit from rules version 2', () => {
    expect(nuzlolWholeKit({})).toBe(false)
    expect(nuzlolWholeKit({ version: 1 })).toBe(false)
    expect(nuzlolWholeKit({ version: 2 })).toBe(true)
    expect(nuzlolWholeKit({ version: 3 })).toBe(true)
  })

  it('opens an item slot a level from 2, nine at most', () => {
    expect([1, 2, 5, 10, 30].map(nuzlolExtraSlots)).toEqual([0, 1, 4, 9, 9])
  })

  it('opens a spell slot at levels 3, 5 and 8', () => {
    expect([2, 3, 4, 5, 7, 8, 20].map(nuzlolSpellSlots)).toEqual([0, 1, 1, 2, 2, 3, 3])
  })

  it('says where a kit comes from', () => {
    const kit = (over: Partial<LoLNuzlolKit>) => ({ from: 'snapshot', victim: null, game: null, ...over }) as LoLNuzlolKit
    expect(nuzlolKitSource(kit({ from: 'kill', victim: 'Zed' }))).toBe('Build exact du joueur tué (Zed)')
    expect(nuzlolKitSource(kit({ from: 'game', game: 4 }))).toBe('Fixé par une game (game 4)')
    expect(nuzlolKitSource(kit({ from: 'admin' }))).toBe('Fixé par un admin')
    expect(nuzlolKitSource(null)).toBe('')
  })

  it('names and draws the summoner spells', () => {
    expect(nuzlolSpellName(4)).toBe('Saut éclair')
    expect(nuzlolSpellName(99)).toBe('Sort 99')
    expect(nuzlolSpellIcon(4, '15.1.1')).toContain('SummonerFlash')
    expect(nuzlolSpellIcon(4, '')).toBe('')
    expect(nuzlolSpellIcon(99, '15.1.1')).toBe('')
  })
})

describe('runs', () => {
  it('counts points, not LP, on a Normale run', () => {
    expect(nuzlolLpUnit({ mode: 'normal' })).toBe('pts')
    expect(nuzlolLpUnit({ mode: 'flex' })).toBe('LP')
  })

  it('reads one label for an abandoned run', () => {
    expect(NUZLOL_STATUS_LABELS.abandoned).toBe('Abandonnée')
  })

  it('keeps a run set aside out of the runs in progress', () => {
    expect(nuzlolRunInProgress({ status: 'paused' })).toBe(true)
    expect(nuzlolRunInProgress({ status: 'parked' })).toBe(false)
  })

  it('makes every placement game and every open round a capture game', () => {
    expect(nuzlolNextIsCapture(makeRun({ validGames: 2 }))).toBe(true)
    expect(nuzlolNextIsCapture(makeRun({ validGames: 10 }))).toBe(false)
    expect(nuzlolNextIsCapture(makeRun({ validGames: 10, rounds: { pending: 1, progress: 0 } as never }))).toBe(true)
  })
})
