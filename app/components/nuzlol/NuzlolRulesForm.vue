<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import type { LoLNuzlolRules } from '~/lib/types'

/**
 * The run's rules. The API sanitises whatever it receives (bounds, queues from the mode), so the
 * form only offers the knobs and their ranges; it never decides a rule itself.
 */
const props = withDefaults(defineProps<{
  modelValue: LoLNuzlolRules
  disabled?: boolean
  normal?: boolean
}>(), {
  disabled: false,
  normal: false,
})

const emit = defineEmits<{
  'update:modelValue': [rules: LoLNuzlolRules]
}>()

const store = useNuzlolStore()

// The rules added on 2026-12-12 are optional (null on a run started before): offered with their neutral value.
type NumberKey = {
  [K in keyof LoLNuzlolRules]-?: LoLNuzlolRules[K] extends number ? K : never
}[keyof LoLNuzlolRules] | 'killDropStep' | 'eventChance' | 'doubleXpShare' | 'tradeEvery'
type BooleanKey = {
  [K in keyof LoLNuzlolRules]-?: LoLNuzlolRules[K] extends boolean ? K : never
}[keyof LoLNuzlolRules] | 'supportAssistDrops' | 'unownedHalfDecay'

interface NumberField { key: NumberKey, label: string, hint?: string, min: number, max: number, step?: number, suffix?: string }
interface Group { title: string, numbers: NumberField[], switches: { key: BooleanKey, label: string }[] }

// A Normale run counts points of a virtual MMR rank, not LP.
const unit = computed(() => (props.normal ? 'pts' : 'LP'))
const GROUPS = computed<Group[]>(() => [
  {
    title: 'Captures',
    numbers: [
      { key: 'placementGames', label: 'Games de placement', hint: `Chacune est une game de capture ; ensuite, un round aux ${unit.value}.`, min: 0, max: 30 },
      { key: 'roundEveryWins', label: 'Round toutes les … victoires', hint: 'Pendant le placement : le round de la dernière passe à la game suivante.', min: 1, max: 10 },
      { key: 'roundEveryLP', label: `Round tous les … ${unit.value}`, min: 10, max: 1000, step: 10, suffix: unit.value },
      { key: 'killDropChance', label: 'Chance de drop par kill', hint: 'Au 1er kill sur un champion dans la game.', min: 0, max: 100, step: 0.5, suffix: '%' },
      { key: 'killDropStep', label: 'Bonus par kill de plus sur lui', hint: 'Ajouté à chaque kill suivant sur le même champion (2 %, 3 %, 4 %…). 0 désactive.', min: 0, max: 100, step: 0.5, suffix: '%' },
      { key: 'shinyOdds', label: 'Shiny : 1 chance sur', hint: '0 désactive les shiny.', min: 0, max: 100000 },
    ],
    switches: [
      { key: 'firstGameIsCapture', label: 'La 1re game est une game de capture' },
      { key: 'dropOnDefeat', label: 'Les drops comptent même en défaite' },
      { key: 'supportAssistDrops', label: 'En support, les assists tentent aussi le drop' },
    ],
  },
  {
    title: 'Équipe et morts',
    numbers: [
      { key: 'teamSize', label: 'Places dans l’équipe', min: 1, max: 10 },
      { key: 'teamChangeEvery', label: 'Un changement d’équipe toutes les … games', hint: 'Victoires et défaites comptent.', min: 1, max: 50 },
      { key: 'maxLevel', label: 'Niveau maximum', hint: 'Il ouvre l’évolution.', min: 1, max: 10 },
      { key: 'maxEggs', label: 'Œufs en couveuse', min: 1, max: 6 },
      { key: 'eggCooldown', label: 'Parents d’œuf : attente en games', hint: 'Avant qu’un parent puisse donner un autre œuf.', min: 0, max: 50 },
      { key: 'tradeEvery', label: 'Un échange avec un autre joueur toutes les … games', hint: 'Compté pour chacune des deux runs.', min: 0, max: 50 },
    ],
    switches: [
      { key: 'defeatKills', label: 'Une défaite tue le champion joué' },
      { key: 'checkBuild', label: 'Vérifier le build imposé' },
      { key: 'streakBonus', label: 'Bonus de série de victoires' },
    ],
  },
  {
    title: 'Affinité',
    numbers: [
      { key: 'obedienceLimit', label: 'Affinité de repos', hint: 'À cette affinité, il se repose : impossible à jouer (la game ne compte pas), puis il revient un cran en dessous. 0 désactive.', min: 0, max: 30 },
      { key: 'restGames', label: 'Games de repos', hint: 'Games qui comptent sans lui avant son retour. 0 désactive.', min: 0, max: 10 },
      { key: 'affinityStart', label: 'Affinité de départ', min: 0, max: 10 },
      { key: 'affinityShiny', label: 'Affinité d’un shiny', min: 0, max: 10 },
      { key: 'neglectAfter', label: 'Triste après … games à 0 d’affinité', hint: '0 désactive.', min: 0, max: 50 },
      { key: 'leaveAfter', label: 'Part après … games à 0 d’affinité', hint: 'Compté dès qu’il est triste (6/10…). 0 désactive.', min: 0, max: 50 },
      { key: 'leaveChance', label: 'Chance qu’il parte au bout du compte', hint: '100 % : il part à coup sûr.', min: 0, max: 100, suffix: '%' },
    ],
    switches: [{ key: 'unownedHalfDecay', label: 'Un champion non possédé dans LoL perd son affinité deux fois moins vite' }],
  },
  {
    title: 'Boutique',
    numbers: [
      { key: 'winGold', label: 'Or par victoire', min: 0, max: 5000 },
      { key: 'lossGold', label: 'Or par défaite', min: 0, max: 5000 },
      { key: 'killGold', label: 'Or par kill', min: 0, max: 1000 },
      { key: 'mvpGold', label: 'Or bonus pour le MVP', min: 0, max: 1000 },
      { key: 'eventChance', label: 'Games avec un événement', hint: 'Hors capture : un double XP ou un objectif payé en or. 0 désactive.', min: 0, max: 100, suffix: '%' },
      { key: 'doubleXpShare', label: 'Part de double XP parmi ces événements', hint: 'Les autres sont des objectifs.', min: 0, max: 100, suffix: '%' },
    ],
    switches: [{ key: 'shopEnabled', label: 'Boutique activée' }],
  },
])

const CAPTURE_LOSS = [
  { value: 'lost', label: 'La capture est perdue' },
  { value: 'retry', label: 'La prochaine game rejoue la capture' },
]
const BUILD_PENALTY = [
  { value: 'noReward', label: 'Pas de récompense' },
  { value: 'none', label: 'Simple avertissement' },
]
const NORMAL_POINTS = [
  { value: 'mmr', label: 'MMR estimé' },
  { value: 'flat', label: '±15 par game' },
]

const rules = computed(() => props.modelValue)
const shopItems = computed(() => store.meta?.shopItems ?? [])

const set = <K extends keyof LoLNuzlolRules>(key: K, value: LoLNuzlolRules[K]) => {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

const setNumber = (field: NumberField, raw: string) => {
  const value = Number(raw)
  if (!Number.isFinite(value)) return
  set(field.key, Math.min(field.max, Math.max(field.min, value)))
}

/** "10, 20, 50" → [10, 20, 50]; empty → [] (no chance before the end of the count, unlike `null`: rules from before). */
const leaveChancesText = computed(() => (rules.value.leaveChances ?? []).join(', '))
const setLeaveChances = (raw: string) => {
  const values = raw.split(/[\s,;]+/).filter(Boolean).map(Number)
  if (values.some(v => !Number.isFinite(v))) return
  set('leaveChances', values.slice(0, 10).map(v => Math.min(100, Math.max(0, Math.round(v)))))
}

const setPrice = (id: string, raw: string) => {
  const value = Number(raw)
  if (!Number.isFinite(value)) return
  emit('update:modelValue', { ...props.modelValue, prices: { ...props.modelValue.prices, [id]: Math.max(0, Math.round(value)) } })
}
</script>

<template>
  <fieldset :disabled="disabled" class="m-0 grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,330px),1fr))] items-start gap-3.5 border-0 p-0 disabled:opacity-80">
    <section v-for="group in GROUPS" :key="group.title" class="nz-panel flex flex-col gap-3 px-4 pt-3 pb-4">
      <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-gold">{{ group.title }}</h3>
      <div class="flex flex-col gap-2.5">
        <label v-for="field in group.numbers" :key="field.key" class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">{{ field.label }}</span>
          <span class="relative">
            <input
              type="number"
              :min="field.min"
              :max="field.max"
              :step="field.step ?? 1"
              :value="rules[field.key] ?? 0"
              class="nz-input h-9 w-full"
              :class="field.suffix ? 'pr-10' : ''"
              @change="setNumber(field, ($event.target as HTMLInputElement).value)"
            >
            <span v-if="field.suffix" class="nz-label pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-nz-muted">{{ field.suffix }}</span>
          </span>
          <span v-if="field.hint" class="text-[12px] text-nz-muted">{{ field.hint }}</span>
        </label>
        <label v-if="group.title === 'Affinité'" class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">Chances de départ avant la fin du compte</span>
          <input
            type="text"
            inputmode="numeric"
            :value="leaveChancesText"
            placeholder="10, 20, 50"
            class="nz-input h-9 w-full"
            @change="setLeaveChances(($event.target as HTMLInputElement).value)"
          >
          <span class="text-[12px] text-nz-muted">En %, une par game triste à partir de la suivante (la dernière vaut jusqu’au bout du compte). Vide : aucune.</span>
        </label>
      </div>
      <div v-if="group.switches.length" class="flex flex-col gap-2.5">
        <UiSwitch
          v-for="toggle in group.switches"
          :key="toggle.key"
          :model-value="rules[toggle.key] ?? false"
          :label="toggle.label"
          :disabled="disabled"
          @update:model-value="set(toggle.key, $event)"
        />
      </div>
    </section>

    <section class="nz-panel flex flex-col gap-3 px-4 pt-3 pb-4">
      <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-gold">Sanctions</h3>
      <div class="flex flex-col gap-2.5">
        <label class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">Game de capture perdue</span>
          <select :value="rules.captureLoss" class="nz-input h-9 cursor-pointer text-[13px]" @change="set('captureLoss', ($event.target as HTMLSelectElement).value as LoLNuzlolRules['captureLoss'])">
            <option v-for="o in CAPTURE_LOSS" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">Build non respecté</span>
          <select :value="rules.buildPenalty" class="nz-input h-9 cursor-pointer text-[13px]" @change="set('buildPenalty', ($event.target as HTMLSelectElement).value as LoLNuzlolRules['buildPenalty'])">
            <option v-for="o in BUILD_PENALTY" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label v-if="normal" class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">Points en normale</span>
          <select :value="rules.normalPoints" class="nz-input h-9 cursor-pointer text-[13px]" @change="set('normalPoints', ($event.target as HTMLSelectElement).value)">
            <option v-for="o in NORMAL_POINTS" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
      </div>
    </section>

    <section v-if="rules.shopEnabled && shopItems.length" class="nz-panel flex flex-col gap-3 px-4 pt-3 pb-4">
      <h3 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-gold">Prix de la boutique</h3>
      <div class="grid grid-cols-2 gap-2.5">
        <label v-for="item in shopItems" :key="item.id" class="flex flex-col gap-1">
          <span class="text-[12.5px] font-medium text-nz-text-2">{{ item.name }}</span>
          <input
            type="number"
            min="0"
            step="10"
            :value="rules.prices[item.id] ?? item.price"
            class="nz-input h-9"
            @change="setPrice(item.id, ($event.target as HTMLInputElement).value)"
          >
        </label>
      </div>
    </section>
  </fieldset>
</template>
