<script setup lang="ts">
import { computed } from 'vue'
import type { RuneCell, RunePageColumn, RunePageView } from '~/utils/lol-rune-page'
import { SHARD_ROW_LABELS, runeTreeTint } from '~/utils/lol-rune-page'

/**
 * A rune page as the League client draws it, on the night band (dark in both themes and in the NuzLoL skin): the
 * primary tree's column (keystones, then a rune per row), the secondary tree's rows and the three shard rows, every
 * option shown, the chosen ones lit in their tree's colour and the others dimmed. `interactive` turns every option
 * into a button and adds the tree choices above each column (the rune page pickers); the parent keeps the draft.
 */
const props = withDefaults(defineProps<{
  view: RunePageView
  /** Every tree, offered above each column when `interactive`. */
  trees?: RuneCell[]
  interactive?: boolean
  size?: 'sm' | 'md'
  /** The group's accessible name, before the chosen runes. */
  label?: string
}>(), {
  trees: () => [],
  interactive: false,
  size: 'md',
  label: 'Page de runes',
})

const emit = defineEmits<{
  primary: [treeId: number]
  sub: [treeId: number]
  rune: [column: 'primary' | 'sub', row: number, id: number]
  shard: [row: number, id: number]
}>()

const sm = computed(() => props.size === 'sm')
const box = computed(() => ({
  keystone: sm.value ? 'size-[30px]' : 'size-[42px]',
  rune: sm.value ? 'size-[22px]' : 'size-[30px]',
  shard: sm.value ? 'size-4' : 'size-[22px]',
  tree: sm.value ? 'size-4' : 'size-[22px]',
}))

const columns = computed(() => [
  { key: 'primary' as const, column: props.view.primary, title: 'Arbre principal' },
  { key: 'sub' as const, column: props.view.sub, title: 'Arbre secondaire' },
])
const tintStyle = (column: RunePageColumn | null) => (column?.tint ? { '--tree': column.tint } : {})

const picked = (id: number) => props.view.picked.has(id)
// An option is dimmed once its row holds a pick, and always on a page only shown: the client lights the chosen ones.
const dimmed = (row: RuneCell[], id: number) => !picked(id) && (!props.interactive || row.some(r => picked(r.id)))
const shardDimmed = (r: number, id: number) => props.view.pickedShards[r] !== id && (!props.interactive || props.view.pickedShards[r] != null)

const summary = computed(() => {
  const names = [props.view.primary, props.view.sub].flatMap(c => c?.rows.flat().filter(r => picked(r.id)).map(r => r.name) ?? [])
  const shards = props.view.shards.map((row, r) => row.find(s => s.id === props.view.pickedShards[r])?.name).filter(Boolean)
  return [props.label, [...names, ...shards].join(', ')].filter(Boolean).join(' : ')
})

const cell = 'grid shrink-0 place-items-center rounded-full transition-[opacity,filter,box-shadow] duration-150 ease-out'
const lit = 'opacity-100 shadow-[0_0_0_2px_var(--tree,var(--on-night-2)),0_0_10px_color-mix(in_oklch,var(--tree,var(--on-night-2))_55%,transparent)]'
const dim = 'opacity-30 grayscale'
const button = 'cursor-pointer border-0 bg-transparent p-0 hover:opacity-90 hover:grayscale-0 disabled:cursor-not-allowed'
</script>

<template>
  <div
    class="grid w-fit max-w-full grid-cols-[auto_auto] items-start rounded-3 bg-night text-on-night"
    :class="sm ? 'gap-x-4 p-2.5' : 'gap-x-7 p-3.5'"
    role="group"
    :aria-label="interactive ? label : summary"
  >
    <div
      v-for="{ key, column, title } in columns"
      :key="key"
      class="flex min-w-0 flex-col items-center"
      :class="sm ? 'gap-1.5' : 'gap-2.5'"
      :style="tintStyle(column)"
    >
      <div v-if="interactive" class="flex gap-1" role="group" :aria-label="title">
        <button
          v-for="t in trees"
          :key="t.id"
          type="button"
          :class="[cell, button, box.tree, key === 'primary' ? (view.primary?.tree.id === t.id ? lit : dim) : (view.sub?.tree.id === t.id ? lit : dim)]"
          :style="{ '--tree': runeTreeTint(t.id) ?? undefined }"
          :title="t.name"
          :aria-label="t.name"
          :aria-pressed="(key === 'primary' ? view.primary : view.sub)?.tree.id === t.id"
          :disabled="key === 'sub' && view.primary?.tree.id === t.id"
          @click="key === 'primary' ? emit('primary', t.id) : emit('sub', t.id)"
        >
          <img v-if="t.icon" :src="t.icon" alt="" class="size-full object-contain">
        </button>
      </div>
      <p v-if="column" class="m-0 flex items-center gap-1.5 font-semibold tracking-[0.06em] text-on-night-2 uppercase" :class="sm ? 'text-[10px]' : 'text-[11.5px]'">
        <img v-if="!interactive && column.tree.icon" :src="column.tree.icon" alt="" :class="box.tree" class="object-contain">{{ column.tree.name }}
      </p>
      <p v-else-if="interactive" class="m-0 text-[12px] text-on-night-2">{{ key === 'primary' ? 'Choisis l’arbre principal.' : 'Choisis l’arbre secondaire.' }}</p>

      <template v-if="column">
        <div v-for="(row, r) in column.rows" :key="r" class="flex justify-center" :class="[sm ? 'gap-1.5' : 'gap-2.5', key === 'primary' && r === 0 ? 'mb-0.5' : '']">
          <component
            :is="interactive ? 'button' : 'span'"
            v-for="rune in row"
            :key="rune.id"
            :type="interactive ? 'button' : undefined"
            :class="[cell, interactive ? button : '', key === 'primary' && r === 0 ? box.keystone : box.rune, picked(rune.id) ? lit : dimmed(row, rune.id) ? dim : '', key === 'primary' && r === 0 ? '' : 'bg-night-2']"
            :title="rune.name"
            :aria-label="interactive ? rune.name : undefined"
            :aria-pressed="interactive ? picked(rune.id) : undefined"
            @click="interactive && emit('rune', key, key === 'primary' ? r : r + 1, rune.id)"
          >
            <img v-if="rune.icon" :src="rune.icon" alt="" class="object-contain" :class="key === 'primary' && r === 0 ? 'size-full' : 'size-[82%]'">
          </component>
        </div>
      </template>

      <div v-if="key === 'sub'" class="mt-1 flex flex-col items-center border-t border-on-night-line" :class="sm ? 'gap-1 pt-1.5' : 'gap-1.5 pt-2.5'">
        <div v-for="(row, r) in view.shards" :key="r" class="flex justify-center" :class="sm ? 'gap-1.5' : 'gap-2.5'" role="group" :aria-label="`Fragment ${SHARD_ROW_LABELS[r]?.toLowerCase() ?? r + 1}`">
          <component
            :is="interactive ? 'button' : 'span'"
            v-for="s in row"
            :key="`${r}-${s.id}`"
            :type="interactive ? 'button' : undefined"
            :class="[cell, interactive ? button : '', box.shard, 'bg-night-2', view.pickedShards[r] === s.id ? lit : shardDimmed(r, s.id) ? dim : '']"
            :title="s.name"
            :aria-label="interactive ? s.name : undefined"
            :aria-pressed="interactive ? view.pickedShards[r] === s.id : undefined"
            @click="interactive && emit('shard', r, s.id)"
          >
            <img v-if="s.icon" :src="s.icon" alt="" class="size-[80%] object-contain">
          </component>
        </div>
      </div>
    </div>
  </div>
</template>
