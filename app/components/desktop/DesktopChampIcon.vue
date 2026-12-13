<script setup lang="ts">
import { computed } from 'vue'
import type { DdragonChampions } from '#shared/types/ddragon-champions'
import { getChampionIconUrl } from '~/utils/ddragon'

/**
 * A champion's square portrait from its numeric key, named in a tooltip; an empty square while nobody is
 * picked or Data Dragon lacks it. `dim` draws a hover (picked but not locked) or a ban.
 */
const props = withDefaults(defineProps<{
  championId: number | null
  table: DdragonChampions | null
  size?: 'sm' | 'md' | 'lg'
  dim?: boolean
  /** A ban: a diagonal across the portrait. */
  banned?: boolean
}>(), { size: 'md', dim: false, banned: false })

const entry = computed(() => (props.championId != null ? props.table?.champions[String(props.championId)] ?? null : null))
const name = computed(() => entry.value?.name ?? (props.championId != null ? `Champion ${props.championId}` : null))
const style = computed(() =>
  entry.value && props.table ? { backgroundImage: `url('${getChampionIconUrl(entry.value.id, props.table.version)}')` } : {})

const SIZES = { sm: 'size-7', md: 'size-10', lg: 'size-14' } as const
</script>

<template>
  <span
    class="relative inline-block shrink-0 overflow-hidden rounded-2 bg-sunken bg-[length:112%] bg-center"
    :class="[SIZES[size], dim ? 'opacity-55 grayscale-[40%]' : '']"
    :style="style"
    :title="name ?? undefined"
    :role="name ? 'img' : undefined"
    :aria-label="name ?? undefined"
  >
    <span
      v-if="banned"
      aria-hidden="true"
      class="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_calc(50%-1px),var(--loss)_calc(50%-1px),var(--loss)_calc(50%+1px),transparent_calc(50%+1px))]"
    />
  </span>
</template>
