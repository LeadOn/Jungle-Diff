<script setup lang="ts">
import { computed, useId } from 'vue'
import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { useNuzlolRuneDraft } from '~/composables/useNuzlolRuneDraft'
import { sameRunePage } from '~/utils/lol-nuzlol-runes'
import LolRunePage from '~/components/lol/LolRunePage.vue'

/**
 * A whole rune page, picked on the client's own page (`LolRunePage`): the primary tree, its keystone and one rune
 * per row, another tree for two runes from two of its rows, one stat shard per row. Only what fits is offered, so the
 * page is always one League accepts; the API checks it again. Starts from the champion's current page.
 */
const props = withDefaults(defineProps<{
  title: string
  trees: LoLNuzlolMetaRuneTreeDto[]
  shardRows: number[][]
  initial?: LoLNuzlolRunePage | null
  confirmLabel?: string
  busy?: boolean
}>(), {
  initial: null,
  confirmLabel: 'Fixer cette page',
  busy: false,
})

const emit = defineEmits<{
  pick: [page: LoLNuzlolRunePage]
  close: []
}>()

const ids = useId()
const { known, missing, page, view, treeCells, onPrimary, onSub, onRune, onShard } = useNuzlolRuneDraft(() => props.trees, () => props.shardRows, props.initial)
const unchanged = computed(() => !!page.value && sameRunePage(page.value, props.initial))

const confirm = () => {
  if (page.value && !unchanged.value) emit('pick', page.value)
}
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-2 border border-nz-gold/45 bg-nz-panel-2 p-3.5"
    :aria-labelledby="`${ids}-title`"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="flex items-center gap-2">
      <h4 :id="`${ids}-title`" class="nz-label m-0 flex-1 text-[12px] tracking-[0.14em] text-nz-gold">{{ title }}</h4>
      <button type="button" class="grid size-8 cursor-pointer place-items-center rounded-1 border border-nz-line-2 bg-transparent text-nz-text-2 hover:border-nz-gold hover:text-nz-gold" aria-label="Fermer le choix" @click="emit('close')">
        <Icon name="lucide:x" class="size-4" aria-hidden="true" />
      </button>
    </header>

    <p v-if="!known" class="m-0 text-[13px] text-nz-muted">Les rangées de runes ne sont pas encore connues : il faut l’API 8.7.0.</p>

    <template v-else>
      <LolRunePage :view="view" :trees="treeCells" interactive :label="title" class="self-center" @primary="onPrimary" @sub="onSub" @rune="onRune" @shard="onShard" />

      <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-nz-line pt-3">
        <span class="text-[12.5px]" :class="missing || unchanged ? 'text-nz-muted' : 'text-nz-text-2'" aria-live="polite">
          {{ missing ?? (unchanged ? 'C’est sa page actuelle.' : 'Page complète : ce choix est définitif.') }}
        </span>
        <button type="button" class="nz-btn nz-btn-sm" :disabled="!page || unchanged || busy" @click="confirm">{{ confirmLabel }}</button>
      </footer>
    </template>
  </section>
</template>
