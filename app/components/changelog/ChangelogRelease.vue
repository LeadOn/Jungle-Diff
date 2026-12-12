<script setup lang="ts">
import { computed } from 'vue'
import type { ChangelogKind, ChangelogRelease } from '~/lib/types/changelog'
import { formatReleaseDate, groupChangelogEntries } from '~/utils/changelog'
import ChangelogText from './ChangelogText.vue'

/**
 * One release: version, date and title, then its entries grouped « Nouveautés », « Améliorations », « Corrections »,
 * each with its scope as a pill. Bare, for the « Quoi de neuf » dialog and the `/changelog` cards alike.
 */
const props = withDefaults(defineProps<{
  release: ChangelogRelease
  headingTag?: 'h2' | 'h3'
}>(), { headingTag: 'h2' })

const groups = computed(() => groupChangelogEntries(props.release.entries))
const date = computed(() => formatReleaseDate(props.release.date))
const groupTag = computed(() => (props.headingTag === 'h2' ? 'h3' : 'h4'))

const ICONS: Record<ChangelogKind, string> = {
  feature: 'lucide:sparkles',
  improvement: 'lucide:trending-up',
  fix: 'lucide:wrench',
}
</script>

<template>
  <article class="grid gap-3.5">
    <header class="grid gap-1">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <component :is="headingTag" class="type-d3 text-ink">
          Version <span class="type-mono text-[1em] font-semibold">{{ release.version }}</span>
        </component>
        <time :datetime="release.date" class="type-small text-ink-3">{{ date }}</time>
      </div>
      <p v-if="release.title" class="type-body font-semibold text-ink-2">{{ release.title }}</p>
    </header>

    <p v-if="groups.length === 0" class="type-body text-ink-2">Aucun changement visible pour les joueurs.</p>

    <section v-for="group in groups" :key="group.kind" class="grid gap-2">
      <component :is="groupTag" class="type-label flex items-center gap-1.5 text-ink-2">
        <Icon :name="ICONS[group.kind]" class="size-3.5 shrink-0" :class="group.kind === 'feature' ? 'text-canopy' : 'text-ink-3'" aria-hidden="true" />
        {{ group.label }}
      </component>
      <ul class="grid gap-2.5">
        <li v-for="(entry, index) in group.entries" :key="index" class="type-body grid gap-1.5 text-ink-2">
          <span v-if="entry.scope" class="type-mono w-fit rounded-1 border border-line bg-neutral-soft px-1.5 py-px text-[0.6875rem] text-ink-2">
            {{ entry.scope }}
          </span>
          <ChangelogText :text="entry.text" />
        </li>
      </ul>
    </section>
  </article>
</template>
