<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunePage } from '~/lib/types'
import { nuzlolRuneIcon } from '~/utils/lol-nuzlol'
import {
  NUZLOL_SHARD_ROW_LABELS,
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
import type { NuzlolRuneDraft, NuzlolShardOption } from '~/utils/lol-nuzlol-runes'

/**
 * A whole rune page, picked the way the League client builds one: the primary tree, its keystone and one rune per
 * row, another tree for two runes from two of its rows, one stat shard per row. Only what fits is offered, so the
 * page is always one League accepts; the API checks it again. Starts from the champion's current page.
 */
const props = withDefaults(defineProps<{
  title: string
  trees: LoLNuzlolMetaRuneTreeDto[]
  shardRows: NuzlolShardOption[][]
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
const draft = ref<NuzlolRuneDraft>(runeDraftOf(props.initial, props.trees))

const known = computed(() => props.trees.length > 0 && props.trees.every(t => (t.rows?.length ?? 0) >= 3))
const primary = computed(() => props.trees.find(t => t.id === draft.value.primary) ?? null)
const sub = computed(() => props.trees.find(t => t.id === draft.value.sub) ?? null)
const primaryRows = computed(() => nuzlolTreeRows(primary.value) ?? [])
const subRows = computed(() => nuzlolTreeRows(sub.value) ?? [])

const missing = computed(() => runeDraftMissing(draft.value))
const page = computed(() => (missing.value ? null : runeDraftPage(draft.value, props.trees)))
const unchanged = computed(() => !!page.value && sameRunePage(page.value, props.initial))

const confirm = () => {
  if (page.value && !unchanged.value) emit('pick', page.value)
}

const nameOf = (tree: LoLNuzlolMetaRuneTreeDto | null, id: number | null) => {
  if (!tree || id == null) return ''
  return [...tree.keystones, ...(tree.runes ?? [])].find(r => r.id === id)?.name ?? ''
}

const runeButton = 'grid shrink-0 cursor-pointer place-items-center rounded-full border-2 bg-nz-deep p-0.5 transition-[border-color,opacity,filter] duration-150 ease-out disabled:cursor-not-allowed'
const runeState = (on: boolean, anyOn: boolean) => (on
  ? 'border-nz-gold shadow-[0_0_12px_color-mix(in_oklch,var(--nz-gold)_45%,transparent)]'
  : anyOn ? 'border-nz-line-2 opacity-45 grayscale hover:opacity-90 hover:grayscale-0' : 'border-nz-line-2 hover:border-nz-gold/70')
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
      <div class="grid gap-4 md:grid-cols-2">
        <!-- Primary tree -->
        <div class="flex flex-col gap-3">
          <span class="nz-label text-[11px] text-nz-muted">Arbre principal</span>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Arbre principal">
            <button
              v-for="t in trees"
              :key="t.id"
              type="button"
              class="nz-chip cursor-pointer gap-1.5 bg-transparent"
              :class="draft.primary === t.id ? 'border-nz-gold bg-nz-gold/12 text-nz-gold' : 'text-nz-text-2 hover:text-nz-text'"
              :aria-pressed="draft.primary === t.id"
              @click="draft = setDraftPrimary(draft, t.id)"
            >
              <img :src="nuzlolRuneIcon(t.icon)" alt="" class="size-4">{{ t.name }}
            </button>
          </div>
          <template v-if="primary">
            <div class="flex flex-col gap-1.5">
              <span class="text-[12px] text-nz-text-2">Rune majeure <b v-if="draft.keystone" class="font-semibold text-nz-text">· {{ nameOf(primary, draft.keystone) }}</b></span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="k in primary.keystones"
                  :key="k.id"
                  type="button"
                  :class="[runeButton, runeState(draft.keystone === k.id, draft.keystone != null)]"
                  :title="k.name"
                  :aria-label="k.name"
                  :aria-pressed="draft.keystone === k.id"
                  @click="draft = { ...draft, keystone: k.id }"
                >
                  <img :src="nuzlolRuneIcon(k.icon)" alt="" class="size-11">
                </button>
              </div>
            </div>
            <div v-for="(row, r) in primaryRows" :key="r" class="flex flex-col gap-1.5">
              <span class="text-[12px] text-nz-text-2">Rangée {{ r + 1 }} <b v-if="draft.primaryRunes[r]" class="font-semibold text-nz-text">· {{ nameOf(primary, draft.primaryRunes[r] ?? null) }}</b></span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="rune in row"
                  :key="rune.id"
                  type="button"
                  :class="[runeButton, runeState(draft.primaryRunes[r] === rune.id, draft.primaryRunes[r] != null)]"
                  :title="rune.name"
                  :aria-label="rune.name"
                  :aria-pressed="draft.primaryRunes[r] === rune.id"
                  @click="draft = setDraftPrimaryRune(draft, r, rune.id)"
                >
                  <img :src="nuzlolRuneIcon(rune.icon)" alt="" class="size-8">
                </button>
              </div>
            </div>
          </template>
        </div>

        <!-- Secondary tree -->
        <div class="flex flex-col gap-3">
          <span class="nz-label text-[11px] text-nz-muted">Arbre secondaire · 2 runes de 2 rangées</span>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Arbre secondaire">
            <button
              v-for="t in trees"
              :key="t.id"
              type="button"
              class="nz-chip cursor-pointer gap-1.5 bg-transparent disabled:cursor-not-allowed disabled:opacity-35"
              :class="draft.sub === t.id ? 'border-nz-gold bg-nz-gold/12 text-nz-gold' : 'text-nz-text-2 hover:text-nz-text'"
              :disabled="draft.primary === t.id"
              :aria-pressed="draft.sub === t.id"
              @click="draft = setDraftSub(draft, t.id)"
            >
              <img :src="nuzlolRuneIcon(t.icon)" alt="" class="size-4">{{ t.name }}
            </button>
          </div>
          <template v-if="sub">
            <div v-for="(row, r) in subRows" :key="r" class="flex flex-col gap-1.5">
              <span class="text-[12px] text-nz-text-2">Rangée {{ r + 1 }}</span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="rune in row"
                  :key="rune.id"
                  type="button"
                  :class="[runeButton, runeState(draft.subRunes.includes(rune.id), row.some(x => draft.subRunes.includes(x.id)))]"
                  :title="rune.name"
                  :aria-label="rune.name"
                  :aria-pressed="draft.subRunes.includes(rune.id)"
                  @click="draft = toggleDraftSubRune(draft, trees, rune.id)"
                >
                  <img :src="nuzlolRuneIcon(rune.icon)" alt="" class="size-8">
                </button>
              </div>
            </div>
            <p v-if="draft.subRunes.length" class="m-0 text-[12px] text-nz-text-2">{{ draft.subRunes.map(id => nameOf(sub, id)).join(' · ') }}</p>
          </template>

          <div class="flex flex-col gap-2 border-t border-nz-line pt-3">
            <span class="nz-label text-[11px] text-nz-muted">Fragments</span>
            <div v-for="(row, r) in shardRows" :key="r" class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="`Fragment ${NUZLOL_SHARD_ROW_LABELS[r]?.toLowerCase()}`">
              <span class="w-[68px] text-[11px] text-nz-muted">{{ NUZLOL_SHARD_ROW_LABELS[r] }}</span>
              <button
                v-for="s in row"
                :key="`${r}-${s.id}`"
                type="button"
                class="nz-chip cursor-pointer bg-transparent text-[11.5px]"
                :class="draft.shards[r] === s.id ? 'border-nz-gold bg-nz-gold/12 text-nz-gold' : 'text-nz-text-2 hover:text-nz-text'"
                :aria-pressed="draft.shards[r] === s.id"
                @click="draft = setDraftShard(draft, r, s.id)"
              >{{ s.name }}</button>
            </div>
          </div>
        </div>
      </div>

      <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-nz-line pt-3">
        <span class="text-[12.5px]" :class="missing || unchanged ? 'text-nz-muted' : 'text-nz-text-2'" aria-live="polite">
          {{ missing ?? (unchanged ? 'C’est sa page actuelle.' : 'Page complète : ce choix est définitif.') }}
        </span>
        <button type="button" class="nz-btn nz-btn-sm" :disabled="!page || unchanged || busy" @click="confirm">{{ confirmLabel }}</button>
      </footer>
    </template>
  </section>
</template>
