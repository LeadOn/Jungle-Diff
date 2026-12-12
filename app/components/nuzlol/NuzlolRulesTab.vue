<script setup lang="ts">
import { computed } from 'vue'
import type { LoLNuzlolRules } from '~/lib/types'
import NuzlolRulesForm from './NuzlolRulesForm.vue'

/**
 * The « Règles » tab, for admins: the run's rules, editable while it is played. The draft is the page's (`v-model`),
 * so it outlives a trip to another tab; `saved` is the run's rules as read, to tell a change and to cancel it.
 */
const props = defineProps<{
  saved: LoLNuzlolRules
  editable: boolean
  normal: boolean
  busy: boolean
}>()

const draft = defineModel<LoLNuzlolRules>({ required: true })

const emit = defineEmits<{ save: [rules: LoLNuzlolRules] }>()

const changed = computed(() => JSON.stringify(draft.value) !== JSON.stringify(props.saved))
const cancel = () => {
  draft.value = { ...props.saved, prices: { ...props.saved.prices } }
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-col gap-1">
      <p class="nz-kicker m-0 text-nz-gold">Règles de la run</p>
      <p class="m-0 text-[13.5px] text-nz-muted">
        {{ editable ? 'Les règles s’appliquent aux games à venir.' : 'Lecture seule.' }}
      </p>
    </div>
    <NuzlolRulesForm v-model="draft" :disabled="!editable" :normal="normal" />
    <div v-if="editable" class="flex gap-2">
      <button type="button" class="nz-btn" :disabled="!changed || busy" :aria-busy="busy || undefined" @click="emit('save', draft)">Enregistrer les règles</button>
      <button type="button" class="nz-btn-ghost" :disabled="!changed" @click="cancel">Annuler</button>
    </div>
  </section>
</template>
