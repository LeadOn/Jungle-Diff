import { computed, ref } from 'vue'
import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { nuzlolTreeRows, runeDraftMissing, runeDraftOf, runeDraftPage } from '~/utils/lol-nuzlol-runes'
import type { NuzlolRuneDraft } from '~/utils/lol-nuzlol-runes'

/**
 * A rune page being built row by row, as the League client builds one: shared by the player's picker
 * (`NuzlolRunePagePicker`) and the admin editor (`AdminRunePageField`). The draft starts from `initial`; `page` is
 * the whole page once nothing is missing, `null` until then.
 */
export function useNuzlolRuneDraft(trees: () => LoLNuzlolMetaRuneTreeDto[], initial: LoLNuzlolRunePage | null) {
  const draft = ref<NuzlolRuneDraft>(runeDraftOf(initial, trees()))

  /** The meta carries every tree's rows (API 8.7.0): without them no page can be built here. */
  const known = computed(() => trees().length > 0 && trees().every(t => (t.rows?.length ?? 0) >= 3))
  const primary = computed(() => trees().find(t => t.id === draft.value.primary) ?? null)
  const sub = computed(() => trees().find(t => t.id === draft.value.sub) ?? null)
  const primaryRows = computed(() => nuzlolTreeRows(primary.value) ?? [])
  const subRows = computed(() => nuzlolTreeRows(sub.value) ?? [])
  /** What the page still lacks, in French; `null` once whole. */
  const missing = computed(() => runeDraftMissing(draft.value))
  const page = computed(() => (missing.value ? null : runeDraftPage(draft.value, trees())))

  const reset = (from: LoLNuzlolRunePage | null) => {
    draft.value = runeDraftOf(from, trees())
  }

  /** A rune's name in a tree (keystones included), `''` when unknown. */
  const nameOf = (tree: LoLNuzlolMetaRuneTreeDto | null, id: number | null | undefined) =>
    (tree && id != null ? [...tree.keystones, ...(tree.runes ?? [])].find(r => r.id === id)?.name ?? '' : '')

  return { draft, known, primary, sub, primaryRows, subRows, missing, page, reset, nameOf }
}
