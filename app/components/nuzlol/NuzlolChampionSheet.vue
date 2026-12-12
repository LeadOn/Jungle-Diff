<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getItemIconUrl } from '~/utils/ddragon'
import {
  NUZLOL_HOW_LABELS,
  nuzlolDeathCause,
  nuzlolEggWait,
  nuzlolExtraSlots,
  nuzlolItemName,
  nuzlolLpUnit,
  nuzlolRestLabel,
  nuzlolRestLeft,
  nuzlolRiskRed,
  nuzlolRuneIcon,
  nuzlolSadCount,
  nuzlolSpellIcon,
  nuzlolSpellName,
  nuzlolSpellSlots,
  nuzlolWholeKit,
} from '~/utils/lol-nuzlol'
import { NUZLOL_ITEM_FILTERS, nuzlolItemOptions, nuzlolKeystoneOptions, nuzlolSpellOptions } from '~/utils/lol-nuzlol-picker'
import { nuzlolShardRows } from '~/utils/lol-nuzlol-runes'
import { formatDecimal } from '~/utils/number'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolRunDto, LoLNuzlolRunePage } from '~/lib/types'
import NuzlolKit from './NuzlolKit.vue'
import NuzlolModal from './NuzlolModal.vue'
import NuzlolPicker from './NuzlolPicker.vue'
import NuzlolRunePagePicker from './NuzlolRunePagePicker.vue'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * A champion's sheet: its record, its imposed build, the extra items and runes its levels unlock,
 * and what its owner may still decide. Every choice is final, as the rules say, and goes through the API.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  champion: LoLNuzlolChampion
  busy?: boolean
}>()

const emit = defineEmits<{
  close: []
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const store = useNuzlolStore()
const voice = useNuzlolVoice()

const c = computed(() => props.champion)
const run = computed(() => props.dto.run)
const playing = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const editable = computed(() => props.dto.canEdit && playing.value && c.value.status === 'alive')
const inTeam = computed(() => run.value.team.includes(c.value.uid))
const status = computed(() => props.dto.championStatus[c.value.uid])
const eggWait = computed(() => nuzlolEggWait(run.value, c.value))
const version = computed(() => store.meta?.version ?? '')

const nickname = ref(c.value.nickname)
watch(() => c.value.uid, () => { nickname.value = c.value.nickname })

const stats = computed(() => {
  const s = c.value.stats
  const kda = s.deaths ? ((s.kills + s.assists) / s.deaths).toFixed(1) : (s.kills + s.assists ? 'Parfait' : '—')
  return [
    { label: 'Games', value: String(s.games) },
    { label: 'Bilan', value: `${s.wins} V · ${s.losses} D` },
    { label: 'KDA', value: `${s.kills}/${s.deaths}/${s.assists}`, hint: kda },
    { label: 'CS', value: formatDecimal(s.cs) },
    { label: 'Dégâts', value: formatDecimal(s.damage) },
    { label: nuzlolLpUnit(run.value), value: `${s.lp > 0 ? '+' : ''}${s.lp}` },
  ]
})

const slots = computed(() => {
  const count = nuzlolExtraSlots(c.value.level)
  return Array.from({ length: count }, (_, i) => c.value.extraItems[i] ?? 0)
})
const itemName = (id: number) => nuzlolItemName(store.meta, id)

// Rules version 2 and later impose the whole kit: the whole rune page (so the level 2 change picks a whole page,
// never a keystone alone) and the summoner spells (on an older run an extra one would allow nothing: not offered).
const wholeKit = computed(() => nuzlolWholeKit(run.value))
// Extra summoner spells: one slot at levels 3, 5 and 8, on top of the two imposed.
const spellSlots = computed(() => (wholeKit.value
  ? Array.from({ length: nuzlolSpellSlots(c.value.level) }, (_, i) => c.value.extraSpells?.[i] ?? 0)
  : []))
const spellIcon = (id: number) => nuzlolSpellIcon(id, version.value)

const keystones = computed(() => (store.meta?.runes ?? []).flatMap(t => t.keystones.map(k => ({ ...k, tree: t.name }))))
const shardRows = computed(() => nuzlolShardRows(store.meta))
const pickPage = (page: LoLNuzlolRunePage) => {
  act('keystone', { keystone: page.keystone ?? undefined, page })
  picking.value = null
}
const runeOf = (id: number | null) => keystones.value.find(k => k.id === id) ?? null

const act = (action: LoLNuzlolAction, request: LoLNuzlolActionRequest = {}) => emit('act', action, { uid: c.value.uid, ...request })

// One picker open at a time, inline under what it fills. Every choice is final: the picker shows the
// detail first and fixes it on its own button.
type Picking = { kind: 'item' | 'spell', slot: number } | { kind: 'keystone' | 'extra-keystone' }
const picking = ref<Picking | null>(null)
watch(() => c.value.uid, () => { picking.value = null })
const openPicker = (next: Picking) => {
  picking.value = next
  void store.fetchCatalog()
}
const isPicking = (kind: Picking['kind'], slot?: number) => picking.value?.kind === kind && (slot == null || ('slot' in picking.value && picking.value.slot === slot))

const itemOptions = computed(() => nuzlolItemOptions(
  store.meta,
  store.catalog,
  new Set([...c.value.kit.items, ...(c.value.kit2?.items ?? []), ...c.value.extraItems].filter(id => id > 0)),
))
const spellOptions = computed(() => nuzlolSpellOptions(
  version.value,
  store.catalog,
  new Set([...(c.value.kit.spells ?? []), ...(c.value.kit2?.spells ?? []), ...(c.value.extraSpells ?? [])]),
))
const keystoneOptions = computed(() => {
  const taken = new Map<number, string>()
  if (picking.value?.kind === 'keystone') {
    if (c.value.kit.keystone) taken.set(c.value.kit.keystone, 'Sa rune actuelle')
  } else {
    for (const id of [c.value.kit.keystone, c.value.kit2?.keystone, c.value.extraKeystone]) if (id) taken.set(id, 'Déjà autorisée')
  }
  return nuzlolKeystoneOptions(store.meta, store.catalog, taken)
})
const pickerTitle = computed(() => {
  const p = picking.value
  if (!p) return ''
  if (p.kind === 'item') return `Objet en plus · case ${p.slot + 1}`
  if (p.kind === 'spell') return `Sort en plus · case ${p.slot + 1}`
  if (p.kind === 'keystone') return wholeKit.value ? 'Nouvelle page de runes (1 fois)' : 'Nouvelle rune majeure (1 fois)'
  return '2e rune majeure autorisée'
})

const pick = (id: number) => {
  const p = picking.value
  if (!p) return
  if (p.kind === 'item') act('extra-item', { slot: p.slot, itemId: id })
  else if (p.kind === 'spell') act('spell', { slot: p.slot, spellId: id })
  else if (p.kind === 'keystone') act('keystone', { keystone: id })
  else act('extra-keystone', { keystone: id })
  picking.value = null
}

const levelPerks = computed(() => Object.entries(store.meta?.levelPerks ?? {})
  .map(([level, text]) => ({ level: Number(level), text }))
  .sort((a, b) => a.level - b.level))

// Same as the engine's ObedienceLimitOf: 0 turns obedience off.
const affinityLimit = computed(() => Math.max(0, run.value.rules.obedienceLimit))

// Level 10: the evolution, a skin among the owned ones (or the base skin) and a second life.
const canEvolve = computed(() => editable.value && c.value.level >= run.value.rules.maxLevel && !c.value.preEvolution)
const evolveSkins = computed(() => [{ num: 0, name: 'Skin de base' }, ...(props.dto.ownedSkins?.[c.value.key] ?? [])])
const evolveSkin = ref(0)
watch(() => c.value.uid, () => { evolveSkin.value = 0 })


const rename = () => {
  if (nickname.value.trim() !== c.value.nickname) act('rename', { nickname: nickname.value.trim() })
}
</script>

<template>
  <NuzlolModal size="xl" @close="emit('close')">
    <template #default="{ titleId }">
      <!-- The standalone app's sheet: the art in a column, everything else beside it. -->
      <div class="md:grid md:grid-cols-[260px_minmax(0,1fr)]">
        <div class="border-b border-nz-line bg-nz-deep p-4 md:border-r md:border-b-0">
          <button type="button" class="mx-auto block w-[200px] cursor-pointer border-0 bg-transparent p-0 md:sticky md:top-4 md:w-full" title="Réécouter sa phrase" @click="voice.play(c.key)">
            <NuzlolPortrait :champion-id="c.championId" :skin-num="c.skinNum" :name="c.name" :sub="c.skinName" :shiny="c.shiny" :level="c.level" :status="c.status" :rest="nuzlolRestLeft(c)" size="lg" fluid />
            <span class="nz-label mt-2 flex items-center justify-center gap-1.5 text-nz-gold"><Icon name="lucide:volume-2" class="size-3.5" aria-hidden="true" />Réécouter</span>
          </button>
        </div>
        <div class="min-w-0">
          <div class="flex flex-col gap-5 p-5 md:p-6">
            <div class="flex min-w-0 flex-col gap-4">
              <div class="pr-10">
                <p class="nz-kicker m-0 text-nz-gold">{{ NUZLOL_HOW_LABELS[c.obtainedHow] }}{{ c.obtainedGame ? ` · game ${c.obtainedGame}` : '' }}</p>
                <h2 :id="titleId" class="nz-cond m-0 mt-1.5 text-[40px] text-nz-text">{{ c.nickname || c.name }}</h2>
                <p class="m-0 mt-1 text-[13px] text-nz-text-2 italic">{{ c.nickname ? `${c.name}, ` : '' }}{{ c.title }}</p>
              </div>

              <div class="flex flex-wrap gap-2">
                <span class="nz-chip border-nz-line-2 text-nz-text">{{ inTeam ? 'Équipe' : 'PC' }}</span>
                <span v-if="nuzlolRestLeft(c)" class="nz-chip border-nz-amber/60 text-nz-amber" title="Affinité au maximum : il ne peut pas être joué, une game avec lui ne compte pas"><Icon name="lucide:lock" class="size-3" aria-hidden="true" />Au repos · encore {{ nuzlolRestLabel(c) }}</span>
                <span v-if="c.preEvolution" class="nz-chip border-nz-gold/50 text-nz-gold-2">Évolué · 2e vie</span>
                <span v-if="c.sad" class="nz-chip border-nz-red bg-nz-red/15 text-nz-red-ink">Triste{{ nuzlolSadCount(run, c) ? ` ${nuzlolSadCount(run, c)}` : '' }}</span>
                <span v-if="c.revived" class="nz-chip border-nz-line-2 text-nz-text-2">Ramené {{ c.revived }}×</span>
                <span v-if="eggWait" class="nz-chip border-nz-line-2 text-nz-text-2">Parent d’œuf · encore {{ eggWait }} game{{ eggWait > 1 ? 's' : '' }}</span>
              </div>

              <div v-if="c.status === 'alive' && affinityLimit > 0" class="flex flex-col gap-1">
                <div class="flex items-baseline justify-between text-[12.5px]">
                  <span class="nz-label text-nz-muted">Affinité</span>
                  <span class="nz-label text-nz-heart">{{ c.affinity }} / {{ affinityLimit }}{{ c.idle ? ` · ${c.idle} game${c.idle > 1 ? 's' : ''} sans jouer` : '' }}</span>
                </div>
                <div class="h-2 overflow-hidden rounded-full border border-nz-line bg-nz-bg-2">
                  <div class="h-full rounded-full bg-gradient-to-r from-nz-heart/60 to-nz-heart transition-[width] duration-200 ease-out" :style="{ width: `${Math.min(100, (c.affinity / affinityLimit) * 100)}%` }" />
                </div>
                <ul v-if="status?.risks.length" class="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                  <li v-for="risk in status.risks" :key="risk.kind" class="rounded-1 border px-3 py-2 text-[12.5px] text-nz-text-2" :class="nuzlolRiskRed(risk) ? 'border-nz-red/50 bg-nz-red/10' : 'border-nz-amber/40 bg-nz-amber/8'">
                    <b class="nz-label text-[12px]" :class="nuzlolRiskRed(risk) ? 'text-nz-red-ink' : 'text-nz-amber'">{{ risk.short }}</b> — {{ risk.reason }} {{ risk.fix }}
                  </li>
                </ul>
              </div>

              <p v-else-if="c.status !== 'alive'" class="m-0 rounded-1 border border-nz-red/30 bg-nz-red/8 px-3 py-2.5 text-[13px] text-nz-red-ink">
                {{ c.status === 'dead' ? 'Tombé au combat' : 'Parti' }}{{ c.deathGame ? ` à la game ${c.deathGame}` : '' }}{{ c.deathAgainst ? `, face à ${c.deathAgainst.name}` : '' }}{{ c.deathKda ? ` (${c.deathKda})` : '' }}.
                {{ nuzlolDeathCause(c.deathCause) }}
              </p>

              <dl class="m-0 grid grid-cols-3 gap-2">
                <div v-for="s in stats" :key="s.label" class="flex flex-col gap-1 rounded-[5px] border border-nz-line bg-nz-bg-2 px-3 py-2.5">
                  <dt class="nz-label text-[10.5px] text-nz-muted">{{ s.label }}</dt>
                  <dd class="nz-num m-0 text-[22px] text-nz-text" :title="s.hint">{{ s.value }}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div class="flex flex-col gap-5 border-t border-nz-line px-5 py-5 md:px-6">
            <section class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Build imposé</h3>
              <NuzlolKit :kit="c.kit" :archetype="c.build" />
              <div v-if="c.kit2" class="mt-1 flex flex-col gap-1">
                <span class="nz-label text-nz-gold">2e build</span>
                <NuzlolKit :kit="c.kit2" />
              </div>
              <p v-if="c.pendingRecord" class="m-0 text-[12.5px] text-nz-gold-2">
                Ta prochaine game avec {{ c.nickname || c.name }} fixe son {{ c.pendingRecord === 'second' ? '2e build (objets et rune de cette game)' : 'nouveau build : ses 6 objets, sans toucher aux runes ni aux objets en plus' }}.
              </p>
            </section>

            <section v-if="slots.length && !c.shiny" class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Objets en plus <span class="text-nz-text">· {{ slots.filter(Boolean).length }}/{{ slots.length }}</span></h3>
              <p class="m-0 text-[12.5px] text-nz-muted">Un par niveau à partir du 2 : autorisé en plus du build, définitif une fois choisi.</p>
              <ul class="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
                <li v-for="(id, slot) in slots" :key="slot" class="flex items-center gap-2 rounded-1 border border-nz-line-2 bg-nz-bg-2 px-2.5 py-2">
                  <template v-if="id">
                    <img v-if="version" :src="getItemIconUrl(id, version)" :alt="itemName(id)" class="size-8 rounded-1 border border-nz-green/60">
                    <span class="min-w-0 truncate text-[13px] font-semibold text-nz-text">{{ itemName(id) }}</span>
                  </template>
                  <button
                    v-else-if="editable && !c.shiny"
                    type="button"
                    class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-[13px] text-nz-gold hover:text-nz-gold-2"
                    :aria-expanded="isPicking('item', slot)"
                    @click="isPicking('item', slot) ? (picking = null) : openPicker({ kind: 'item', slot })"
                  >
                    <span class="grid size-8 shrink-0 place-items-center rounded-1 border border-dashed" :class="isPicking('item', slot) ? 'border-nz-gold bg-nz-gold/10' : 'border-nz-line-2'"><Icon name="lucide:plus" class="size-4" aria-hidden="true" /></span>
                    Choisir un objet fini
                  </button>
                  <span v-else class="nz-label text-nz-faint">Case {{ slot + 1 }} libre</span>
                </li>
              </ul>
              <NuzlolPicker
                v-if="picking?.kind === 'item'"
                :key="pickerTitle"
                :title="pickerTitle"
                :options="itemOptions"
                :filters="NUZLOL_ITEM_FILTERS"
                confirm-label="Fixer cet objet"
                :busy="busy"
                @pick="pick"
                @close="picking = null"
              />
            </section>

            <section v-if="spellSlots.length && !c.shiny" class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Sorts en plus <span class="text-nz-text">· {{ spellSlots.filter(Boolean).length }}/{{ spellSlots.length }}</span></h3>
              <p class="m-0 text-[12.5px] text-nz-muted">Un aux niveaux 3, 5 et 8 : autorisé en plus des deux sorts imposés, définitif une fois choisi.</p>
              <ul class="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
                <li v-for="(id, slot) in spellSlots" :key="slot" class="flex items-center gap-2 rounded-1 border border-nz-line-2 bg-nz-bg-2 px-2.5 py-2">
                  <template v-if="id">
                    <img v-if="spellIcon(id)" :src="spellIcon(id)" :alt="nuzlolSpellName(id)" class="size-8 rounded-1 border border-nz-green/60">
                    <span class="min-w-0 truncate text-[13px] font-semibold text-nz-text">{{ nuzlolSpellName(id) }}</span>
                  </template>
                  <button
                    v-else-if="editable"
                    type="button"
                    class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-[13px] text-nz-gold hover:text-nz-gold-2"
                    :aria-expanded="isPicking('spell', slot)"
                    @click="isPicking('spell', slot) ? (picking = null) : openPicker({ kind: 'spell', slot })"
                  >
                    <span class="grid size-8 shrink-0 place-items-center rounded-1 border border-dashed" :class="isPicking('spell', slot) ? 'border-nz-gold bg-nz-gold/10' : 'border-nz-line-2'"><Icon name="lucide:plus" class="size-4" aria-hidden="true" /></span>
                    Choisir un sort
                  </button>
                  <span v-else class="nz-label text-nz-faint">Case {{ slot + 1 }} libre</span>
                </li>
              </ul>
              <NuzlolPicker
                v-if="picking?.kind === 'spell'"
                :key="pickerTitle"
                :title="pickerTitle"
                :options="spellOptions"
                confirm-label="Fixer ce sort"
                :busy="busy"
                @pick="pick"
                @close="picking = null"
              />
            </section>

            <section v-if="c.level >= 2" class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Runes</h3>
              <div class="flex flex-wrap items-center gap-3 text-[13px] text-nz-text-2">
                <span v-if="runeOf(c.kit.keystone)" class="inline-flex items-center gap-1.5">
                  <img :src="nuzlolRuneIcon(runeOf(c.kit.keystone)?.icon)" alt="" class="size-[30px] rounded-full border border-nz-gold/60 bg-nz-deep p-0.5">
                  {{ runeOf(c.kit.keystone)?.name }}
                </span>
                <span v-if="c.extraKeystone && runeOf(c.extraKeystone)" class="inline-flex items-center gap-1.5">
                  + <img :src="nuzlolRuneIcon(runeOf(c.extraKeystone)?.icon)" alt="" class="size-[30px] rounded-full border border-nz-gold/60 bg-nz-deep p-0.5">
                  {{ runeOf(c.extraKeystone)?.name }}
                </span>
              </div>
              <div v-if="editable && !c.shiny" class="flex flex-wrap gap-2">
                <button
                  v-if="!c.perksUsed.runes"
                  type="button"
                  class="nz-btn-ghost nz-btn-sm"
                  :class="isPicking('keystone') ? '!border-nz-gold !text-nz-gold' : ''"
                  :aria-expanded="isPicking('keystone')"
                  @click="isPicking('keystone') ? (picking = null) : openPicker({ kind: 'keystone' })"
                >
                  <Icon name="lucide:refresh-cw" class="size-3.5" aria-hidden="true" />{{ wholeKit ? 'Changer de page de runes (1 fois)' : 'Changer de rune majeure (1 fois)' }}
                </button>
                <button
                  v-if="c.level >= 3 && !c.extraKeystone"
                  type="button"
                  class="nz-btn-ghost nz-btn-sm"
                  :class="isPicking('extra-keystone') ? '!border-nz-gold !text-nz-gold' : ''"
                  :aria-expanded="isPicking('extra-keystone')"
                  @click="isPicking('extra-keystone') ? (picking = null) : openPicker({ kind: 'extra-keystone' })"
                >
                  <Icon name="lucide:plus" class="size-3.5" aria-hidden="true" />Autoriser une 2e rune majeure
                </button>
              </div>
              <NuzlolRunePagePicker
                v-if="picking?.kind === 'keystone' && wholeKit"
                :title="pickerTitle"
                :trees="store.meta?.runes ?? []"
                :shard-rows="shardRows"
                :initial="c.kit.page"
                confirm-label="Changer pour cette page"
                :busy="busy"
                @pick="pickPage"
                @close="picking = null"
              />
              <NuzlolPicker
                v-else-if="picking?.kind === 'keystone' || picking?.kind === 'extra-keystone'"
                :key="pickerTitle"
                :title="pickerTitle"
                :options="keystoneOptions"
                :confirm-label="picking.kind === 'keystone' ? 'Changer pour cette rune' : 'Autoriser cette rune'"
                round
                :busy="busy"
                @pick="pick"
                @close="picking = null"
              />
            </section>

            <section v-if="editable && !c.shiny && (c.level >= 5)" class="flex flex-wrap gap-2">
              <button v-if="!c.perksUsed.build" type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="act('build-perk', { perk: 'build' })">Changer son build, pas ses runes (niv. 5)</button>
              <button v-if="c.level >= 8 && !c.perksUsed.second" type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="act('build-perk', { perk: 'second' })">Débloquer un 2e build (niv. 8)</button>
            </section>

            <section v-if="canEvolve" class="flex flex-col gap-3 rounded-2 border border-nz-gold bg-gradient-to-r from-nz-gold/10 to-transparent p-4 shadow-[0_0_24px_color-mix(in_oklch,var(--nz-gold)_15%,transparent)]">
              <div>
                <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Évolution</h3>
                <p class="m-0 mt-1 text-[13px] text-nz-text-2">
                  Choisis son skin parmi les tiens. Il gagne une 2e vie : à sa prochaine mort, il revient au niveau 1 tel qu’il était avant (skin, build, tout).
                </p>
              </div>
              <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 p-0" role="radiogroup" aria-label="Skin de l’évolution">
                <li v-for="skin in evolveSkins" :key="skin.num">
                  <button
                    type="button"
                    role="radio"
                    :aria-checked="evolveSkin === skin.num"
                    class="block w-full cursor-pointer border-0 bg-transparent p-0"
                    @click="evolveSkin = skin.num"
                  >
                    <NuzlolPortrait :champion-id="c.championId" :skin-num="skin.num" :name="skin.name" size="sm" fluid :selected="evolveSkin === skin.num" />
                  </button>
                </li>
              </ul>
              <p v-if="evolveSkins.length === 1" class="m-0 text-[12.5px] text-nz-muted">Aucun skin de lui connu dans ta collection : il évoluera avec son skin de base.</p>
              <button type="button" class="nz-btn nz-btn-sm w-fit" :disabled="busy" :aria-busy="busy || undefined" @click="act('evolve', { skin: evolveSkin })">Faire évoluer</button>
            </section>
            <p v-else-if="c.preEvolution" class="m-0 rounded-1 border border-nz-gold/35 bg-nz-gold/8 px-3 py-2.5 text-[13px] text-nz-gold-2">
              Évolué : à sa prochaine mort, il revient au niveau 1 avec {{ c.preEvolution.skinName }} et son build d’avant.
            </p>

            <section class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Paliers</h3>
              <ol class="m-0 grid list-none gap-1.5 p-0">
                <li
                  v-for="perk in levelPerks"
                  :key="perk.level"
                  class="grid grid-cols-[34px_minmax(0,1fr)] items-center gap-2.5 rounded-1 border px-2 py-1.5 text-[13px]"
                  :class="perk.level === c.level ? 'border-nz-gold bg-nz-gold/8 text-nz-text' : perk.level < c.level ? 'border-nz-green/30 text-nz-text-2' : 'border-nz-line text-nz-muted'"
                >
                  <span class="nz-num text-center text-[18px]" :class="perk.level === c.level ? 'text-nz-gold-2' : perk.level < c.level ? 'text-nz-green' : 'text-nz-faint'">{{ perk.level }}</span>
                  <span>{{ perk.text }}</span>
                </li>
              </ol>
              <p v-if="c.shiny" class="m-0 text-[12.5px] text-nz-shiny">Shiny : il joue ce qu’il veut, objets et runes libres.</p>
            </section>

            <p v-if="c.status === 'alive' && !inTeam" class="m-0 rounded-1 border border-nz-blue/30 bg-nz-blue/7 px-3 py-2 text-[12.5px] text-nz-blue">
              Au PC, il ne part jamais : son affinité retombe d’un point par game qui compte, jusqu’à 0.
            </p>

            <section v-if="editable" class="flex flex-wrap items-end gap-2 border-t border-nz-line pt-4">
              <!-- As in Pokémon: a nickname is given on arrival (in its reveal or popup) or on evolving; the sheet only offers the latter. -->
              <template v-if="c.renameOpen && c.preEvolution">
                <label class="flex min-w-[200px] flex-1 flex-col gap-1">
                  <span class="nz-label text-nz-gold">Nouveau surnom · une seule fois, à son évolution</span>
                  <input v-model="nickname" maxlength="24" class="nz-input h-9" @keydown.enter.prevent="rename">
                </label>
                <button type="button" class="nz-btn nz-btn-sm" :disabled="busy || nickname.trim() === c.nickname" @click="rename">Donner ce surnom</button>
              </template>
              <button type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="act('move', { to: inTeam ? 'pc' : 'team' })">
                {{ inTeam ? 'Ranger au PC' : 'Mettre dans l’équipe' }}
              </button>
            </section>
          </div>
        </div>
      </div>
    </template>
  </NuzlolModal>
</template>
