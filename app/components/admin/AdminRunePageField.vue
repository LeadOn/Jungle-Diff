<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
 * A champion's rune page in the admin editor, built as the League client builds one: the primary tree, its keystone
 * and one rune per row, another tree for two runes from two of its rows, one shard per row. Only a whole page is
 * written into the run (the kit's keystone with it); until then the page stays as it was and the field says what is
 * missing. A stored page that does not fit its trees (a keystone changed alone, before API 8.7.0) is flagged.
 */
const page = defineModel<LoLNuzlolRunePage | null>({ required: true })

const props = defineProps<{
  trees: LoLNuzlolMetaRuneTreeDto[]
  shardRows: NuzlolShardOption[][]
  /** The kit's keystone, to tell a page left behind by a keystone changed alone. */
  keystone: number | null
}>()

const emit = defineEmits<{ keystone: [id: number | null] }>()

const draft = ref<NuzlolRuneDraft>(runeDraftOf(page.value, props.trees))

const known = computed(() => props.trees.length > 0 && props.trees.every(t => (t.rows?.length ?? 0) >= 3))
const primary = computed(() => props.trees.find(t => t.id === draft.value.primary) ?? null)
const sub = computed(() => props.trees.find(t => t.id === draft.value.sub) ?? null)
const primaryRows = computed(() => nuzlolTreeRows(primary.value) ?? [])
const subRows = computed(() => nuzlolTreeRows(sub.value) ?? [])
const missing = computed(() => runeDraftMissing(draft.value))
const draftPage = computed(() => (missing.value ? null : runeDraftPage(draft.value, props.trees)))
// A page changed from outside (the JSON tab, « Annuler ») resets the draft.
watch(page, (next) => {
  if (!sameRunePage(next, draftPage.value)) draft.value = runeDraftOf(next, props.trees)
})
watch(() => props.trees.length, () => { draft.value = runeDraftOf(page.value, props.trees) })
const stale = computed(() => !!(page.value?.keystone && props.keystone && page.value.keystone !== props.keystone))

const update = (next: NuzlolRuneDraft) => {
  draft.value = next
  const built = draftPage.value
  if (built && !sameRunePage(built, page.value)) {
    page.value = built
    if (built.keystone !== props.keystone) emit('keystone', built.keystone)
  }
}

const clear = () => {
  draft.value = runeDraftOf(null, props.trees)
  page.value = null
}

const runeButton = 'grid shrink-0 cursor-pointer place-items-center rounded-full border-2 bg-sunken p-0.5 transition-[border-color,opacity,filter] duration-120 ease-out'
const runeState = (on: boolean, anyOn: boolean) => (on ? 'border-ink' : anyOn ? 'border-line opacity-40 grayscale hover:opacity-90 hover:grayscale-0' : 'border-line hover:border-ink-3')
const chip = (on: boolean) => (on ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface text-ink-2 hover:text-ink')
const nameOf = (tree: LoLNuzlolMetaRuneTreeDto | null, id: number | null | undefined) => (tree && id != null ? [...tree.keystones, ...(tree.runes ?? [])].find(r => r.id === id)?.name ?? '' : '')
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="!known" class="m-0 text-[13px] text-ink-2">Les rangées de runes ne sont pas connues (il faut l’API 8.7.0) : modifiez la page dans l’onglet JSON.</p>

    <template v-else>
      <p v-if="stale" class="m-0 rounded-3 border border-loss bg-loss-soft px-3 py-2 text-[13px] text-loss-ink">
        Cette page ne va pas avec la rune majeure du kit (une rune changée seule avant l’API 8.7.0) : refaites-la.
      </p>

      <div class="grid gap-5 lg:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-3">
          <span class="text-[13px] font-semibold text-ink">Arbre principal</span>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Arbre principal">
            <button
              v-for="t in trees"
              :key="t.id"
              type="button"
              class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-2 border px-2.5 text-xs font-semibold transition-colors duration-120 ease-out"
              :class="chip(draft.primary === t.id)"
              :aria-pressed="draft.primary === t.id"
              @click="update(setDraftPrimary(draft, t.id))"
            >
              <img :src="nuzlolRuneIcon(t.icon)" alt="" class="size-4">{{ t.name }}
            </button>
          </div>
          <template v-if="primary">
            <div class="flex flex-col gap-1.5">
              <span class="text-[12px] text-ink-2">Rune majeure<b v-if="draft.keystone" class="font-semibold text-ink"> · {{ nameOf(primary, draft.keystone) }}</b></span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="k in primary.keystones"
                  :key="k.id"
                  type="button"
                  :class="[runeButton, runeState(draft.keystone === k.id, draft.keystone != null)]"
                  :title="k.name"
                  :aria-label="k.name"
                  :aria-pressed="draft.keystone === k.id"
                  @click="update({ ...draft, keystone: k.id })"
                >
                  <img :src="nuzlolRuneIcon(k.icon)" alt="" class="size-10">
                </button>
              </div>
            </div>
            <div v-for="(row, r) in primaryRows" :key="r" class="flex flex-col gap-1.5">
              <span class="text-[12px] text-ink-2">Rangée {{ r + 1 }}<b v-if="draft.primaryRunes[r]" class="font-semibold text-ink"> · {{ nameOf(primary, draft.primaryRunes[r]) }}</b></span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="rune in row"
                  :key="rune.id"
                  type="button"
                  :class="[runeButton, runeState(draft.primaryRunes[r] === rune.id, draft.primaryRunes[r] != null)]"
                  :title="rune.name"
                  :aria-label="rune.name"
                  :aria-pressed="draft.primaryRunes[r] === rune.id"
                  @click="update(setDraftPrimaryRune(draft, r, rune.id))"
                >
                  <img :src="nuzlolRuneIcon(rune.icon)" alt="" class="size-7">
                </button>
              </div>
            </div>
          </template>
        </div>

        <div class="flex min-w-0 flex-col gap-3">
          <span class="text-[13px] font-semibold text-ink">Arbre secondaire <span class="font-normal text-ink-2">· 2 runes de 2 rangées</span></span>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Arbre secondaire">
            <button
              v-for="t in trees"
              :key="t.id"
              type="button"
              class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-2 border px-2.5 text-xs font-semibold transition-colors duration-120 ease-out disabled:cursor-not-allowed disabled:opacity-40"
              :class="chip(draft.sub === t.id)"
              :disabled="draft.primary === t.id"
              :aria-pressed="draft.sub === t.id"
              @click="update(setDraftSub(draft, t.id))"
            >
              <img :src="nuzlolRuneIcon(t.icon)" alt="" class="size-4">{{ t.name }}
            </button>
          </div>
          <template v-if="sub">
            <div v-for="(row, r) in subRows" :key="r" class="flex flex-col gap-1.5">
              <span class="text-[12px] text-ink-2">Rangée {{ r + 1 }}</span>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="rune in row"
                  :key="rune.id"
                  type="button"
                  :class="[runeButton, runeState(draft.subRunes.includes(rune.id), row.some(x => draft.subRunes.includes(x.id)))]"
                  :title="rune.name"
                  :aria-label="rune.name"
                  :aria-pressed="draft.subRunes.includes(rune.id)"
                  @click="update(toggleDraftSubRune(draft, trees, rune.id))"
                >
                  <img :src="nuzlolRuneIcon(rune.icon)" alt="" class="size-7">
                </button>
              </div>
            </div>
            <span v-if="draft.subRunes.length" class="text-[12px] text-ink-2">{{ draft.subRunes.map(id => nameOf(sub, id)).join(' · ') }}</span>
          </template>

          <div class="flex flex-col gap-1.5 border-t border-line pt-3">
            <span class="text-[13px] font-semibold text-ink">Fragments</span>
            <div v-for="(row, r) in shardRows" :key="r" class="flex flex-wrap items-center gap-1" role="group" :aria-label="`Fragment ${NUZLOL_SHARD_ROW_LABELS[r]?.toLowerCase()}`">
              <span class="w-[70px] text-[12px] text-ink-2">{{ NUZLOL_SHARD_ROW_LABELS[r] }}</span>
              <button
                v-for="s in row"
                :key="`${r}-${s.id}`"
                type="button"
                class="h-7 cursor-pointer rounded-2 border px-2 text-xs font-semibold transition-colors duration-120 ease-out"
                :class="chip(draft.shards[r] === s.id)"
                :aria-pressed="draft.shards[r] === s.id"
                @click="update(setDraftShard(draft, r, s.id))"
              >{{ s.name }}</button>
            </div>
          </div>
        </div>
      </div>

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
