<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { useDesktopOverlay } from '~/composables/useDesktopOverlay'
import { DESKTOP_OVERLAY_KINDS } from '~/lib/types/desktop'
import type { DesktopOverlayKind } from '~/lib/types/desktop'

/**
 * The in-game overlays, on `/desktop` (app 1.2.0 and up): which ones show, how faint they are at rest, and their
 * placement — the overlays then take the mouse until « Terminer », and the app keeps where they were left. Those
 * closed for the game in progress (app 1.3.0) can be shown again. An older app is told the overlays come with its
 * next update.
 */
const desktop = useDesktopClient()
const overlay = useDesktopOverlay()

const LABELS: Record<DesktopOverlayKind, { title: string, detail: string }> = {
  build: { title: 'Build imposé', detail: 'Les objets du champion joué, avec ceux que ses niveaux débloquent.' },
  drop: { title: 'Drop sur kill', detail: 'Le champion qu’un kill vient de te donner.' },
  item: { title: 'Objet hors build', detail: 'Un objet acheté qui ne respecte pas le build.' },
}

const supported = computed(() => desktop.status.value?.overlays === true)
const state = computed(() => overlay.state.value)
const arranging = computed(() => state.value?.arranging ?? false)
const isEnabled = (kind: DesktopOverlayKind) => state.value?.enabled.includes(kind) ?? true
const closed = computed(() => (state.value?.dismissed ?? []).filter(isEnabled))

onMounted(() => {
  if (supported.value) overlay.follow().catch((error: unknown) => console.error('[desktop] overlay state not followed', error))
})

const busy = ref(false)
const error = ref<string | null>(null)
const run = async (action: () => Promise<void>) => {
  busy.value = true
  error.value = null
  try {
    await action()
  } catch (cause) {
    console.error('[desktop] overlay action failed', cause)
    error.value = 'L’application n’a pas pu le faire. Réessaie, ou redémarre-la.'
  } finally {
    busy.value = false
  }
}

const toggle = (kind: DesktopOverlayKind, enabled: boolean) => run(() => overlay.enable(kind, enabled))

// The opacity at rest, in percent: follows the slider while it moves, saved when it is let go.
const DEFAULT_IDLE_PERCENT = 30
const draggedOpacity = ref<number | null>(null)
const idlePercent = computed(() => draggedOpacity.value ?? Math.round((state.value?.idleOpacity ?? DEFAULT_IDLE_PERCENT / 100) * 100))
const onOpacityInput = (event: Event) => {
  if (event.target instanceof HTMLInputElement) draggedOpacity.value = Number(event.target.value)
}
const onOpacityChange = async (event: Event) => {
  if (!(event.target instanceof HTMLInputElement)) return
  const percent = Number(event.target.value)
  await run(() => overlay.setIdleOpacity(percent / 100))
  draggedOpacity.value = null
}
const arrange = (on: boolean) => run(async () => {
  await overlay.follow()
  await overlay.arrange(on)
})
const reset = () => run(() => overlay.reset())
const reopen = () => run(async () => {
  for (const kind of closed.value) await overlay.dismiss(kind, false)
})
</script>

<template>
  <UiPanel heading-tag="h2" title="Overlays en jeu">
    <div class="grid gap-4 px-4 pb-4">
      <p class="type-small m-0 text-ink-2">
        Par-dessus ta game, pendant une game NuzLoL qui compte, et seulement quand ils ont quelque chose à dire. Ils
        laissent passer tous les clics vers League : survole-en un pour l’ouvrir en grand, clique-le pour le déplacer
        ou le redimensionner, jusqu’à ce que ta souris en sorte, ou clique sa croix pour le fermer jusqu’à la
        prochaine game.
      </p>

      <p v-if="!supported" class="type-small m-0 rounded-3 border border-line bg-sunken px-4 py-3 text-ink">
        Les overlays arrivent avec l’application 1.2.0 : elle se met à jour toute seule, en dehors des games.
      </p>

      <template v-else>
        <ul class="m-0 grid list-none gap-3 p-0">
          <li v-for="kind in DESKTOP_OVERLAY_KINDS" :key="kind" class="flex flex-col gap-0.5">
            <UiSwitch
              :model-value="isEnabled(kind)"
              :label="LABELS[kind].title"
              :disabled="busy"
              @update:model-value="toggle(kind, $event)"
            />
            <span class="type-small pl-[44px] text-ink-2">{{ LABELS[kind].detail }}</span>
          </li>
        </ul>

        <label class="grid gap-1.5 border-t border-line pt-3.5">
          <span class="flex items-baseline justify-between gap-3">
            <span class="type-body text-ink">Opacité au repos</span>
            <span class="fig text-ink-2">{{ idlePercent }} %</span>
          </span>
          <input
            type="range"
            min="10"
            max="100"
            step="5"
            class="w-full accent-canopy"
            :value="idlePercent"
            :disabled="busy"
            aria-describedby="overlay-opacity-detail"
            @input="onOpacityInput"
            @change="onOpacityChange"
          >
          <span id="overlay-opacity-detail" class="type-small text-ink-2">Quand ta souris n’est pas dessus. Survolés, ils s’affichent en entier.</span>
        </label>

        <div class="flex flex-wrap items-center gap-3 border-t border-line pt-3.5">
          <UiButton v-if="!arranging" variant="primary" :busy="busy" @click="arrange(true)">Disposer les overlays</UiButton>
          <UiButton v-else variant="primary" :busy="busy" @click="arrange(false)">Terminer</UiButton>
          <UiButton variant="quiet" :disabled="busy" @click="reset">Remettre à leur place</UiButton>
          <span v-if="arranging" class="type-small text-ink-2" role="status">
            Glisse chaque overlay pour le déplacer, son coin pour le redimensionner.
          </span>
        </div>
        <p v-if="closed.length" class="type-small m-0 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-ink-2" role="status">
          <span>Fermé{{ closed.length > 1 ? 's' : '' }} pour cette game : {{ closed.map(kind => LABELS[kind].title).join(', ') }}.</span>
          <UiButton variant="secondary" size="sm" :disabled="busy" @click="reopen">Réafficher</UiButton>
        </p>
        <p v-if="error" class="type-small m-0 text-loss-ink" role="alert">{{ error }}</p>

        <p class="type-small m-0 text-ink-3">
          Dans League, choisis le mode d’affichage « Sans bordure » : en plein écran, rien ne peut s’afficher par-dessus le jeu.
        </p>
      </template>
    </div>
  </UiPanel>
</template>
