import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useDesktopClient } from '~/composables/useDesktopClient'
import type { DesktopClientData } from '~/lib/types/desktop'

/** Phases after which the client's history and ranks have moved: the read is done again once out of them. */
const GAME_PHASES = new Set(['InProgress', 'WaitingForStats', 'PreEndOfGame', 'EndOfGame'])

/** A refusal of the app (a string) or a failure, worded for the player. */
export const desktopFailureText = (failure: unknown): string =>
  typeof failure === 'string' ? failure : failure instanceof Error ? failure.message : 'Le client n\'a pas répondu.'

/**
 * What the League client knows, read on demand from the desktop app (`desktop_client_data`): account, ranks,
 * skins, history. Read again when another account signs in and once a game is over. Never kept by the app.
 */
export function useDesktopClientRead() {
  const desktop = useDesktopClient()
  const data = shallowRef<DesktopClientData | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const readAt = ref<number | null>(null)

  // Every read supersedes the one before: an older answer arriving late (a double click, an account switch)
  // is dropped.
  let readSeq = 0

  const load = async () => {
    if (!desktop.clientConnected.value) return
    const seq = ++readSeq
    loading.value = true
    error.value = null
    try {
      const read = await desktop.readClientData()
      if (seq !== readSeq) return
      data.value = read
      readAt.value = Date.now()
    } catch (failure) {
      if (seq === readSeq) error.value = desktopFailureText(failure)
    } finally {
      if (seq === readSeq) loading.value = false
    }
  }

  const stops = [
    // Connected, or another account signed in: what was shown belongs to the previous one.
    watch(() => (desktop.clientConnected.value ? desktop.status.value?.summoner?.puuid ?? null : null), (puuid, previous) => {
      if (!puuid) return
      if (puuid !== previous) {
        if (previous) data.value = null
        void load()
      }
    }, { immediate: true }),
    // Back in the client after a game: its history and ranks moved.
    watch(() => desktop.status.value?.phase ?? null, (phase, previous) => {
      if (previous && GAME_PHASES.has(previous) && phase && !GAME_PHASES.has(phase)) void load()
    }),
  ]

  onBeforeUnmount(() => {
    readSeq++
    for (const stop of stops) stop()
  })

  return { data, loading, error, readAt, load }
}
