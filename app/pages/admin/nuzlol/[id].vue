<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRoute } from '#app'
import type { LoLNuzlolAdminRunDocumentDto, LoLNuzlolMetaDto, LoLNuzlolRunState } from '~/lib/types'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useAdminStore } from '~/stores/admin'
import { useNuzlolStore } from '~/stores/nuzlol'
import { adminErrorMessage } from '~/utils/lol-admin'
import { TIER_ORDER } from '~/utils/lol-tier'
import { nuzlolItemOptions, nuzlolKeystoneOptions, nuzlolSpellOptions } from '~/utils/lol-nuzlol-picker'
import { nuzlolShardRows } from '~/utils/lol-nuzlol-runes'
import {
  NUZLOL_MODE_LABELS,
  NUZLOL_RUN_STATUS_LABELS,
  adminChampion,
  cloneRunState,
  nuzlolPlaceOf,
  nuzlolRunChanges,
  setNuzlolPlace,
} from '~/utils/lol-nuzlol-admin'
import type { NuzlolPlace } from '~/utils/lol-nuzlol-admin'
import AdminSectionHeader from '~/components/admin/AdminSectionHeader.vue'
import AdminButton from '~/components/admin/AdminButton.vue'
import AdminRoute from '~/components/admin/AdminRoute.vue'
import AdminResult from '~/components/admin/AdminResult.vue'
import AdminNuzlolChampionEditor from '~/components/admin/AdminNuzlolChampionEditor.vue'

/**
 * Edits one NuzLoL run by hand, for the cases the rules did not foresee. The page works on a copy of
 * the run's whole document: forms for what is changed most (status, team, champions, kits, gold), the
 * raw JSON for everything else. Saving sends the document back at once; the API refuses it when the
 * run changed meanwhile (a game, an action), checks it can still read it, drops the undo point and
 * writes the edit in the run's journal.
 */
useSeoMeta({ title: 'Modifier une run · NuzLoL · Administration' })

const route = useRoute()
const api = useGameOnLol()
const admin = useAdminStore()
const nuzlol = useNuzlolStore()

const runId = computed(() => Number(route.params.id))

// Shallow: the document as read is never edited (the draft is a copy), only replaced.
const doc = shallowRef<LoLNuzlolAdminRunDocumentDto | null>(null)
const draft = ref<LoLNuzlolRunState | null>(null)
const meta = ref<LoLNuzlolMetaDto | null>(null)
const loadError = ref<string | null>(null)
const saveError = ref<{ text: string, stale: boolean } | null>(null)
const saving = ref(false)
const reason = ref('')
const tab = ref<'run' | 'champions' | 'json'>('run')

let request: AbortController | null = null

const load = async () => {
  request?.abort()
  request = new AbortController()
  loadError.value = null
  saveError.value = null
  try {
    const [run, m] = await Promise.all([
      api.getNuzlolAdminRun(runId.value, request.signal),
      nuzlol.fetchMeta(request.signal).catch(() => null),
    ])
    doc.value = run
    draft.value = cloneRunState(run.state)
    meta.value = m
    jsonText.value = null
    // English names, stats and descriptions for the pickers; they work on the meta's French names without.
    if (m) nuzlol.fetchCatalog().catch(() => null)
  } catch (failure) {
    if (isAbortError(failure)) return
    console.error('[admin] NuzLoL run failed:', failure)
    loadError.value = errorStatusCode(failure) === 404
      ? 'Cette run n’existe pas.'
      : adminErrorMessage(failure, 'La run n’a pas pu être lue (une API d’avant la 8.6.0 ne la sert pas).')
  }
}

onMounted(load)
onBeforeUnmount(() => request?.abort())

const changes = computed(() => (doc.value && draft.value ? nuzlolRunChanges(doc.value.state, draft.value) : []))
const dirty = computed(() => changes.value.length > 0)

onBeforeRouteLeave(() => {
  if (dirty.value && !saving.value && !window.confirm('Des modifications ne sont pas enregistrées. Quitter quand même ?')) return false
})

// --- Data Dragon choices, the same as NuzLoL's own pickers (nothing greyed: an admin may give anything) ---
const NONE = new Set<number>()
const itemOptions = computed(() => nuzlolItemOptions(meta.value, nuzlol.catalog, NONE))
const keystoneOptions = computed(() => nuzlolKeystoneOptions(meta.value, nuzlol.catalog, new Map()))
const shardRows = computed(() => nuzlolShardRows(meta.value))
const spellOptions = computed(() => nuzlolSpellOptions(meta.value?.version ?? '', nuzlol.catalog, NONE))

// --- Run fields ---
const FIELD = 'h-9 min-w-0 rounded-2 border border-line-strong bg-surface px-2.5 text-sm text-ink hover:border-ink-3'
const LABEL = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-ink'
const DIVISIONS = ['I', 'II', 'III', 'IV']

const num = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  return Number.isFinite(value) ? Math.trunc(value) : 0
}

type Counter = 'gold' | 'teamChanges' | 'slotsBought' | 'winsTotal' | 'validGames' | 'streak' | 'bestStreak'
const COUNTERS: { key: Counter, label: string }[] = [
  { key: 'gold', label: 'Or' },
  { key: 'teamChanges', label: 'Changements d’équipe disponibles' },
  { key: 'slotsBought', label: 'Places achetées' },
  { key: 'winsTotal', label: 'Victoires' },
  { key: 'validGames', label: 'Games valides' },
  { key: 'streak', label: 'Série en cours' },
  { key: 'bestStreak', label: 'Meilleure série' },
]

const setRank = (patch: Partial<{ tier: string, division: string, lp: number }> | null) => {
  if (!draft.value) return
  if (patch === null) {
    draft.value.rank = null
    return
  }
  draft.value.rank = { tier: 'IRON', division: 'IV', lp: 0, ...draft.value.rank, ...patch }
}

const shopItems = computed(() => meta.value?.shopItems ?? [])
const inventoryKeys = computed(() => {
  const keys = new Set([...shopItems.value.map(s => s.id), ...Object.keys(draft.value?.inventory ?? {})])
  return [...keys]
})
const shopName = (id: string) => shopItems.value.find(s => s.id === id)?.name ?? id
const setInventory = (id: string, count: number) => {
  if (!draft.value) return
  const others = Object.entries(draft.value.inventory).filter(([key]) => key !== id)
  draft.value.inventory = Object.fromEntries(count > 0 ? [...others, [id, count]] : others)
}

// --- Champions ---
const champions = computed(() => draft.value?.champions ?? [])
const placeOf = (uid: string): NuzlolPlace => (draft.value ? nuzlolPlaceOf(draft.value, uid) : 'none')
const setPlace = (uid: string, place: NuzlolPlace) => {
  if (draft.value) setNuzlolPlace(draft.value, uid, place)
}
const removeChampion = (uid: string) => {
  if (!draft.value) return
  const c = draft.value.champions.find(x => x.uid === uid)
  if (!c || !window.confirm(`Retirer ${c.nickname || c.name} (${uid}) de la run ? Rien n’est envoyé avant l’enregistrement.`)) return
  setNuzlolPlace(draft.value, uid, 'none')
  draft.value.champions = draft.value.champions.filter(x => x.uid !== uid)
}

const addKey = ref('')
const metaChampions = computed(() => [...(meta.value?.champions ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
const addChampion = () => {
  const m = metaChampions.value.find(c => c.key === addKey.value)
  if (!draft.value || !m) return
  const c = adminChampion(draft.value, m, new Date())
  draft.value.champions.push(c)
  draft.value.pc.push(c.uid)
  addKey.value = ''
}

const teamCount = computed(() => draft.value?.team.length ?? 0)

// --- Raw JSON ---
const jsonText = ref<string | null>(null)
const jsonError = ref<string | null>(null)
const jsonShown = computed({
  get: () => jsonText.value ?? (draft.value ? JSON.stringify(draft.value, null, 2) : ''),
  set: (value: string) => { jsonText.value = value },
})
const applyJson = () => {
  jsonError.value = null
  try {
    const parsed = JSON.parse(jsonShown.value) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Le document doit être un objet.')
    draft.value = parsed as LoLNuzlolRunState
    jsonText.value = null
  } catch (failure) {
    jsonError.value = failure instanceof Error ? `JSON invalide : ${failure.message}` : 'JSON invalide.'
  }
}

// --- Save ---
const reset = () => {
  if (!doc.value) return
  draft.value = cloneRunState(doc.value.state)
  jsonText.value = null
  jsonError.value = null
  saveError.value = null
}

const save = async () => {
  if (!doc.value || !draft.value || !dirty.value) return
  if (jsonText.value !== null) {
    saveError.value = { text: 'Le JSON a été modifié sans être appliqué : appliquez-le ou annulez-le d’abord.', stale: false }
    return
  }
  saving.value = true
  saveError.value = null
  try {
    const saved = await api.editNuzlolRun(doc.value.id, { state: draft.value, revision: doc.value.revision, reason: reason.value.trim() || null }, request?.signal)
    doc.value = saved
    draft.value = cloneRunState(saved.state)
    reason.value = ''
    admin.toast(`Run #${saved.number} enregistrée`)
  } catch (failure) {
    if (isAbortError(failure)) return
    console.error('[admin] NuzLoL run edit failed:', failure)
    const status = errorStatusCode(failure)
    // The API's refusals are French sentences (a document it could not read back, a run changed meanwhile).
    const text = (status === 400 || status === 409) && failure instanceof Error ? failure.message : adminErrorMessage(failure, 'L’enregistrement a échoué.')
    saveError.value = { text, stale: status === 409 && text.includes('changé') }
  } finally {
    saving.value = false
  }
}

/** Reads the run again, losing what was not saved (after asking). */
const reload = () => {
  if (dirty.value && !window.confirm('Relire la run fera perdre les modifications non enregistrées. Continuer ?')) return
  reset()
  load()
}

const title = computed(() => (doc.value ? `${doc.value.player.nickname} · Run #${doc.value.number}` : 'Run'))
</script>

<template>
  <section aria-labelledby="admin-nuzlol-run-title" class="pb-28">
    <NuxtLink to="/admin/nuzlol" class="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 no-underline hover:text-ink">
      <Icon name="lucide:arrow-left" class="size-4" aria-hidden="true" />Toutes les runs
    </NuxtLink>

    <AdminSectionHeader
      heading-id="admin-nuzlol-run-title"
      :title="title"
      description="Pour les cas exceptionnels. L’enregistrement remplace tout le document de la run, retire son point d’annulation et s’écrit dans son journal. Les règles du jeu ne sont pas revérifiées : un niveau ou un objet donné ici est pris tel quel."
    >
      <div v-if="doc" class="flex flex-wrap items-center gap-2">
        <NuxtLink
          :to="`/nuzlol/run/${doc.id}`"
          class="inline-flex h-9 items-center gap-2 rounded-2 border border-line-strong bg-surface px-[14px] text-sm font-semibold text-ink no-underline hover:border-ink-3 hover:bg-raised"
        >
          <Icon name="lucide:external-link" class="size-4" aria-hidden="true" />Voir la run
        </NuxtLink>
        <AdminButton variant="secondary" icon="lucide:refresh-cw" @click="reload">Relire</AdminButton>
      </div>
    </AdminSectionHeader>

    <AdminResult v-if="loadError" tone="error">{{ loadError }}</AdminResult>

    <div v-else-if="!doc || !draft" class="flex flex-col gap-3">
      <UiSkeleton class="h-10 w-72" />
      <UiSkeleton class="h-64 w-full" />
    </div>

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
        <span>{{ NUZLOL_MODE_LABELS[doc.mode] }} · version {{ draft.version || 1 }} des règles · <span class="fig">{{ doc.survived }}</span> game{{ doc.survived > 1 ? 's' : '' }} survécue{{ doc.survived > 1 ? 's' : '' }}</span>
        <span v-if="doc.hasUndo" class="rounded-1 border border-line-strong px-1.5 py-0.5 text-xs">Undo possible : il sera retiré</span>
        <AdminRoute class="ml-auto">GET /lol/nuzlol/admin/runs/{{ doc.id }}</AdminRoute>
      </div>

      <UiSegmented
        v-model="tab"
        class="mb-5"
        :options="[{ value: 'run', label: 'Run' }, { value: 'champions', label: `Champions · ${champions.length}` }, { value: 'json', label: 'JSON' }]"
        aria-label="Partie de la run"
      />

      <div v-if="tab === 'run'" class="flex flex-col gap-5">
        <UiPanel as="div" class="flex flex-col gap-4 p-5">
          <h2 class="m-0 type-title text-ink">État</h2>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <label :class="LABEL">Statut
              <select v-model="draft.status" :class="[FIELD, 'cursor-pointer']">
                <option v-for="(label, value) in NUZLOL_RUN_STATUS_LABELS" :key="value" :value="value">{{ label }}</option>
              </select>
            </label>
            <label v-for="counter in COUNTERS" :key="counter.key" :class="LABEL">{{ counter.label }}
              <input :value="draft[counter.key]" type="number" min="0" :class="[FIELD, 'fig']" @change="draft[counter.key] = num($event)">
            </label>
          </div>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <UiSwitch :model-value="draft.won ?? false" label="Gagnée (Challenger atteint)" @update:model-value="draft.won = $event" />
          </div>
        </UiPanel>

        <UiPanel as="div" class="flex flex-col gap-4 p-5">
          <h2 class="m-0 type-title text-ink">{{ doc.mode === 'normal' ? 'MMR simulé' : 'Rang' }}</h2>
          <div v-if="doc.mode === 'normal'" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label :class="LABEL">MMR (LP absolus)
              <input :value="draft.mmr ?? ''" type="number" :class="[FIELD, 'fig']" @change="draft.mmr = ($event.target as HTMLInputElement).value === '' ? null : num($event)">
            </label>
          </div>
          <div v-else class="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
            <label :class="LABEL">Palier
              <select :value="draft.rank?.tier ?? ''" :class="[FIELD, 'cursor-pointer']" @change="(($event.target as HTMLSelectElement).value ? setRank({ tier: ($event.target as HTMLSelectElement).value }) : setRank(null))">
                <option value="">Aucun rang</option>
                <option v-for="tier in TIER_ORDER" :key="tier" :value="tier">{{ tier.charAt(0) + tier.slice(1).toLowerCase() }}</option>
              </select>
            </label>
            <label :class="LABEL">Division
              <select :value="draft.rank?.division ?? ''" :disabled="!draft.rank" :class="[FIELD, 'cursor-pointer disabled:cursor-not-allowed disabled:opacity-45']" @change="setRank({ division: ($event.target as HTMLSelectElement).value })">
                <option v-for="d in DIVISIONS" :key="d" :value="d">{{ d }}</option>
              </select>
            </label>
            <label :class="LABEL">LP
              <input :value="draft.rank?.lp ?? ''" :disabled="!draft.rank" type="number" min="0" :class="[FIELD, 'fig disabled:cursor-not-allowed disabled:opacity-45']" @change="setRank({ lp: num($event) })">
            </label>
          </div>
        </UiPanel>

        <UiPanel as="div" class="flex flex-col gap-4 p-5">
          <h2 class="m-0 type-title text-ink">Inventaire de la boutique</h2>
          <p v-if="!inventoryKeys.length" class="m-0 type-body text-ink-2">Aucun objet de boutique connu (la méta NuzLoL n’a pas pu être lue).</p>
          <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <label v-for="id in inventoryKeys" :key="id" :class="LABEL">{{ shopName(id) }}
              <input :value="draft.inventory[id] ?? 0" type="number" min="0" :class="[FIELD, 'fig']" @change="setInventory(id, num($event))">
            </label>
          </div>
        </UiPanel>
      </div>

      <div v-else-if="tab === 'champions'" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-3 text-sm text-ink-2">
          <span>Équipe <b class="fig text-ink">{{ teamCount }}/{{ draft.rules.teamSize }}</b> · PC <b class="fig text-ink">{{ draft.pc.length }}</b></span>
          <span v-if="teamCount > draft.rules.teamSize" class="font-semibold text-loss-ink">L’équipe dépasse ses places : l’API refusera.</span>
          <span class="flex-1" />
          <select v-model="addKey" aria-label="Champion à ajouter" :class="[FIELD, 'cursor-pointer']">
            <option value="">Ajouter un champion…</option>
            <option v-for="c in metaChampions" :key="c.key" :value="c.key">{{ c.name }}</option>
          </select>
          <AdminButton variant="secondary" icon="lucide:plus" :disabled="!addKey" @click="addChampion">Ajouter au PC</AdminButton>
        </div>
        <p v-if="!champions.length" class="m-0 rounded-4 border border-dashed border-line-strong p-6 text-center type-body text-ink-2">Aucun champion dans cette run.</p>
        <AdminNuzlolChampionEditor
          v-for="c in champions"
          :key="c.uid"
          :champion="c"
          :place="placeOf(c.uid)"
          :version="meta?.version ?? ''"
          :rules="draft.rules"
          :trees="meta?.runes ?? []"
          :items="itemOptions"
          :keystones="keystoneOptions"
          :shard-rows="shardRows"
          :whole-page="(draft.version || 1) >= 2"
          :spells="spellOptions"
          @update:place="setPlace(c.uid, $event)"
          @remove="removeChampion(c.uid)"
        />
      </div>

      <UiPanel v-else as="div" class="flex flex-col gap-3 p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="m-0 type-title text-ink">Document complet</h2>
          <div class="flex gap-2">
            <AdminButton v-if="jsonText !== null" variant="secondary" size="sm" @click="jsonText = null; jsonError = null">Annuler le JSON</AdminButton>
            <AdminButton size="sm" :disabled="jsonText === null" @click="applyJson">Appliquer</AdminButton>
          </div>
        </div>
        <p class="m-0 text-[13px] text-ink-2">Tout ce que les formulaires ne couvrent pas : roues, œufs, games, journal, règles, évolutions. « Appliquer » reporte le JSON dans les formulaires ; rien n’est envoyé avant l’enregistrement.</p>
        <textarea
          v-model="jsonShown"
          spellcheck="false"
          aria-label="Document JSON de la run"
          class="min-h-[480px] w-full resize-y rounded-3 border border-line-strong bg-sunken p-3 font-mono text-[12px] leading-relaxed text-ink"
        />
        <AdminResult v-if="jsonError" tone="error">{{ jsonError }}</AdminResult>
      </UiPanel>

      <div class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 shadow-float backdrop-blur-[12px]">
        <div class="mx-auto flex max-w-[1280px] flex-wrap items-center gap-3 px-4 py-3 md:px-6 rail:px-8">
          <details v-if="dirty" class="relative min-w-0">
            <summary class="cursor-pointer text-sm font-semibold text-ink">{{ changes.length >= 200 ? '200+' : changes.length }} modification{{ changes.length > 1 ? 's' : '' }}</summary>
            <ul class="absolute bottom-8 left-0 m-0 max-h-[260px] w-[min(420px,80vw)] list-none overflow-auto rounded-3 border border-line bg-surface p-3 font-mono text-[11px] text-ink-2 shadow-float">
              <li v-for="change in changes" :key="change" class="truncate py-0.5">{{ change }}</li>
            </ul>
          </details>
          <span v-else class="text-sm text-ink-2">Aucune modification</span>
          <input
            v-model="reason"
            maxlength="200"
            placeholder="Raison (écrite dans le journal de la run)"
            aria-label="Raison de la modification"
            :class="[FIELD, 'min-w-[180px] flex-1']"
          >
          <AdminButton variant="secondary" :disabled="!dirty || saving" @click="reset">Annuler</AdminButton>
          <AdminButton icon="lucide:save" :busy="saving" :disabled="!dirty" @click="save">Enregistrer</AdminButton>
          <AdminRoute class="basis-full">PUT /lol/nuzlol/admin/runs/{{ doc.id }}</AdminRoute>
          <AdminResult v-if="saveError" tone="error" class="basis-full">
            {{ saveError.text }}
            <button v-if="saveError.stale" type="button" class="ml-2 cursor-pointer border-0 bg-transparent p-0 font-semibold underline" @click="reset(); load()">Relire la run (vos modifications seront perdues)</button>
          </AdminResult>
        </div>
      </div>
    </template>
  </section>
</template>
