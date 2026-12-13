import { describe, expect, it } from 'vitest'
import { NUZLOL_CHAMPION_STATUS_LABELS, cloneRunState, nuzlolPlaceForStatus, nuzlolPlaceOf, nuzlolRunChanges, setNuzlolPlace } from '~/utils/lol-nuzlol-admin'
import { makeRun } from './fixtures'

describe('nuzlolRunChanges', () => {
  const before = {
    gold: 100,
    team: ['c1', 'c2'],
    champions: [{ uid: 'c1', level: 3, kit: { items: [1, 2] } }, { uid: 'c2', level: 1, kit: { items: [] } }],
  }

  it('finds nothing between equal documents', () => {
    expect(nuzlolRunChanges(before, structuredClone(before))).toEqual([])
  })

  it('names each changed path, champions by uid', () => {
    const after = structuredClone(before)
    after.gold = 150
    after.champions[0]!.kit.items = [1, 3]
    after.champions.push({ uid: 'c3', level: 1, kit: { items: [] } })
    expect(nuzlolRunChanges(before, after)).toEqual(['gold', 'champions › c1 › kit › items', 'champions › c3 (ajouté)'])
  })

  it('does not mark the others when one champion moves', () => {
    const after = structuredClone(before)
    after.champions.reverse()
    expect(nuzlolRunChanges(before, after)).toEqual([])
  })

  it('stops at the limit', () => {
    const many = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`k${i}`, i]))
    expect(nuzlolRunChanges({}, many, 3)).toHaveLength(3)
  })
})

describe('places', () => {
  it('moves a champion between team, PC and neither, at the end of its new list', () => {
    const run = makeRun({ team: ['a', 'b'], pc: ['c'] })
    setNuzlolPlace(run, 'a', 'pc')
    expect(run.team).toEqual(['b'])
    expect(run.pc).toEqual(['c', 'a'])
    expect(nuzlolPlaceOf(run, 'a')).toBe('pc')
    setNuzlolPlace(run, 'c', 'none')
    expect(nuzlolPlaceOf(run, 'c')).toBe('none')
  })

  it('edits a copy, never the run as read', () => {
    const run = makeRun({ team: ['a'] })
    const copy = cloneRunState(run)
    setNuzlolPlace(copy, 'a', 'pc')
    expect(run.team).toEqual(['a'])
  })
})

describe('statuses', () => {
  it('offers the traded status', () => {
    expect(NUZLOL_CHAMPION_STATUS_LABELS.traded).toBe('Échangé')
  })

  it('takes a champion given in a trade out of the team and the PC, and leaves any other place alone', () => {
    expect(nuzlolPlaceForStatus('traded', 'team')).toBe('none')
    expect(nuzlolPlaceForStatus('traded', 'pc')).toBe('none')
    expect(nuzlolPlaceForStatus('dead', 'team')).toBe('team')
    expect(nuzlolPlaceForStatus('alive', 'pc')).toBe('pc')
  })
})
