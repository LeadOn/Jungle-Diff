import { describe, expect, it } from 'vitest'
import type { LoLNuzlolChampion, LoLNuzlolKit, LoLNuzlolMetaDto, LoLNuzlolRunDto } from '~/lib/types'
import {
  NUZLOL_STATUS_LABELS,
  nuzlolAbsLp,
  nuzlolExtraSlots,
  nuzlolFallen,
  nuzlolHasFallen,
  nuzlolItemName,
  nuzlolKitSource,
  nuzlolLpUnit,
  nuzlolNextIsCapture,
  nuzlolOwnsInLeague,
  nuzlolPlainText,
  nuzlolReorder,
  nuzlolRestBlocking,
  nuzlolRestWaived,
  nuzlolRunInProgress,
  nuzlolShift,
  nuzlolTraded,
  nuzlolTradedLine,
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

  it('says where a kit comes from', () => {
    const kit = (over: Partial<LoLNuzlolKit>) => ({ from: 'snapshot', victim: null, game: null, ...over }) as LoLNuzlolKit
    expect(nuzlolKitSource(kit({ from: 'kill', victim: 'Zed' }))).toBe('Build exact du joueur tué (Zed)')
    expect(nuzlolKitSource(kit({ from: 'game', game: 4 }))).toBe('Fixé par une game (game 4)')
    expect(nuzlolKitSource(kit({ from: 'admin' }))).toBe('Fixé par un admin')
    expect(nuzlolKitSource(null)).toBe('')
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

describe('team order', () => {
  const list = ['a', 'b', 'c', 'd']

  it('puts a dragged champion in the place of the one it lands on', () => {
    expect(nuzlolReorder(list, 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(nuzlolReorder(list, 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
    expect(nuzlolReorder(list, 'b', null)).toEqual(['a', 'c', 'd', 'b'])
  })

  it('sends nothing when nothing moves or a champion is not in the list', () => {
    expect(nuzlolReorder(list, 'a', 'a')).toBeNull()
    expect(nuzlolReorder(list, 'd', null)).toBeNull()
    expect(nuzlolReorder(list, 'x', 'a')).toBeNull()
    expect(nuzlolReorder(list, 'a', 'x')).toBeNull()
  })

  it('shifts by one place with the keyboard, not past either end', () => {
    expect(nuzlolShift(list, 'b', -1)).toEqual(['b', 'a', 'c', 'd'])
    expect(nuzlolShift(list, 'b', 1)).toEqual(['a', 'c', 'b', 'd'])
    expect(nuzlolShift(list, 'a', -1)).toBeNull()
    expect(nuzlolShift(list, 'd', 1)).toBeNull()
  })
})

describe('rest', () => {
  const champion = { uid: 'a', status: 'alive', restLeft: 2 } as LoLNuzlolChampion
  const dto = (restWaived?: boolean) => ({ championStatus: { a: { resting: true, restWaived, risks: [] } } }) as unknown as LoLNuzlolRunDto

  it('blocks a resting champion until the API waives its rest', () => {
    expect(nuzlolRestBlocking(dto(), champion)).toBe(2)
    expect(nuzlolRestWaived(dto(), champion)).toBe(false)
    expect(nuzlolRestBlocking(dto(true), champion)).toBe(0)
    expect(nuzlolRestWaived(dto(true), champion)).toBe(true)
  })
})

describe('traded champions', () => {
  const champion = (uid: string, status: LoLNuzlolChampion['status'], tradedOn: string | null = null) =>
    ({ uid, status, tradedOn, tradedWith: tradedOn ? 'Pseudo' : null }) as LoLNuzlolChampion
  const run = makeRun({
    champions: [
      champion('a', 'alive'),
      champion('b', 'dead'),
      champion('c', 'traded', '2026-12-01T10:00:00Z'),
      champion('d', 'gone'),
      champion('e', 'traded', '2026-12-12T23:30:00Z'),
    ],
  })

  it('never counts a champion given in a trade among the fallen', () => {
    expect(nuzlolFallen(run).map(c => c.uid)).toEqual(['b', 'd'])
    expect(nuzlolHasFallen({ status: 'traded' })).toBe(false)
    expect(nuzlolHasFallen({ status: 'gone' })).toBe(true)
  })

  it('lists the champions given away, the latest trade first', () => {
    expect(nuzlolTraded(run).map(c => c.uid)).toEqual(['e', 'c'])
  })

  it('says who received it and when, in Paris time, each part only when known', () => {
    // 23:30 UTC on the 12th is already the 13th in Paris.
    expect(nuzlolTradedLine({ tradedWith: 'Pseudo', tradedOn: '2026-12-12T23:30:00Z' })).toBe('Échangé avec Pseudo le 13 déc.')
    expect(nuzlolTradedLine({ tradedWith: 'Pseudo', tradedOn: null })).toBe('Échangé avec Pseudo')
    expect(nuzlolTradedLine({ tradedWith: null, tradedOn: null })).toBe('Échangé')
    expect(nuzlolTradedLine({})).toBe('Échangé')
  })
})
