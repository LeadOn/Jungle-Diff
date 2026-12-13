import { computed, ref } from 'vue'
import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { runePageView } from '~/utils/lol-rune-page'
import {
  nuzlolRuneTrees,
  nuzlolTreeCells,
  runeDraftMissing,
  runeDraftOf,
  runeDraftPage,
  runeDraftPicks,
  setDraftPrimary,
  setDraftPrimaryRune,
  setDraftShard,
  setDraftSub,
  toggleDraftSubRune,
} from '~/utils/lol-nuzlol-runes'
import type { NuzlolRuneDraft } from '~/utils/lol-nuzlol-runes'

/**
 * A rune page being built row by row, as the League client builds one, on `LolRunePage`: shared by the player's
 * picker (`NuzlolRunePagePicker`) and the admin editor (`AdminRunePageField`). The draft starts from `initial`; `page`
 * is the whole page once nothing is missing, `null` until then. `commit` takes every new draft (by default it simply
 * replaces it); the `on*` handlers answer the component's events.
 */
export function useNuzlolRuneDraft(
  trees: () => LoLNuzlolMetaRuneTreeDto[],
  shardRows: () => number[][],
  initial: LoLNuzlolRunePage | null,
  commit?: (next: NuzlolRuneDraft) => void,
) {
  const draft = ref<NuzlolRuneDraft>(runeDraftOf(initial, trees()))

  /** The meta carries every tree's rows (API 8.7.0): without them no page can be built here. */
  const known = computed(() => trees().length > 0 && trees().every(t => (t.rows?.length ?? 0) >= 3))
  /** What the page still lacks, in French; `null` once whole. */
  const missing = computed(() => runeDraftMissing(draft.value))
  const page = computed(() => (missing.value ? null : runeDraftPage(draft.value, trees())))
  const view = computed(() => runePageView(nuzlolRuneTrees(trees()), runeDraftPicks(draft.value), shardRows()))
  const treeCells = computed(() => nuzlolTreeCells(trees()))

  const reset = (from: LoLNuzlolRunePage | null) => {
    draft.value = runeDraftOf(from, trees())
  }

  const set = commit ?? ((next: NuzlolRuneDraft) => { draft.value = next })
  const onPrimary = (id: number) => set(setDraftPrimary(draft.value, id))
  const onSub = (id: number) => set(setDraftSub(draft.value, id))
  // Row 0 of the primary tree holds the keystones; the secondary tree's rows are matched by the draft itself.
  const onRune = (column: 'primary' | 'sub', row: number, id: number) => set(column === 'sub'
    ? toggleDraftSubRune(draft.value, trees(), id)
    : row === 0 ? { ...draft.value, keystone: id } : setDraftPrimaryRune(draft.value, row - 1, id))
  const onShard = (row: number, id: number) => set(setDraftShard(draft.value, row, id))

  return { draft, known, missing, page, view, treeCells, reset, onPrimary, onSub, onRune, onShard }
}
