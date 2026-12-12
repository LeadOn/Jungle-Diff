<script setup lang="ts">
import { computed } from 'vue'
import type { LoLNuzlolChampion, LoLNuzlolChampionStatus, LoLNuzlolMetaRuneTreeDto, LoLNuzlolRules, LoLNuzlolRunePage } from '~/lib/types'
import { getChampionIconUrl } from '~/utils/ddragon'
import { STAT_SHARDS } from '~/utils/lol-loadout'
import { NUZLOL_ITEM_FILTERS } from '~/utils/lol-nuzlol-picker'
import type { NuzlolPickerOption } from '~/utils/lol-nuzlol-picker'
import { NUZLOL_CHAMPION_STATUS_LABELS, NUZLOL_PLACE_LABELS } from '~/utils/lol-nuzlol-admin'
import type { NuzlolPlace } from '~/utils/lol-nuzlol-admin'
import AdminPickerField from './AdminPickerField.vue'

/**
 * One champion of a run in the admin editor, folded to a line until opened: where it stands, its state
 * (each setting says what the engine does with it), then its kit (items, keystone, rune page, spells)
 * and what its levels added, picked from Data Dragon. Every field writes into the editor's copy of the
 * run; nothing is sent before the page saves.
 */
const champion = defineModel<LoLNuzlolChampion>('champion', { required: true })
const place = defineModel<NuzlolPlace>('place', { required: true })

const props = defineProps<{
  version: string
  rules: LoLNuzlolRules
  trees: LoLNuzlolMetaRuneTreeDto[]
  items: NuzlolPickerOption[]
  keystones: NuzlolPickerOption[]
  runes: NuzlolPickerOption[]
  spells: NuzlolPickerOption[]
}>()

const emit = defineEmits<{ remove: [] }>()

const FIELD = 'h-9 min-w-0 rounded-2 border border-line-strong bg-surface px-2.5 text-sm text-ink hover:border-ink-3'
const LABEL = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-ink'
const HINT = 'text-[12px] font-normal leading-snug text-ink-2'

const maxLevel = computed(() => props.rules.maxLevel)
/** The sadness rule in words, from the run's own rules (an older run keeps older values). */
const sadRule = computed(() => {
  const { neglectAfter, leaveAfter, leaveChances } = props.rules
  const chances = leaveChances?.length ? `il peut partir à chaque game (${leaveChances.join(', ')} %) et ` : 'il '
  return `Resté à 0 d’affinité ${neglectAfter} games de suite, ${chances}part à coup sûr après ${leaveAfter}. Décocher le console (le compteur « games sans être joué » compte aussi).`
})

const icon = computed(() => (props.version ? getChampionIconUrl(champion.value.championId, props.version) : ''))
const page = computed(() => champion.value.kit.page)

/** The rune page, created only when a field of it is changed: an untouched kit stays as read. */
const ensurePage = (): LoLNuzlolRunePage => {
  champion.value.kit.page ??= { keystone: champion.value.kit.keystone, primary: null, sub: null, perks: [], shards: [] }
  return champion.value.kit.page
}

const keystone = computed(() => (champion.value.kit.keystone != null ? [champion.value.kit.keystone] : []))
const setKeystone = (ids: number[]) => {
  const id = ids[0] ?? null
  champion.value.kit.keystone = id
  if (champion.value.kit.page) champion.value.kit.page.keystone = id
  // The keystone's tree is the page's main one.
  const tree = props.trees.find(t => t.keystones.some(k => k.id === id))
  if (tree && champion.value.kit.page) champion.value.kit.page.primary = tree.id
}

const extraKeystone = computed(() => (champion.value.extraKeystone != null ? [champion.value.extraKeystone] : []))

/** The three stat shards, one per row (offence, flex, defence), as the client lays them out. */
const SHARD_ROWS = ['Offensif', 'Flexible', 'Défensif']
const shardOptions = Object.entries(STAT_SHARDS).map(([id, name]) => ({ id: Number(id), name }))
const setShard = (row: number, event: Event) => {
  const value = Number((event.target as HTMLSelectElement).value)
  const shards = [...(page.value?.shards ?? [])]
  while (shards.length < 3) shards.push(0)
  shards[row] = value
  ensurePage().shards = shards.filter((x, i) => x > 0 || i < row)
}

/** A number field: an empty one reads as 0, never NaN. */
const num = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  return Number.isFinite(value) ? Math.trunc(value) : 0
}

const optionalId = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  return value ? Number(value) : null
}

const statusTone: Record<LoLNuzlolChampionStatus, string> = {
  alive: 'bg-neutral-soft text-ink',
  dead: 'bg-sunken text-ink-2',
  gone: 'bg-sunken text-ink-2',
}
</script>

<template>
  <details class="group rounded-4 border border-line bg-surface open:shadow-hair">
    <summary class="flex cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
      <img v-if="icon" :src="icon" alt="" class="size-9 shrink-0 rounded-2" loading="lazy">
      <span class="min-w-0 flex-1">
        <b class="block truncate text-sm font-semibold text-ink">{{ champion.nickname || champion.name }}</b>
        <span class="block truncate font-mono text-[11px] text-ink-2">{{ champion.uid }} · {{ champion.name }} · niv. {{ champion.level }} · affinité {{ champion.affinity }}</span>
      </span>
      <span class="inline-flex h-6 items-center rounded-1 px-2 text-xs font-semibold" :class="statusTone[champion.status]">{{ NUZLOL_CHAMPION_STATUS_LABELS[champion.status] }}</span>
      <span class="hidden h-6 items-center rounded-1 border border-line-strong px-2 text-xs font-semibold text-ink-2 sm:inline-flex">{{ NUZLOL_PLACE_LABELS[place] }}</span>
      <Icon name="lucide:chevron-down" class="size-4 shrink-0 text-ink-3 transition-transform duration-120 group-open:rotate-180" aria-hidden="true" />
    </summary>

    <div class="flex flex-col gap-6 border-t border-line px-3.5 pt-4 pb-4">
      <fieldset class="m-0 grid grid-cols-1 gap-x-3 gap-y-4 border-0 p-0 sm:grid-cols-2 lg:grid-cols-3">
        <legend class="mb-2 type-label text-ink-2">État</legend>
        <label :class="LABEL">Surnom
          <input v-model="champion.nickname" maxlength="24" :class="FIELD">
        </label>
        <label :class="LABEL">Place
          <select v-model="place" :class="[FIELD, 'cursor-pointer']">
            <option v-for="(label, value) in NUZLOL_PLACE_LABELS" :key="value" :value="value">{{ label }}</option>
          </select>
          <span :class="HINT">L’équipe se joue ; le PC attend un échange.</span>
        </label>
        <label :class="LABEL">Statut
          <select v-model="champion.status" :class="[FIELD, 'cursor-pointer']">
            <option v-for="(label, value) in NUZLOL_CHAMPION_STATUS_LABELS" :key="value" :value="value">{{ label }}</option>
          </select>
          <span :class="HINT">« Tombé » : perdu sur une défaite. « Parti » : il a quitté la run, triste.</span>
        </label>
        <label :class="LABEL">Niveau
          <input :value="champion.level" type="number" min="1" :max="maxLevel" :class="[FIELD, 'fig']" @change="champion.level = num($event)">
          <span :class="HINT">De 1 à {{ maxLevel }}. Le niveau 5 change le build, le {{ maxLevel }} ouvre l’évolution.</span>
        </label>
        <label :class="LABEL">Affinité
          <input :value="champion.affinity" type="number" min="0" :class="[FIELD, 'fig']" @change="champion.affinity = num($event)">
          <span :class="HINT">Monte quand il est joué, baisse quand il ne l’est pas. À {{ rules.obedienceLimit }} il se repose ; à 0 trop longtemps il devient triste.</span>
        </label>
        <label :class="LABEL">Repos restant
          <input :value="champion.restLeft ?? 0" type="number" min="0" :class="[FIELD, 'fig']" @change="champion.restLeft = num($event)">
          <span :class="HINT">Games pendant lesquelles il est bloqué (affiché verrouillé). 0 : jouable.</span>
        </label>
        <label :class="LABEL">Games sans être joué
          <input :value="champion.idle" type="number" min="0" :class="[FIELD, 'fig']" @change="champion.idle = num($event)">
          <span :class="HINT">Compteur de la tristesse : à 0 d’affinité, il devient triste après {{ rules.neglectAfter }} games de suite.</span>
        </label>
        <label :class="LABEL">Games au PC
          <input :value="champion.pcIdle" type="number" min="0" :class="[FIELD, 'fig']" @change="champion.pcIdle = num($event)">
          <span :class="HINT">Depuis combien de games il attend au PC.</span>
        </label>
        <label :class="LABEL">Skin
          <span class="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
            <input :value="champion.skinNum" type="number" min="0" aria-label="Numéro du skin" :class="[FIELD, 'fig']" @change="champion.skinNum = num($event)">
            <input v-model="champion.skinName" aria-label="Nom du skin" :class="FIELD">
          </span>
          <span :class="HINT">Numéro du skin chez Riot (0 : skin de base) et son nom.</span>
        </label>
      </fieldset>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <UiSwitch v-model="champion.sad" label="Triste" />
          <span :class="HINT">{{ sadRule }}</span>
        </div>
        <div class="flex flex-col gap-1">
          <UiSwitch v-model="champion.shiny" label="Shiny" />
          <span :class="HINT">La version rare, cadre rose : purement cosmétique.</span>
        </div>
        <div class="flex flex-col gap-1">
          <UiSwitch :model-value="champion.halfDecay ?? false" label="Demi-point d’affinité perdu" @update:model-value="champion.halfDecay = $event" />
          <span :class="HINT">Un champion non possédé dans LoL perd un point une game sur deux : coché, le prochain oubli lui coûte le point.</span>
        </div>
      </div>

      <fieldset class="m-0 flex flex-col gap-4 border-0 p-0">
        <legend class="mb-2 type-label text-ink-2">Build imposé</legend>
        <AdminPickerField v-model="champion.kit.items" label="Objets" :options="items" :filters="NUZLOL_ITEM_FILTERS" :max="6" hint="Les six objets à finir en game." />
        <div class="grid gap-4 lg:grid-cols-2">
          <AdminPickerField
            :model-value="champion.kit.spells ?? []"
            label="Sorts d’invocateur"
            :options="spells"
            :max="2"
            hint="Vides sur une run de version 1 (sorts libres)."
            @update:model-value="champion.kit.spells = $event"
          />
          <AdminPickerField :model-value="keystone" label="Rune principale" :options="keystones" :max="1" round @update:model-value="setKeystone" />
        </div>
      </fieldset>

      <fieldset class="m-0 flex flex-col gap-4 border-0 p-0">
        <legend class="mb-2 type-label text-ink-2">Page de runes</legend>
        <div class="grid grid-cols-2 gap-3">
          <label :class="LABEL">Arbre principal
            <select :value="page?.primary ?? ''" :class="[FIELD, 'cursor-pointer']" @change="ensurePage().primary = optionalId($event)">
              <option value="">—</option>
              <option v-for="t in trees" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
          </label>
          <label :class="LABEL">Arbre secondaire
            <select :value="page?.sub ?? ''" :class="[FIELD, 'cursor-pointer']" @change="ensurePage().sub = optionalId($event)">
              <option value="">—</option>
              <option v-for="t in trees" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
          </label>
        </div>
        <AdminPickerField
          :model-value="page?.perks ?? []"
          label="Runes"
          :options="runes"
          :max="6"
          round
          hint="Dans l’ordre du client : la rune principale, trois runes de l’arbre principal, puis deux du secondaire."
          @update:model-value="ensurePage().perks = $event"
        />
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label v-for="(row, i) in SHARD_ROWS" :key="row" :class="LABEL">Fragment {{ row.toLowerCase() }}
            <select :value="page?.shards[i] ?? ''" :class="[FIELD, 'cursor-pointer']" @change="setShard(i, $event)">
              <option value="">—</option>
              <option v-for="s in shardOptions" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset class="m-0 flex flex-col gap-4 border-0 p-0">
        <legend class="mb-2 type-label text-ink-2">Ajouts gagnés aux niveaux</legend>
        <AdminPickerField v-model="champion.extraItems" label="Objets en plus" :options="items" :filters="NUZLOL_ITEM_FILTERS" hint="Objets autorisés en plus du build." />
        <div class="grid gap-4 lg:grid-cols-2">
          <AdminPickerField
            :model-value="extraKeystone"
            label="Rune principale en plus"
            :options="keystones"
            :max="1"
            round
            hint="Une seconde rune principale autorisée."
            @update:model-value="champion.extraKeystone = $event[0] ?? null"
          />
          <AdminPickerField
            :model-value="champion.extraSpells ?? []"
            label="Sorts en plus"
            :options="spells"
            hint="Sorts autorisés en plus des deux imposés."
            @update:model-value="champion.extraSpells = $event"
          />
        </div>
      </fieldset>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <span class="text-[12px] text-ink-2">Le reste (évolution, statistiques, mort) se modifie dans l’onglet JSON.</span>
        <button
          type="button"
          class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-2 border border-line-strong bg-surface px-2.5 text-[13px] font-semibold text-loss-ink hover:border-loss hover:bg-loss-soft"
          @click="emit('remove')"
        >
          <Icon name="lucide:trash-2" class="size-3.5" aria-hidden="true" />Retirer de la run
        </button>
      </div>
    </div>
  </details>
</template>
