<script setup lang="ts">
/**
 * Said once, to the run's owner, while the API does not know which champions they own: only the
 * JungleDiff desktop app (1.4.0 on) reads them from the League client. Nothing from an API that does not
 * tell (`undefined`) or to another reader.
 */
defineProps<{
  ownedChampions: string[] | null | undefined
  canEdit: boolean
}>()
</script>

<template>
  <p v-if="canEdit && ownedChampions === null" class="m-0 flex items-start gap-2 text-[12.5px] text-nz-muted">
    <Icon name="lucide:info" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
    <span>
      Les champions que tu possèdes s’affichent ici une fois lus par
      <NuxtLink to="/desktop" class="nz-link">l’application JungleDiff</NuxtLink> (1.4.0 ou plus) sur ton client LoL.
    </span>
  </p>
</template>
