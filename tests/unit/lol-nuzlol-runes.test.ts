import { describe, expect, it } from 'vitest'
import type { LoLNuzlolKit, LoLNuzlolMetaDto, LoLNuzlolRunePage } from '~/lib/types'
import {
  nuzlolKitRunes,
  nuzlolShardRows,
  nuzlolTreeRows,
  runeDraftMissing,
  runeDraftOf,
  runeDraftPage,
  sameRunePage,
  setDraftPrimary,
  setDraftPrimaryRune,
  setDraftShard,
  setDraftSub,
  toggleDraftSubRune,
} from '~/utils/lol-nuzlol-runes'
import { SHARD_ROWS } from '~/utils/lol-rune-page'
import { TREES } from './fixtures'

const PAGE: LoLNuzlolRunePage = {
  keystone: 8005,
  primary: 8000,
  sub: 8100,
  perks: [8005, 9111, 9104, 8014, 8139, 8135],
  shards: [5008, 5010, 5011],
}

/** The whole page, built click by click as a player would. */
function build() {
  let draft = runeDraftOf(null, TREES)
  draft = setDraftPrimary(draft, 8000)
  draft = { ...draft, keystone: 8005 }
  draft = setDraftPrimaryRune(draft, 0, 9111)
  draft = setDraftPrimaryRune(draft, 1, 9104)
  draft = setDraftPrimaryRune(draft, 2, 8014)
  draft = setDraftSub(draft, 8100)
  draft = toggleDraftSubRune(draft, TREES, 8135)
  draft = toggleDraftSubRune(draft, TREES, 8139)
  draft = setDraftShard(draft, 0, 5008)
  draft = setDraftShard(draft, 1, 5010)
  return setDraftShard(draft, 2, 5011)
}

describe('rune page drafts', () => {
  it('says what is missing, in order, until the page is whole', () => {
    let draft = runeDraftOf(null, TREES)
    expect(runeDraftMissing(draft)).toBe('Choisis l’arbre principal.')
    draft = setDraftPrimary(draft, 8000)
    expect(runeDraftMissing(draft)).toBe('Choisis la rune majeure.')
    expect(runeDraftMissing(build())).toBeNull()
  })

  it('writes the page in the client order: secondary runes sorted by row', () => {
    expect(runeDraftPage(build(), TREES)).toEqual(PAGE)
  })

  it('reads a stored page back into a draft that writes the same page', () => {
    const draft = runeDraftOf(PAGE, TREES)
    expect(runeDraftMissing(draft)).toBeNull()
    expect(runeDraftPage(draft, TREES)).toEqual(PAGE)
  })

  it('leaves out what does not fit the trees', () => {
    const draft = runeDraftOf({ ...PAGE, keystone: 8112, perks: [8112, 9111, 1, 8014, 8139, 8135] }, TREES)
    expect(draft.keystone).toBeNull()
    expect(draft.primaryRunes).toEqual([9111, null, 8014])
  })

  it('keeps two secondary runes from two rows, dropping the oldest', () => {
    let draft = setDraftSub(setDraftPrimary(runeDraftOf(null, TREES), 8000), 8100)
    draft = toggleDraftSubRune(draft, TREES, 8126)
    draft = toggleDraftSubRune(draft, TREES, 8139)
    // 8139 shares 8126's row: it takes its place.
    expect(draft.subRunes).toEqual([8139])
    draft = toggleDraftSubRune(draft, TREES, 8136)
    draft = toggleDraftSubRune(draft, TREES, 8135)
    // A third row: the oldest (8139) goes.
    expect(draft.subRunes).toEqual([8136, 8135])
    // A second click takes it back.
    expect(toggleDraftSubRune(draft, TREES, 8136).subRunes).toEqual([8135])
  })

  it('never takes the primary tree as the secondary one', () => {
    const draft = setDraftSub(setDraftPrimary(runeDraftOf(null, TREES), 8000), 8100)
    expect(setDraftSub(draft, 8000)).toBe(draft)
    const swapped = setDraftPrimary(draft, 8100)
    expect(swapped.sub).toBeNull()
    expect(swapped.subRunes).toEqual([])
  })

  it('compares pages field by field', () => {
    expect(sameRunePage(PAGE, { ...PAGE, perks: [...PAGE.perks] })).toBe(true)
    expect(sameRunePage(PAGE, { ...PAGE, shards: [5008, 5010, 5001] })).toBe(false)
    expect(sameRunePage(null, null)).toBe(true)
    expect(sameRunePage(PAGE, null)).toBe(false)
  })
})

describe('rows and shards', () => {
  it('reads a tree by rows, none before API 8.7.0', () => {
    expect(nuzlolTreeRows(TREES[0])?.map(row => row.map(r => r.id))).toEqual([[9101, 9111], [9104, 9105], [8014, 8017]])
    expect(nuzlolTreeRows({ ...TREES[0]!, rows: undefined })).toBeNull()
  })

  it('offers the client shard rows when the meta gives none', () => {
    expect(nuzlolShardRows(null)).toEqual(SHARD_ROWS)
    expect(nuzlolShardRows({ shardRows: [[5008]] } as unknown as LoLNuzlolMetaDto)).toEqual([[5008]])
  })
})

describe('nuzlolKitRunes', () => {
  const meta = { runes: TREES } as unknown as LoLNuzlolMetaDto
  const kit = (over: Partial<LoLNuzlolKit>) => ({ keystone: 8005, page: PAGE, ...over }) as LoLNuzlolKit

  it('draws the kit page as the client does: every option, the chosen ones picked', () => {
    const { keystone, page, stale } = nuzlolKitRunes(meta, kit({}))
    expect(stale).toBe(false)
    expect(keystone?.name).toBe('Attaque soutenue')
    expect(page?.primary?.tree.name).toBe('Précision')
    // Keystones first, then the three rows; the secondary tree without its keystones.
    expect(page?.primary?.rows.map(row => row.length)).toEqual([2, 2, 2, 2])
    expect(page?.sub?.rows).toHaveLength(3)
    expect([...page!.picked]).toEqual(PAGE.perks)
    expect(page?.pickedShards).toEqual(PAGE.shards)
    expect(page?.shards.flat().every(s => s.icon.startsWith('https://raw.communitydragon.org/'))).toBe(true)
  })

  it('shows the keystone alone under a page left by a keystone changed alone', () => {
    const { keystone, page, stale } = nuzlolKitRunes(meta, kit({ keystone: 8008 }))
    expect(stale).toBe(true)
    expect(keystone?.name).toBe('Tempo mortel')
    expect(page).toBeNull()
  })
})
