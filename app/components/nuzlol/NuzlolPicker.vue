<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { nuzlolPickerFilter } from '~/utils/lol-nuzlol-picker'
import type { NuzlolPickerFilter, NuzlolPickerOption } from '~/utils/lol-nuzlol-picker'

/**
 * A NuzLoL choice that is final once made (an extra item, a keystone, an extra summoner spell): the
 * options as icons, searched in French or English (or by initials: « IE », « BotRK »), narrowed by
 * category, and a detail panel — stats, passives, description — with the button that fixes the choice.
 * Shown inline in the champion sheet, so Escape closes the picker, not the sheet.
 */
const props = withDefaults(defineProps<{
  title: string
  options: NuzlolPickerOption[]
  filters?: NuzlolPickerFilter[]
  confirmLabel?: string
  busy?: boolean
  /** Round icons, as the client draws runes. */
  round?: boolean
}>(), {
  filters: () => [],
  confirmLabel: 'Fixer',
  busy: false,
  round: false,
})

const emit = defineEmits<{
  pick: [id: number]
  close: []
}>()

const ids = useId()
const query = ref('')
const tag = ref('')
const selectedId = ref<number | null>(null)
const input = ref<HTMLInputElement | null>(null)

const visible = computed(() => nuzlolPickerFilter(props.options, query.value, tag.value))
// Under their tree while browsing; best first, without headings, while searching.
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
const selected = computed(() => props.options.find(o => o.id === selectedId.value) ?? null)
const chips = computed(() => (props.filters.length ? [{ key: '', label: 'Tout' }, ...props.filters] : []))

// The first pickable result follows the search, so Enter then the button is enough.
const selectFirst = () => {
  const first = visible.value.find(o => !o.disabled)
  if (first) selectedId.value = first.id
}
watch([query, tag], () => {
  if (selected.value && visible.value.includes(selected.value)) return
  selectedId.value = null
})

const confirm = () => {
  if (selected.value && !selected.value.disabled && !props.busy) emit('pick', selected.value.id)
}

onMounted(() => {
  void nextTick(() => input.value?.focus())
})
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-2 border border-nz-gold/45 bg-nz-panel-2 p-3.5"
    :aria-labelledby="`${ids}-title`"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="flex items-center gap-2">
      <h4 :id="`${ids}-title`" class="nz-label m-0 flex-1 text-[12px] tracking-[0.14em] text-nz-gold">{{ title }}</h4>
      <span class="nz-label text-[11px] text-nz-muted" aria-live="polite">{{ visible.length }} résultat{{ visible.length > 1 ? 's' : '' }}</span>
      <button type="button" class="grid size-8 cursor-pointer place-items-center rounded-1 border border-nz-line-2 bg-transparent text-nz-text-2 hover:border-nz-gold hover:text-nz-gold" aria-label="Fermer le choix" @click="emit('close')">
        <Icon name="lucide:x" class="size-4" aria-hidden="true" />
      </button>
    </header>

    <div class="relative">
      <Icon name="lucide:search" class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-nz-muted" aria-hidden="true" />
      <input
        ref="input"
        v-model="query"
        type="search"
        autocomplete="off"
        spellcheck="false"
        class="nz-input h-10 w-full pl-9 text-[14px]"
        placeholder="Rechercher en français ou en anglais (IE, BotRK…)"
        :aria-label="`${title} : rechercher`"
        @keydown.enter.prevent="selectFirst"
      >
    </div>

    <div v-if="chips.length" class="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] md:flex-wrap" role="group" aria-label="Catégories">
      <button
        v-for="chip in chips"
        :key="chip.key"
        type="button"
        class="nz-chip shrink-0 cursor-pointer bg-transparent transition-colors duration-150 ease-out"
        :class="tag === chip.key ? 'bg-nz-gold/12 text-nz-gold' : 'text-nz-muted hover:text-nz-text'"
        :aria-pressed="tag === chip.key"
        @click="tag = chip.key"
      >{{ chip.label }}</button>
    </div>

    <div class="grid gap-3 md:grid-cols-[minmax(0,1fr)_250px]">
      <div class="max-h-[260px] overflow-y-auto pr-1 md:max-h-[340px] md:min-h-[140px] [scrollbar-color:var(--nz-line-2)_transparent] [scrollbar-width:thin]">
        <template v-for="(group, g) in groups" :key="group.name ?? g">
          <h5 v-if="group.name" class="nz-label m-0 mt-2 mb-1.5 flex items-center gap-1.5 text-[11px] text-nz-muted first:mt-0">
            <img v-if="group.icon" :src="group.icon" alt="" class="size-4">{{ group.name }}
          </h5>
          <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1 p-0">
            <li v-for="o in group.options" :key="o.id">
              <button
                type="button"
                class="flex h-full w-full cursor-pointer flex-col items-center gap-1 rounded-1 border bg-transparent px-1 py-1.5 transition-[border-color,background-color] duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-35"
                :class="selectedId === o.id ? 'border-nz-gold bg-nz-gold/10' : 'border-transparent hover:border-nz-line-2 hover:bg-nz-white/5'"
                :disabled="!!o.disabled"
                :aria-pressed="selectedId === o.id"
                :title="o.disabled ? `${o.name} · ${o.disabled}` : o.nameEn && o.nameEn !== o.name ? `${o.name} · ${o.nameEn}` : o.name"
                @click="selectedId = o.id"
              >
                <img
                  v-if="o.icon"
                  :src="o.icon"
                  alt=""
                  loading="lazy"
                  class="size-10 border border-nz-line-2 bg-nz-deep"
                  :class="round ? 'rounded-full p-0.5' : 'rounded-1'"
                >
                <span class="line-clamp-2 text-center text-[11px] leading-tight text-nz-text-2">{{ o.name }}</span>
              </button>
            </li>
          </ul>
        </template>
        <p v-if="!visible.length" class="m-0 py-6 text-center text-[13px] text-nz-muted">
          Aucun résultat pour « {{ query }} ».
        </p>
      </div>

      <aside
        class="flex flex-col gap-2.5 rounded-1 border border-nz-line-2 bg-nz-bg-2 p-3 md:min-h-[140px]"
        :class="selected ? '' : 'max-md:hidden'"
        aria-live="polite"
      >
        <template v-if="selected">
          <div class="flex items-center gap-2.5">
            <img
              v-if="selected.icon"
              :src="selected.icon"
              alt=""
              class="size-12 shrink-0 border border-nz-gold/60 bg-nz-deep"
              :class="round ? 'rounded-full p-0.5' : 'rounded-1'"
            >
            <div class="min-w-0">
              <p class="m-0 text-[14px] leading-tight font-semibold text-nz-text">{{ selected.name }}</p>
              <p v-if="selected.nameEn && selected.nameEn !== selected.name" class="m-0 text-[12px] text-nz-muted italic">{{ selected.nameEn }}</p>
              <p v-if="selected.cost" class="nz-num m-0 mt-0.5 inline-flex items-center gap-1 text-[14px] text-nz-gold-2">
                <span class="nz-coin" aria-hidden="true" />{{ selected.cost }}
              </p>
            </div>
          </div>
          <ul v-if="selected.lines.length" class="m-0 flex list-none flex-col gap-0.5 p-0 text-[12.5px] text-nz-text">
            <li v-for="line in selected.lines" :key="line">{{ line }}</li>
          </ul>
          <p v-if="selected.passives.length" class="m-0 text-[12px] text-nz-gold-2">{{ selected.passives.join(' · ') }}</p>
          <p v-if="selected.description" class="m-0 text-[12.5px] leading-snug text-nz-text-2">{{ selected.description }}</p>
          <div class="mt-auto flex flex-col gap-1.5 pt-1">
            <button type="button" class="nz-btn nz-btn-sm w-full" :disabled="!!selected.disabled || busy" :aria-busy="busy || undefined" @click="confirm">
              {{ confirmLabel }}
            </button>
            <small class="text-[11px] text-nz-muted">Définitif une fois fixé.</small>
          </div>
        </template>
        <p v-else class="m-0 my-auto text-center text-[12.5px] text-nz-muted">Choisis dans la liste : le détail s’affiche ici.</p>
      </aside>
    </div>
  </section>
</template>
