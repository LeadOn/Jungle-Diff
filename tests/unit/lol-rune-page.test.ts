import { describe, expect, it } from 'vitest'
import type { DdragonLoadout } from '#shared/types/ddragon-loadout'
import type { LoLGameParticipantDto } from '~/lib/types/match'
import { participantRunePage } from '~/utils/lol-loadout'
import { SHARD_ROWS, runePageView, runeTreeTint, shardCell } from '~/utils/lol-rune-page'
import type { RuneTree } from '~/utils/lol-rune-page'

const cell = (id: number) => ({ id, name: `Rune ${id}`, icon: '' })
const tree = (id: number, rows: number[][]): RuneTree => ({ tree: cell(id), rows: rows.map(row => row.map(cell)) })
const TREES = new Map([
  [8000, tree(8000, [[8005, 8008], [9101, 9111], [9104, 9105], [8014, 8017]])],
  [8100, tree(8100, [[8112], [8126, 8139], [8136, 8120], [8135, 8105]])],
])

describe('runePageView', () => {
  it('lays the page out as the client: primary with its keystones, secondary without', () => {
    const view = runePageView(TREES, { primary: 8000, sub: 8100, runes: [8005, 9111, 9104, 8014, 8139, 8135], shards: [5008, 5010, 5011] })
    expect(view.primary?.rows).toHaveLength(4)
    expect(view.sub?.rows.map(row => row.map(r => r.id))).toEqual([[8126, 8139], [8136, 8120], [8135, 8105]])
    expect(view.primary?.tint).toBe(runeTreeTint(8000))
    expect(view.shards.map(row => row.map(s => s.id))).toEqual(SHARD_ROWS)
    expect(view.picked.has(8139)).toBe(true)
    expect(view.pickedShards).toEqual([5008, 5010, 5011])
  })

  it('leaves out a tree it does not know, and never draws the primary tree twice', () => {
    expect(runePageView(TREES, { primary: 9999, sub: 8000, runes: [], shards: [] }).primary).toBeNull()
    expect(runePageView(TREES, { primary: 8000, sub: 8000, runes: [], shards: [] }).sub).toBeNull()
  })

  it('draws every shard with its CommunityDragon icon', () => {
    expect(shardCell(5008)).toMatchObject({ name: 'Force adaptative', icon: expect.stringContaining('statmodsadaptiveforceicon.png') })
    expect(shardCell(1)).toMatchObject({ name: 'Fragment 1', icon: '' })
  })
})

describe('participantRunePage', () => {
  const table = {
    version: '15.1.1',
    runes: { 8000: { name: 'Précision', icon: 'p.png' }, 8005: { name: 'Attaque soutenue', icon: 'k.png' } },
    trees: { 8000: [[8005, 8008], [9101], [9104], [8014]], 8100: [[8112], [8126], [8136], [8135]] },
    spells: {},
  } as unknown as DdragonLoadout
  const player = { perkKeystone: 8005, perkPrimaryStyle: 8000, perkSubStyle: 8100, perkIds: '8005,9101,9104,8014,8126,8135', statPerkIds: '5008,5008,5011' } as LoLGameParticipantDto

  it('reads the participant page against Data Dragon’s table', () => {
    const view = participantRunePage(player, table)
    expect(view?.primary?.tree).toMatchObject({ name: 'Précision', icon: 'https://ddragon.leagueoflegends.com/cdn/img/p.png' })
    expect(view?.picked.has(8126)).toBe(true)
    expect(view?.pickedShards).toEqual([5008, 5008, 5011])
  })

  it('draws nothing without runes or without the trees’ rows', () => {
    expect(participantRunePage({ ...player, perkKeystone: null }, table)).toBeNull()
    expect(participantRunePage(player, { ...table, trees: undefined })).toBeNull()
  })
})
