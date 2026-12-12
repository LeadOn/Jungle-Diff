<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { nuzlolPickerFilter } from '~/utils/lol-nuzlol-picker'
import type { NuzlolPickerFilter, NuzlolPickerOption } from '~/utils/lol-nuzlol-picker'

/**
 * A list of Data Dragon choices (items, runes, spells) in the admin editor: what is chosen as icons and
 * names, each removable, and « Ajouter » opening a grid searched in French or English or by initials
 * (« IE », « BotRK »), narrowed by category. With `max` 1 a pick replaces the current one. An id the
 * options do not know (another patch, another mode) still shows, as « inconnu », and can be removed.
 *
 * With `slots`, the list is the run's slots, as the engine keeps them: a fixed place each, 0 for an empty one. A
 * pick fills the first empty slot, a removal empties its slot without moving the others, and only `slots` may be
 * filled (what the champion's level opens).
 */
const props = withDefaults(defineProps<{
  label: string
  modelValue: number[]
  options: NuzlolPickerOption[]
  max?: number
  filters?: NuzlolPickerFilter[]
  /** Round icons, as the client draws runes. */
  round?: boolean
  hint?: string
  /** The list is positional slots (0 is empty), this many open. */
  slots?: number
}>(), {
  max: Infinity,
  slots: undefined,
  filters: () => [],
  round: false,
  hint: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [ids: number[]] }>()

const ids = useId()
const open = ref(false)
const query = ref('')
const tag = ref('')
const input = ref<HTMLInputElement | null>(null)

const byId = computed(() => new Map(props.options.map(o => [o.id, o])))
const slotted = computed(() => props.slots !== undefined)
const chosen = computed(() => props.modelValue
  .map((id, index) => ({ id, index, option: byId.value.get(id) ?? null }))
  .filter(entry => !slotted.value || entry.id > 0))
const single = computed(() => props.max === 1)
const limit = computed(() => Math.min(props.max, props.slots ?? Infinity))
const full = computed(() => !single.value && chosen.value.length >= limit.value)

const visible = computed(() => nuzlolPickerFilter(props.options, query.value, tag.value))
const groups = computed(() => {
  if (query.value.trim()) return [{ name: null as string | null, icon: null as string | null, options: visible.value }]
  const out: { name: string | null, icon: string | null, options: NuzlolPickerOption[] }[] = []
  for (const o of visible.value) {
    const last = out[out.length - 1]
    if (last && last.name === o.group) last.options.push(o)
    else out.push({ name: o.group, icon: o.groupIcon, options: [o] })
  }
  return out
})
const chips = computed(() => (props.filters.length ? [{ key: '', label: 'Tout' }, ...props.filters] : []))

const toggle = async () => {
  open.value = !open.value
  if (open.value) {
    query.value = ''
    tag.value = ''
    await nextTick()
    input.value?.focus()
  }
}

/** The list with `id` added: in the first empty slot when the list is slots, else at the end. */
const withPick = (id: number): number[] => {
  if (single.value) return [id]
  const next = [...props.modelValue]
  const empty = slotted.value ? next.findIndex(value => value <= 0) : -1
  if (empty >= 0) next[empty] = id
  else next.push(id)
  return next
}

const pick = (id: number) => {
  emit('update:modelValue', withPick(id))
  if (single.value || chosen.value.length + 1 >= limit.value) open.value = false
}

const remove = (index: number) => emit('update:modelValue', slotted.value
  ? props.modelValue.map((id, i) => (i === index ? 0 : id))
  : props.modelValue.filter((_, i) => i !== index))

const pickFirst = () => {
  const first = visible.value.find(o => !props.modelValue.includes(o.id) || single.value)
  if (first) pick(first.id)
}

const title = (o: NuzlolPickerOption) => {
  const names = o.nameEn && o.nameEn !== o.name ? `${o.name} · ${o.nameEn}` : o.name
  return [names, ...o.lines, o.description].filter(Boolean).join('\n')
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5" :aria-labelledby="`${ids}-label`" role="group">
    <span :id="`${ids}-label`" class="text-[13px] font-semibold text-ink">{{ label }}</span>
    <div class="flex flex-wrap items-center gap-1.5">
      <span
        v-for="entry in chosen"
        :key="`${entry.id}-${entry.index}`"
        class="inline-flex h-8 max-w-full items-center gap-1.5 rounded-2 border py-0.5 pr-1 pl-0.5 text-[13px]"
        :class="entry.option ? 'border-line-strong bg-surface text-ink' : 'border-loss bg-loss-soft text-loss-ink'"
        :title="entry.option ? title(entry.option) : `Id ${entry.id} : inconnu de ce patch`"
      >
        <img
          v-if="entry.option?.icon"
          :src="entry.option.icon"
          alt=""
          class="size-6 shrink-0 bg-sunken"
          :class="round ? 'rounded-full' : 'rounded-1'"
        >
        <span class="truncate px-0.5">{{ entry.option?.name ?? `${entry.id} inconnu` }}</span>
        <button
          type="button"
          class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-1 border-0 bg-transparent text-ink-3 hover:bg-neutral-soft hover:text-ink"
          :aria-label="`Retirer ${entry.option?.name ?? entry.id}`"
          @click="remove(entry.index)"
        >
          <Icon name="lucide:x" class="size-3.5" aria-hidden="true" />
        </button>
      </span>
      <button
        v-if="!full"
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-2 border border-dashed border-line-strong bg-transparent px-2.5 text-[13px] font-semibold text-ink-2 hover:border-ink-3 hover:text-ink"
        :aria-expanded="open"
        :aria-controls="`${ids}-panel`"
        @click="toggle"
      >
        <Icon :name="open ? 'lucide:chevron-up' : (single && modelValue.length ? 'lucide:replace' : 'lucide:plus')" class="size-3.5" aria-hidden="true" />
        {{ open ? 'Fermer' : single && modelValue.length ? 'Changer' : 'Ajouter' }}
      </button>
    </div>
    <span v-if="hint && !open" class="text-[12px] text-ink-2">{{ hint }}</span>

    <section
      v-if="open"
      :id="`${ids}-panel`"
      class="flex flex-col gap-2.5 rounded-3 border border-line-strong bg-sunken p-3"
      @keydown.esc.stop.prevent="open = false"
    >
      <div class="flex items-center gap-2">
        <div class="relative min-w-0 flex-1">
          <Icon name="lucide:search" class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            ref="input"
            v-model="query"
            type="search"
            autocomplete="off"
            spellcheck="false"
            placeholder="Nom en français ou en anglais, initiales (IE, BotRK)…"
            :aria-label="`${label} : rechercher`"
            class="h-9 w-full rounded-2 border border-line-strong bg-surface pr-2.5 pl-8 text-sm text-ink placeholder:text-ink-3 hover:border-ink-3"
            @keydown.enter.prevent="pickFirst"
          >
        </div>
        <span class="shrink-0 font-mono text-[11px] text-ink-2" aria-live="polite">{{ visible.length }}</span>
      </div>

      <div v-if="chips.length" class="flex flex-wrap gap-1" role="group" aria-label="Catégories">
        <button
          v-for="chip in chips"
          :key="chip.key"
          type="button"
          class="h-7 cursor-pointer rounded-full border px-2.5 text-xs font-semibold transition-colors duration-120 ease-out"
          :class="tag === chip.key ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface text-ink-2 hover:text-ink'"
          :aria-pressed="tag === chip.key"
          @click="tag = chip.key"
        >{{ chip.label }}</button>
      </div>

      <div class="max-h-[300px] overflow-y-auto pr-1">
        <template v-for="(group, g) in groups" :key="group.name ?? g">
          <h5 v-if="group.name" class="m-0 mt-2 mb-1 flex items-center gap-1.5 type-label text-ink-2 first:mt-0">
            <img v-if="group.icon" :src="group.icon" alt="" class="size-4">{{ group.name }}
          </h5>
          <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-1 p-0">
            <li v-for="o in group.options" :key="o.id">
              <button
                type="button"
                class="flex h-full w-full cursor-pointer flex-col items-center gap-1 rounded-2 border border-transparent bg-transparent px-1 py-1.5 transition-colors duration-120 ease-out hover:border-line-strong hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="!single && modelValue.includes(o.id)"
                :title="title(o)"
                @click="pick(o.id)"
              >
                <img v-if="o.icon" :src="o.icon" alt="" loading="lazy" class="size-10 bg-surface" :class="round ? 'rounded-full p-0.5' : 'rounded-1'">
                <span class="line-clamp-2 text-center text-[11px] leading-tight text-ink-2">{{ o.name }}</span>
              </button>
            </li>
          </ul>
        </template>
        <p v-if="!visible.length" class="m-0 py-5 text-center text-[13px] text-ink-2">Aucun résultat pour « {{ query }} ».</p>
      </div>
    </section>
  </div>
</template>
