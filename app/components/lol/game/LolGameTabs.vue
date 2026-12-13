<script setup lang="ts">
import { ref } from 'vue'

export interface GameTab {
  id: string
  label: string
  icon: string
  /** A short figure after the label (« 1 en cours »); `live` adds the pulsing dot before it. */
  badge?: string | null
  live?: boolean
}

/** The match page's tab bar, also used by the summoner profile. */
const props = withDefaults(defineProps<{
  tabs: GameTab[]
  activeId: string
  label?: string
}>(), { label: 'Sections de la partie' })

const emit = defineEmits<{
  (e: 'update:activeId', id: string): void
}>()

const onSelect = (tab: GameTab) => {
  if (tab.id !== props.activeId) {
    emit('update:activeId', tab.id)
  }
}

const buttons = ref<HTMLButtonElement[]>([])

/** One tab stop: the arrows, Home and End move between the tabs and select the one reached. */
const onKeydown = (event: KeyboardEvent, index: number) => {
  const count = props.tabs.length
  const target = event.key === 'ArrowRight'
    ? (index + 1) % count
    : event.key === 'ArrowLeft'
      ? (index - 1 + count) % count
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null
  const tab = target == null ? undefined : props.tabs[target]
  if (target == null || !tab) return
  event.preventDefault()
  onSelect(tab)
  buttons.value[target]?.focus()
}
</script>

<template>
  <!-- Sticks under the site header (56px), so the sections stay one click away. -->
  <div class="sticky top-14 z-30 bg-paper/90 py-2.5 backdrop-blur-md">
    <div
      role="tablist"
      :aria-label="label"
      class="flex w-max max-w-full gap-0.5 overflow-x-auto rounded-3 border border-line bg-neutral-soft p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <button
        v-for="(tab, index) in tabs"
        :key="tab.id"
        ref="buttons"
        type="button"
        role="tab"
        :aria-selected="tab.id === activeId"
        :tabindex="tab.id === activeId ? 0 : -1"
        class="flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-2 px-3.5 text-sm font-semibold transition-[background-color,color,box-shadow] duration-[120ms] ease-out"
        :class="tab.id === activeId
          ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--line-strong),var(--shadow-hair-value)]'
          : 'text-ink-2 hover:text-ink'"
        @click="onSelect(tab)"
        @keydown="onKeydown($event, index)"
      >
        <Icon :name="tab.icon" class="size-4" />
        {{ tab.label }}
        <span
          v-if="tab.badge"
          class="inline-flex h-5 items-center gap-1.5 rounded-1 bg-canopy-soft px-1.5 text-[11px] font-[650] text-canopy"
        >
          <UiStatusDot v-if="tab.live" tone="live" />
          {{ tab.badge }}
        </span>
      </button>
    </div>
  </div>
</template>
