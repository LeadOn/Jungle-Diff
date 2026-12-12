<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { LoLNuzlolAdminRunDto, LoLNuzlolRunStatus } from '~/lib/types'
import { isAbortError } from '~/lib/types/error'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useNow } from '~/composables/useNow'
import { timeAgo } from '~/utils/date'
import { parseApiDate } from '~/utils/lol-match'
import { adminErrorMessage } from '~/utils/lol-admin'
import { NUZLOL_MODE_LABELS, NUZLOL_RUN_STATUS_LABELS } from '~/utils/lol-nuzlol-admin'
import AdminSectionHeader from '~/components/admin/AdminSectionHeader.vue'
import AdminButton from '~/components/admin/AdminButton.vue'
import AdminRoute from '~/components/admin/AdminRoute.vue'
import AdminResult from '~/components/admin/AdminResult.vue'

/**
 * Every NuzLoL run, any status, to open one in the editor: for the cases the rules did not foresee.
 * Read after mount (an authenticated read).
 */
useSeoMeta({ title: 'NuzLoL · Administration' })

const api = useGameOnLol()
const now = useNow()

const runs = ref<LoLNuzlolAdminRunDto[] | null>(null)
const error = ref<string | null>(null)
const loading = ref(false)
const query = ref('')
const scope = ref<'playing' | 'all'>('playing')

let request: AbortController | null = null

const load = async () => {
  request?.abort()
  request = new AbortController()
  loading.value = true
  error.value = null
  try {
    runs.value = await api.getNuzlolAdminRuns(request.signal)
  } catch (failure) {
    if (isAbortError(failure)) return
    console.error('[admin] NuzLoL runs failed:', failure)
    error.value = adminErrorMessage(failure, 'Les runs n’ont pas pu être lues (une API d’avant la 8.6.0 ne les sert pas).')
  } finally {
    loading.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => request?.abort())

const PLAYING: LoLNuzlolRunStatus[] = ['starter', 'active', 'paused', 'parked']

const shown = computed(() => {
  const text = query.value.trim().toLowerCase()
  return (runs.value ?? []).filter(run =>
    (scope.value === 'all' || PLAYING.includes(run.status))
    && (!text || `${run.player.nickname} ${run.player.riotId ?? ''} #${run.number} ${run.id}`.toLowerCase().includes(text)))
})

const playingCount = computed(() => (runs.value ?? []).filter(run => PLAYING.includes(run.status)).length)

const STATUS_TONES: Record<LoLNuzlolRunStatus, string> = {
  starter: 'bg-neutral-soft text-ink',
  active: 'bg-win-soft text-win-ink',
  paused: 'bg-neutral-soft text-ink-2',
  parked: 'bg-neutral-soft text-ink-2',
  over: 'bg-sunken text-ink-2',
  abandoned: 'bg-sunken text-ink-2',
}

const updated = (run: LoLNuzlolAdminRunDto) => (now.value ? timeAgo(parseApiDate(run.updatedOn), now.value) : '')
</script>

<template>
  <section aria-labelledby="admin-nuzlol-title">
    <AdminSectionHeader
      heading-id="admin-nuzlol-title"
      title="NuzLoL"
      description="Corriger une run à la main quand les règles n’ont pas prévu le cas : statut, équipe, champions, niveaux, builds, runes, sorts, or. Chaque modification s’écrit dans le journal de la run."
    >
      <AdminButton variant="secondary" icon="lucide:refresh-cw" :busy="loading" @click="load">Relire</AdminButton>
    </AdminSectionHeader>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <UiSegmented
        v-model="scope"
        :options="[{ value: 'playing', label: `En jeu · ${playingCount}` }, { value: 'all', label: `Toutes · ${runs?.length ?? 0}` }]"
        aria-label="Runs affichées"
      />
      <input
        v-model="query"
        type="search"
        placeholder="Joueur, Riot ID, numéro…"
        aria-label="Chercher une run"
        class="h-10 min-w-0 flex-1 rounded-2 border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-3 hover:border-ink-3 sm:max-w-[320px]"
      >
      <AdminRoute class="ml-auto">GET /lol/nuzlol/admin/runs</AdminRoute>
    </div>

    <AdminResult v-if="error" tone="error">{{ error }}</AdminResult>

    <UiPanel v-else as="div" class="overflow-hidden">
      <div v-if="!runs" class="flex flex-col gap-2 p-4">
        <UiSkeleton v-for="n in 5" :key="n" class="h-12 w-full" />
      </div>
      <p v-else-if="!shown.length" class="m-0 p-6 text-center type-body text-ink-2">Aucune run ne correspond.</p>
      <ul v-else class="m-0 list-none divide-y divide-line p-0">
        <li v-for="run in shown" :key="run.id">
          <NuxtLink
            :to="`/admin/nuzlol/${run.id}`"
            class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-ink no-underline transition-colors duration-120 ease-out hover:bg-raised sm:grid-cols-[minmax(0,1fr)_128px_170px_220px]"
          >
            <span class="min-w-0">
              <b class="block truncate text-sm font-semibold">{{ run.player.nickname }} · Run #{{ run.number }}</b>
              <span class="block truncate font-mono text-[11px] text-ink-2">{{ run.player.riotId ?? 'sans Riot ID' }} · id {{ run.id }}</span>
            </span>
            <span class="inline-flex h-6 w-fit items-center rounded-1 px-2 text-xs font-semibold" :class="STATUS_TONES[run.status]">{{ NUZLOL_RUN_STATUS_LABELS[run.status] }}</span>
            <span class="hidden text-sm text-ink-2 sm:block">{{ NUZLOL_MODE_LABELS[run.mode] }} · <span class="fig">{{ run.survived }}</span> game{{ run.survived > 1 ? 's' : '' }}</span>
            <span class="col-span-2 flex items-center gap-2 text-xs text-ink-2 sm:col-span-1 sm:justify-end">
              <span v-if="run.hasUndo" class="rounded-1 border border-line-strong px-1.5 py-0.5">Undo possible</span>
              <span class="type-mono">{{ updated(run) }}</span>
              <Icon name="lucide:chevron-right" class="size-4 text-ink-3" aria-hidden="true" />
            </span>
          </NuxtLink>
        </li>
      </ul>
    </UiPanel>
  </section>
</template>
