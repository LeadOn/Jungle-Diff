<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRuntimeConfig } from '#app'

/** `/desktop` in a plain browser: what the app adds, the download, and the first opening on each system. */

const config = useRuntimeConfig()

/** What the app adds to the site. */
const BENEFITS = [
  { icon: 'lucide:radio', title: 'En direct', text: 'Ton salon, ta file, ta sélection avec le crew nommé, puis ta partie et son tableau des scores.' },
  { icon: 'lucide:zap', title: 'Tout de suite', text: 'La partie est importée dès sa fin, et ta run NuzLoL avance sans attendre.' },
  { icon: 'lucide:trending-up', title: 'Tes LP exacts', text: 'Lus dans le client avant et après chaque classée, jamais devinés.' },
  { icon: 'lucide:award', title: 'Tes saisons', text: 'Le pic de chaque split, la fin du précédent et ton honneur, gardés sur ton profil.' },
  { icon: 'lucide:shirt', title: 'Ta collection', text: 'Skins et champions possédés, sur ton profil et dans NuzLoL.' },
  { icon: 'lucide:swords', title: 'Les parties perso', text: 'Importées depuis le client : Riot ne les publie nulle part ailleurs.' },
] as const

// The visitor's system, to word the download button; read after mount.
const system = ref<'macOS' | 'Windows' | null>(null)
onMounted(() => {
  const agent = navigator.userAgent
  system.value = /Mac/.test(agent) ? 'macOS' : /Windows/.test(agent) ? 'Windows' : null
})
</script>

<template>
  <div class="grid gap-6">
  <UiPanel heading-tag="h2" title="Télécharge l'application">
    <div class="grid gap-5 px-4 pb-5">
      <p class="type-body m-0 text-ink-2">
        Un navigateur ne peut pas lire le client LoL : l'application JungleDiff, si. C'est le même
        site, dans sa propre fenêtre, avec ta session — et tout ce que le client sait en plus.
      </p>
      <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        <li v-for="benefit in BENEFITS" :key="benefit.title" class="flex gap-3">
          <span class="flex size-8 shrink-0 items-center justify-center rounded-2 bg-canopy-soft text-canopy">
            <Icon :name="benefit.icon" class="size-4" aria-hidden="true" />
          </span>
          <span class="flex min-w-0 flex-col gap-0.5">
            <strong class="text-[0.875rem] font-semibold text-ink">{{ benefit.title }}</strong>
            <span class="type-small text-ink-2">{{ benefit.text }}</span>
          </span>
        </li>
      </ul>
      <div class="flex flex-wrap items-center gap-3">
        <UiButton variant="primary" size="lg" :href="config.public.desktopDownloadUrl">
          <Icon name="lucide:download" class="size-4" aria-hidden="true" />
          {{ system ? `Télécharger pour ${system}` : 'Télécharger l\'application' }}
        </UiButton>
        <span class="type-small text-ink-3">macOS 11 et plus, Windows 10 et 11 · gratuit</span>
      </div>
    </div>
  </UiPanel>

  <UiPanel heading-tag="h2" title="Première ouverture">
    <ul class="m-0 grid list-none gap-3 px-4 pb-4">
      <li class="type-small text-ink-2">
        <strong class="text-ink">macOS</strong> — l'application n'est pas signée par Apple : la première
        fois, fais un clic droit sur JungleDiff › <em>Ouvrir</em>, puis <em>Ouvrir quand même</em>.
      </li>
      <li class="type-small text-ink-2">
        <strong class="text-ink">Windows</strong> — si SmartScreen s'affiche, choisis
        <em>Informations complémentaires</em> › <em>Exécuter quand même</em>.
      </li>
      <li class="type-small text-ink-2">
        Connecte-toi dans la fenêtre, lance League of Legends : l'application le trouve toute seule.
        Elle ne modifie jamais le client.
      </li>
    </ul>
  </UiPanel>

  <p class="type-small m-0 text-ink-3">
    Sans l'application, le site marche quand même : tes parties arrivent toutes les quelques
    minutes, sans skins possédés, sans suivi en direct et sans LP exacts.
  </p>
  </div>
</template>
