<script setup lang="ts">
import { computed } from 'vue'

/**
 * Whether the run's account owns a champion in League, as its desktop app read the client: green
 * « Possédé », amber « Non possédé ». Nothing while unknown (`null`, `undefined`): the team or the wheel
 * says it once (`NuzlolOwnedNote`), not on every card.
 */
const props = withDefaults(defineProps<{
  owned: boolean | null | undefined
  /** The run owner's nickname, for the tooltip of a run read by someone else. */
  owner?: string | null
}>(), { owner: null })

const title = computed(() => {
  const whose = props.owner ? `la collection LoL de ${props.owner}` : 'ta collection LoL'
  return props.owned ? `Dans ${whose}` : `Pas dans ${whose}`
})
</script>

<template>
  <span
    v-if="owned === true || owned === false"
    class="nz-chip w-fit whitespace-nowrap"
    :class="owned ? 'border-nz-green/50 text-nz-green' : 'border-nz-amber/55 text-nz-amber'"
    :title="title"
  >
    <Icon :name="owned ? 'lucide:check' : 'lucide:ban'" class="size-3" aria-hidden="true" />{{ owned ? 'Possédé' : 'Non possédé' }}
  </span>
</template>
