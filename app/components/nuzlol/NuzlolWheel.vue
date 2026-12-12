<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { nuzlolSplashArt } from '~/utils/lol-nuzlol'
import type { LoLNuzlolSkinDto, LoLNuzlolWheel, LoLNuzlolWheelCandidate } from '~/lib/types'
import NuzlolCaseStrip from './NuzlolCaseStrip.vue'
import type { NuzlolStripTile } from './NuzlolCaseStrip.vue'
import NuzlolKit from './NuzlolKit.vue'
import NuzlolOwnedNote from './NuzlolOwnedNote.vue'
import NuzlolOwnedTag from './NuzlolOwnedTag.vue'

/**
 * A capture wheel. The API draws the winner; the strip only rolls to it, case-opening style, then the
 * champion is revealed with its voice line, its skin and its imposed build. The strip shows the
 * candidates and the skins the player owns of them. Under reduced motion the strip lands at once.
 * The champion drawn, and each possible one, say whether the account owns it in League (`leagueOwned`).
 */
const props = withDefaults(defineProps<{
  wheel: LoLNuzlolWheel
  ownedKeys: string[]
  canEdit: boolean
  rerolls: number
  busy?: boolean
  /** Skins the player owns, by champion key (base skins left out). */
  skins?: Record<string, LoLNuzlolSkinDto[]>
  /** Keys of the champions the account owns in League: null while unknown, undefined from an API that does not tell. */
  leagueOwned?: string[] | null
  /** The run owner's nickname, named in the tooltips of a run read by someone else. */
  owner?: string | null
}>(), {
  busy: false,
  skins: () => ({}),
  leagueOwned: undefined,
  owner: null,
})

const emit = defineEmits<{
  spin: [reroll: boolean]
  confirm: [nickname: string]
}>()

const store = useNuzlolStore()
const voice = useNuzlolVoice()

const revealed = ref(props.wheel.status === 'spun')
const nickname = ref('')
const spinKey = ref<string | null>(null)

const version = computed(() => store.meta?.version ?? '')
const owned = computed(() => new Set(props.ownedKeys))
const eligible = computed(() => props.wheel.candidates.filter(c => !owned.value.has(c.key)))
const winner = computed(() => (props.wheel.winner != null ? props.wheel.candidates[props.wheel.winner] ?? null : null))
const result = computed(() => props.wheel.result)
const winnerTile = computed<NuzlolStripTile | null>(() => {
  const w = winner.value
  if (!w || props.wheel.status !== 'spun') return null
  const r = result.value
  return { key: w.key, id: w.id, name: w.name, skinNum: r && !r.skinPending ? r.skinNum : 0, skinName: r?.skinName }
})

const league = computed(() => (props.leagueOwned ? new Set(props.leagueOwned) : null))
const ownsInLeague = (key: string): boolean | null | undefined => {
  if (props.leagueOwned === undefined) return undefined
  return league.value ? league.value.has(key) : null
}
const ownedCount = computed(() => (league.value ? eligible.value.filter(c => league.value!.has(c.key)).length : null))

const iconOf = (c: LoLNuzlolWheelCandidate) => (version.value ? getChampionIconUrl(c.id, version.value) : '')

const stripTiles = computed<NuzlolStripTile[]>(() => {
  const champions = eligible.value.length ? eligible.value : props.wheel.candidates
  return champions.flatMap(c => [
    { key: c.key, id: c.id, name: c.name },
    ...(props.skins[c.key] ?? []).map(s => ({ key: c.key, id: c.id, name: c.name, skinNum: s.num, skinName: s.name })),
  ])
})

const landed = () => {
  revealed.value = true
  voice.play(winner.value?.key)
}

// A spin answered by the API (a first spin or a reroll) rolls the strip; a wheel already spun when
// the page opened is simply shown.
watch(() => [props.wheel.spunOn, props.wheel.rerolls] as const, (now, before) => {
  if (props.wheel.status === 'spun' && now[0] && (now[0] !== before[0] || now[1] !== before[1])) {
    revealed.value = false
    spinKey.value = `${now[0]}-${now[1]}`
  }
})

watch(() => props.wheel.status, (status) => {
  if (status === 'ready') revealed.value = false
})

const confirm = () => emit('confirm', nickname.value.trim())
</script>

<template>
  <section class="nz-panel flex flex-col gap-4 p-5">
    <header class="flex flex-wrap items-baseline justify-between gap-2">
      <div class="flex flex-col gap-1">
        <p class="nz-kicker m-0 text-nz-gold">Capture</p>
        <h3 class="nz-cond m-0 text-[28px]">Roue de capture · game {{ wheel.gameNo }}</h3>
      </div>
      <span class="nz-label text-nz-muted">
        {{ eligible.length }} champion{{ eligible.length > 1 ? 's' : '' }} possible{{ eligible.length > 1 ? 's' : '' }}<template v-if="ownedCount != null"> · <span class="text-nz-green">{{ ownedCount }} possédé{{ ownedCount > 1 ? 's' : '' }}</span></template>
      </span>
    </header>

    <NuzlolOwnedNote v-if="wheel.status === 'ready'" :owned-champions="leagueOwned" :can-edit="canEdit" />

    <NuzlolCaseStrip :candidates="stripTiles" :winner="winnerTile" :spin-key="spinKey" :duration="11000" @landed="landed" />

    <div v-if="wheel.status === 'ready'" class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 max-w-[70ch] text-[13.5px] text-nz-text-2">
        {{ wheel.kind === 'any'
          ? 'Game de capture gagnée : tous les champions jamais affrontés sont déjà dans la run, la roue tire parmi tous ceux que tu n’as pas.'
          : 'Game de capture gagnée : un champion jamais affronté et pas encore dans la run t’attend.' }}
      </p>
      <button v-if="canEdit" type="button" class="nz-btn nz-btn-lg" :disabled="busy || !eligible.length" :aria-busy="busy || undefined" @click="emit('spin', false)">
        <Icon name="lucide:rotate-cw" class="size-4" />
        Tourner la roue
      </button>
    </div>

    <div
      v-else-if="wheel.status === 'spun' && revealed && winner && result"
      class="nz-reveal relative min-h-[230px] overflow-hidden rounded-2 border bg-nz-deep"
      :class="result.shiny ? 'nz-shiny-frame' : 'border-nz-line-2'"
    >
      <div
        aria-hidden="true"
        data-photo
        class="nz-zoom absolute inset-0 bg-nz-panel bg-cover bg-[position:right_25%]"
        :style="{ backgroundImage: `url(${nuzlolSplashArt(winner.id, result.skinNum)})` }"
      />
      <span v-if="result.shiny" class="nz-holo absolute inset-0" aria-hidden="true" />
      <div aria-hidden="true" class="absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklch,var(--nz-deep)_92%,transparent),color-mix(in_oklch,var(--nz-deep)_40%,transparent)_60%,transparent)]" />
      <div class="relative flex max-w-[520px] flex-col gap-3 p-5 md:p-7">
        <div class="flex flex-wrap items-center gap-2">
          <span class="nz-kicker text-nz-gold">Capturé</span>
          <span v-if="result.shiny" class="nz-shiny-tag"><Icon name="lucide:sparkles" class="size-3" /> Shiny</span>
          <NuzlolOwnedTag :owned="ownsInLeague(winner.key)" :owner="owner" class="bg-nz-deep/80" />
        </div>
        <button type="button" class="w-fit cursor-pointer border-0 bg-transparent p-0 text-left" title="Réécouter" @click="voice.play(winner.key)">
          <span class="nz-cond block text-[clamp(44px,5vw,64px)] leading-[0.95] text-nz-text">{{ winner.name }}</span>
          <span class="mt-1 block text-[13px] text-nz-text-2">{{ winner.title }} · {{ result.skinPending ? 'skin tiré dès que le client LoL est lu' : result.skinName }}</span>
        </button>
        <NuzlolKit :kit="result.kit" :archetype="result.build" tone="night" />
        <form v-if="canEdit" class="mt-1 flex flex-wrap items-end gap-2" @submit.prevent="confirm">
          <label class="flex min-w-[180px] flex-1 flex-col gap-1">
            <span class="nz-label text-nz-gold">
              <Icon name="lucide:pencil" class="mr-1 size-3" aria-hidden="true" />Surnom (facultatif)
            </span>
            <input v-model="nickname" maxlength="24" class="nz-input h-9 bg-nz-deep/60">
          </label>
          <button type="submit" class="nz-btn nz-btn-sm" :disabled="busy" :aria-busy="busy || undefined">Le garder</button>
          <button v-if="rerolls > 0" type="button" class="nz-btn-ghost nz-btn-sm" :disabled="busy" @click="emit('spin', true)">
            Relancer ({{ rerolls }})
          </button>
        </form>
      </div>
    </div>

    <details v-if="wheel.status === 'ready'" class="group">
      <summary class="nz-link nz-label cursor-pointer text-[12.5px]">Voir les {{ eligible.length }} champions possibles</summary>
      <p v-if="ownedCount != null" class="m-0 mt-2 text-[12.5px] text-nz-muted">Grisés : ceux que {{ owner ? owner : 'tu' }} ne possède{{ owner ? '' : 's' }} pas dans LoL.</p>
      <ul class="m-0 mt-3 flex max-h-[260px] list-none flex-wrap gap-1 overflow-auto p-1">
        <li v-for="c in eligible" :key="c.key" class="relative">
          <img
            v-if="iconOf(c)"
            :src="iconOf(c)"
            :alt="ownsInLeague(c.key) === false ? `${c.name} (non possédé)` : c.name"
            :title="ownsInLeague(c.key) === false ? `${c.name} · non possédé` : ownsInLeague(c.key) ? `${c.name} · possédé` : c.name"
            class="size-[38px] rounded-1 border"
            :class="ownsInLeague(c.key) === false ? 'border-nz-amber/70 opacity-45 grayscale' : ownsInLeague(c.key) ? 'border-nz-green/70' : 'border-nz-line-2'"
            loading="lazy"
          >
          <Icon
            v-if="ownsInLeague(c.key) === false"
            name="lucide:ban"
            class="absolute right-0.5 bottom-0.5 size-3.5 rounded-full bg-nz-deep text-nz-amber"
            aria-hidden="true"
          />
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.nz-reveal {
  animation: nz-reveal var(--d-3) var(--ease-out) both;
}

@keyframes nz-reveal {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}

/* The art arrives overexposed and settles, like the standalone app's capture banner. */
.nz-zoom {
  animation: nz-zoom 1.2s ease-out both;
}

@keyframes nz-zoom {
  from { transform: scale(1.12); filter: brightness(2.2) saturate(0); }
}

</style>
