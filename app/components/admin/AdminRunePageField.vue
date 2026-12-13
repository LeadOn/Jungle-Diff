<script setup lang="ts">
import { computed, watch } from 'vue'
import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { useNuzlolRuneDraft } from '~/composables/useNuzlolRuneDraft'
import { sameRunePage } from '~/utils/lol-nuzlol-runes'
import type { NuzlolRuneDraft } from '~/utils/lol-nuzlol-runes'
import LolRunePage from '~/components/lol/LolRunePage.vue'

/**
 * A champion's rune page in the admin editor, built on the client's own page (`LolRunePage`): the primary tree, its
 * keystone and one rune per row, another tree for two runes from two of its rows, one shard per row. Only a whole page
 * is written into the run (the kit's keystone with it); until then the page stays as it was and the field says what is
 * missing. A stored page that does not fit its trees (a keystone changed alone, before API 8.7.0) is flagged.
 */
const page = defineModel<LoLNuzlolRunePage | null>({ required: true })

const props = defineProps<{
  trees: LoLNuzlolMetaRuneTreeDto[]
  shardRows: number[][]
  /** The kit's keystone, to tell a page left behind by a keystone changed alone. */
  keystone: number | null
}>()

const emit = defineEmits<{ keystone: [id: number | null] }>()

const update = (next: NuzlolRuneDraft) => {
  draft.value = next
  const built = draftPage.value
  if (built && !sameRunePage(built, page.value)) {
    page.value = built
    if (built.keystone !== props.keystone) emit('keystone', built.keystone)
  }
}

const { draft, known, missing, page: draftPage, view, treeCells, reset, onPrimary, onSub, onRune, onShard } = useNuzlolRuneDraft(() => props.trees, () => props.shardRows, page.value, update)
// A page changed from outside (the JSON tab, « Annuler ») resets the draft.
watch(page, (next) => {
  if (!sameRunePage(next, draftPage.value)) reset(next)
})
watch(() => props.trees.length, () => reset(page.value))
const stale = computed(() => !!(page.value?.keystone && props.keystone && page.value.keystone !== props.keystone))

const clear = () => {
  reset(null)
  page.value = null
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="!known" class="m-0 text-[13px] text-ink-2">Les rangées de runes ne sont pas connues (il faut l’API 8.7.0) : modifiez la page dans l’onglet JSON.</p>

    <template v-else>
      <p v-if="stale" class="m-0 rounded-3 border border-loss bg-loss-soft px-3 py-2 text-[13px] text-loss-ink">
        Cette page ne va pas avec la rune majeure du kit (une rune changée seule avant l’API 8.7.0) : refaites-la.
      </p>

      <LolRunePage :view="view" :trees="treeCells" interactive label="Page de runes" @primary="onPrimary" @sub="onSub" @rune="onRune" @shard="onShard" />

      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[12px]" :class="missing ? 'font-semibold text-loss-ink' : 'text-ink-2'" aria-live="polite">
          {{ missing ? `Page incomplète, pas encore reportée : ${missing.charAt(0).toLowerCase()}${missing.slice(1)}` : 'Page complète, telle que League l’accepte.' }}
        </span>
        <button
          v-if="page"
          type="button"
          class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-2 border border-line-strong bg-surface px-2.5 text-xs font-semibold text-ink-2 hover:text-ink"
          @click="clear"
        >Vider la page</button>
      </div>
    </template>
  </div>
</template>
