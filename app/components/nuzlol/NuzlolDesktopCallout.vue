<script setup lang="ts">
/**
 * The invitation to play NuzLoL through the desktop app, shown in a plain browser only (the caller
 * checks `useDesktopClient().inApp`, inside `<ClientOnly>`). `full` on the hub, with what the app adds;
 * `compact` as a band on the owner's run.
 */
withDefaults(defineProps<{
  variant?: 'full' | 'compact'
}>(), {
  variant: 'full',
})

const PERKS = [
  { icon: 'lucide:shirt', text: 'Tes drops et ta roue portent les skins que tu possèdes' },
  { icon: 'lucide:radio', text: 'En pleine game, tu vois ce qu’elle vaut : capture, drops, build à suivre' },
  { icon: 'lucide:zap', text: 'Ta run avance dès la fin de la partie, sans attendre' },
  { icon: 'lucide:trending-up', text: 'Tes LP exacts, lus dans le client' },
] as const
</script>

<template>
  <section
    v-if="variant === 'full'"
    class="nz-panel-gold flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:gap-8 md:p-6"
    aria-labelledby="nz-desktop-title"
  >
    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-col gap-1">
        <p class="nz-kicker m-0 text-nz-gold">Pour la meilleure expérience de jeu</p>
        <h2 id="nz-desktop-title" class="nz-title m-0 text-[32px]">Joue avec l’application JungleDiff</h2>
        <p class="m-0 max-w-[60ch] text-[14px] text-nz-text-2">
          NuzLoL est pensé pour elle : elle lit ton client LoL sur ton ordinateur (macOS, Windows).
          Dans un navigateur, la run tourne, mais sans tout ça :
        </p>
      </div>
      <ul class="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
        <li v-for="perk in PERKS" :key="perk.text" class="flex items-start gap-2.5 text-[13.5px] text-nz-text">
          <Icon :name="perk.icon" class="mt-0.5 size-4 shrink-0 text-nz-gold" aria-hidden="true" />
          {{ perk.text }}
        </li>
      </ul>
    </div>
    <NuxtLink to="/desktop" class="nz-btn nz-btn-lg shrink-0 self-start md:self-center">
      <Icon name="lucide:download" class="size-4" aria-hidden="true" />
      Télécharger l’application
    </NuxtLink>
  </section>

  <div
    v-else
    class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-nz-gold/35 bg-nz-gold/8 px-4 py-2.5 text-center"
  >
    <Icon name="lucide:monitor-down" class="size-4 shrink-0 text-nz-gold" aria-hidden="true" />
    <span class="text-[13px] text-nz-text-2">
      <b class="text-nz-text">Sans l’application JungleDiff</b>, ta run n’a ni tes skins, ni le suivi en
      pleine game, et tes parties arrivent toutes les 3 min.
    </span>
    <NuxtLink to="/desktop" class="nz-btn nz-btn-sm">Télécharger l’application</NuxtLink>
  </div>
</template>
