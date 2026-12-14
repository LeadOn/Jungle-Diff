import type { LoLNuzlolKit, LoLNuzlolMetaDto, LoLNuzlolMetaRuneDto, LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { SHARD_ROWS, runeIconUrl, runePageView } from '~/utils/lol-rune-page'
import type { RuneCell, RunePageView, RunePicks, RuneTree } from '~/utils/lol-rune-page'

/**
 * A rune page built the way the League client builds it: a primary tree, its keystone and one rune per row, a
 * secondary tree (another one) and two runes from two of its rows, one stat shard per row. The pickers (the
 * level 2 change, the admin editor) only offer what fits; the API checks the page again and has the last word. Drawn by
 * `LolRunePage`, like the match page's.
 */

export interface NuzlolRuneDraft {
  primary: number | null
  keystone: number | null
  /** The primary tree's rune in each of its three rows. */
  primaryRunes: (number | null)[]
  sub: number | null
  /** The two secondary runes, oldest first: a third pick drops the oldest, as in the client. */
  subRunes: number[]
  shards: (number | null)[]
}

const emptyRuneDraft = (): NuzlolRuneDraft => ({ primary: null, keystone: null, primaryRunes: [null, null, null], sub: null, subRunes: [], shards: [null, null, null] })

/** A tree's rows as runes; `null` when the meta does not give its rows (an API before 8.7.0). */
export function nuzlolTreeRows(tree: LoLNuzlolMetaRuneTreeDto | null | undefined): LoLNuzlolMetaRuneDto[][] | null {
  if (!tree?.rows?.length) return null
  const byId = new Map((tree.runes ?? []).map(r => [r.id, r]))
  return tree.rows.map(row => row.map(id => byId.get(id)).filter((r): r is LoLNuzlolMetaRuneDto => !!r))
}

/** The shard rows by id, the client's when the meta does not list them (an API before 8.7.0). */
export function nuzlolShardRows(meta: LoLNuzlolMetaDto | null): number[][] {
  return meta?.shardRows?.length ? meta.shardRows : SHARD_ROWS
}

const cellOf = (rune: LoLNuzlolMetaRuneDto): RuneCell => ({ id: rune.id, name: rune.name, icon: runeIconUrl(rune.icon) })

/** The meta's trees as `LolRunePage` draws them: the keystones, then the rows (none before API 8.7.0). */
export function nuzlolRuneTrees(trees: LoLNuzlolMetaRuneTreeDto[]): Map<number, RuneTree> {
  return new Map(trees.map(t => [t.id, { tree: cellOf(t), rows: [t.keystones, ...(nuzlolTreeRows(t) ?? [])].map(row => row.map(cellOf)) }]))
}

export const nuzlolTreeCells = (trees: LoLNuzlolMetaRuneTreeDto[]): RuneCell[] => trees.map(cellOf)

/** What a draft has chosen so far, for `runePageView`. */
export function runeDraftPicks(draft: NuzlolRuneDraft): RunePicks {
  const runes = [draft.keystone, ...draft.primaryRunes, ...draft.subRunes].filter((id): id is number => id != null)
  return { primary: draft.primary, sub: draft.sub, runes, shards: draft.shards }
}

const rowOf = (tree: LoLNuzlolMetaRuneTreeDto | undefined, id: number) => (tree?.rows ?? []).findIndex(row => row.includes(id))

/** A stored page as a draft; what does not fit its trees is left empty. */
export function runeDraftOf(page: LoLNuzlolRunePage | null | undefined, trees: LoLNuzlolMetaRuneTreeDto[]): NuzlolRuneDraft {
  const draft = emptyRuneDraft()
  if (!page) return draft
  const main = trees.find(t => t.id === page.primary)
  const sub = trees.find(t => t.id === page.sub)
  draft.primary = main?.id ?? null
  draft.keystone = main?.keystones.some(k => k.id === page.keystone) ? page.keystone : null
  for (const id of page.perks.slice(1, 4)) {
    const row = rowOf(main, id)
    if (row >= 0) draft.primaryRunes[row] = id
  }
  if (sub && sub.id !== main?.id) {
    draft.sub = sub.id
    draft.subRunes = page.perks.slice(4, 6).filter(id => rowOf(sub, id) >= 0)
  }
  page.shards.slice(0, 3).forEach((id, i) => { draft.shards[i] = id })
  return draft
}

export function setDraftPrimary(draft: NuzlolRuneDraft, treeId: number): NuzlolRuneDraft {
  if (draft.primary === treeId) return draft
  const next = { ...draft, primary: treeId, keystone: null, primaryRunes: [null, null, null] }
  // The secondary tree cannot be the primary one.
  if (draft.sub === treeId) return { ...next, sub: null, subRunes: [] }
  return next
}

export function setDraftSub(draft: NuzlolRuneDraft, treeId: number): NuzlolRuneDraft {
  if (draft.sub === treeId || draft.primary === treeId) return draft
  return { ...draft, sub: treeId, subRunes: [] }
}

export function setDraftPrimaryRune(draft: NuzlolRuneDraft, row: number, id: number): NuzlolRuneDraft {
  const primaryRunes = [...draft.primaryRunes]
  primaryRunes[row] = id
  return { ...draft, primaryRunes }
}

/** A secondary rune: replaces the one of its row, else joins and drops the oldest past two. */
export function toggleDraftSubRune(draft: NuzlolRuneDraft, trees: LoLNuzlolMetaRuneTreeDto[], id: number): NuzlolRuneDraft {
  if (draft.subRunes.includes(id)) return { ...draft, subRunes: draft.subRunes.filter(x => x !== id) }
  const tree = trees.find(t => t.id === draft.sub)
  const row = rowOf(tree, id)
  const others = draft.subRunes.filter(x => rowOf(tree, x) !== row)
  return { ...draft, subRunes: [...others, id].slice(-2) }
}

export function setDraftShard(draft: NuzlolRuneDraft, row: number, id: number): NuzlolRuneDraft {
  const shards = [...draft.shards]
  shards[row] = id
  return { ...draft, shards }
}

/** What the draft still misses, in French; `null` once it is a whole page. */
export function runeDraftMissing(draft: NuzlolRuneDraft): string | null {
  if (!draft.primary) return 'Choisis l’arbre principal.'
  if (!draft.keystone) return 'Choisis la rune majeure.'
  if (draft.primaryRunes.some(x => x == null)) return 'Choisis une rune dans chaque rangée de l’arbre principal.'
  if (!draft.sub) return 'Choisis l’arbre secondaire.'
  if (draft.subRunes.length < 2) return 'Choisis deux runes secondaires, dans deux rangées différentes.'
  if (draft.shards.some(x => x == null)) return 'Choisis un fragment par rangée.'
  return null
}

/** The page in the client's order: keystone, primary rows, secondary runes by row. Only for a whole draft. */
export function runeDraftPage(draft: NuzlolRuneDraft, trees: LoLNuzlolMetaRuneTreeDto[]): LoLNuzlolRunePage {
  const sub = trees.find(t => t.id === draft.sub)
  const subRunes = [...draft.subRunes].sort((a, b) => rowOf(sub, a) - rowOf(sub, b))
  return {
    keystone: draft.keystone,
    primary: draft.primary,
    sub: draft.sub,
    perks: [draft.keystone ?? 0, ...draft.primaryRunes.map(x => x ?? 0), ...subRunes],
    shards: draft.shards.map(x => x ?? 0),
  }
}

export function sameRunePage(a: LoLNuzlolRunePage | null | undefined, b: LoLNuzlolRunePage | null | undefined): boolean {
  if (!a || !b) return a === b
  return a.keystone === b.keystone && a.primary === b.primary && a.sub === b.sub
    && a.perks.join() === b.perks.join() && a.shards.join() === b.shards.join()
}

/** A kit's runes for display: its keystone, and its whole page when the run imposes one and it is known. */
export interface NuzlolKitRunes {
  keystone: RuneCell | null
  /** `null` without a page, when the meta lacks its trees, or when `stale`. */
  page: RunePageView | null
  /**
   * The page no longer goes with the kit's keystone (a keystone changed alone, before API 8.7.0): only the keystone
   * is shown, never runes from another tree under it.
   */
  stale: boolean
}

export function nuzlolKitRunes(meta: LoLNuzlolMetaDto | null, kit: Pick<LoLNuzlolKit, 'keystone' | 'page'> | null): NuzlolKitRunes {
  const trees = meta?.runes ?? []
  const keystone = kit?.keystone ? trees.flatMap(t => t.keystones).find(k => k.id === kit.keystone) ?? null : null
  const stale = !!(kit?.keystone && kit.page?.keystone && kit.page.keystone !== kit.keystone)
  const stored = stale ? null : kit?.page
  const view = stored && stored.perks.length >= 6
    ? runePageView(nuzlolRuneTrees(trees), { primary: stored.primary, sub: stored.sub, runes: stored.perks, shards: stored.shards }, nuzlolShardRows(meta))
    : null
  return { keystone: keystone ? cellOf(keystone) : null, page: view?.primary ? view : null, stale }
}
