<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { nuzlolEggParents, nuzlolEggPreview, nuzlolEggWait, nuzlolRoleLabel, nuzlolShortName } from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolEgg, LoLNuzlolRunDto, LoLNuzlolShopItem } from '~/lib/types'
import NuzlolCaseStrip from './NuzlolCaseStrip.vue'
import type { NuzlolStripTile } from './NuzlolCaseStrip.vue'
import NuzlolEggCard from './NuzlolEggCard.vue'
import NuzlolModal from './NuzlolModal.vue'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * Laying a fusion egg. The player picks the parents the egg lets them pick (none, one or two); the API
 * draws the others among the run's available champions, and the strip rolls to its draw, one parent
 * at a time. Then the egg is shown: what may hatch and the goals that hatch it.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  item: LoLNuzlolShopItem
  /** The price the run's rules set. */
  price: number
  busy?: boolean
}>()

const emit = defineEmits<{
  close: []
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const store = useNuzlolStore()
const voice = useNuzlolVoice()

type Phase = 'choose' | 'draw' | 'reveal'
const phase = ref<Phase>('choose')
const chosen = ref<string[]>([])
const egg = ref<LoLNuzlolEgg | null>(null)
const drawTiles = ref<NuzlolStripTile[]>([])
const spinKeys = ref<(string | null)[]>([null, null])
let eggsBefore: Set<string> | null = null
let timer: ReturnType<typeof setTimeout> | null = null

const run = computed(() => props.dto.run)
const alive = computed(() => run.value.champions.filter(c => c.status === 'alive'))
const available = computed(() => nuzlolEggParents(run.value))
const coupons = computed(() => run.value.inventory[props.item.id] ?? 0)
const affordable = computed(() => coupons.value > 0 || run.value.gold >= props.price)
const needed = computed(() => props.item.chosenParents)
const metaOf = (key: string) => store.meta?.champions.find(c => c.key === key)
const traitsOf = (key: string) => {
  const meta = metaOf(key)
  return [nuzlolRoleLabel(meta?.role), meta?.regionName].filter(Boolean).join(' · ')
}

/** The run's living champions, with what the grid says under each. */
const rows = computed(() => alive.value.map((c) => {
  const wait = nuzlolEggWait(run.value, c)
  return {
    champion: c,
    wait,
    note: wait ? `Encore ${wait} game${wait > 1 ? 's' : ''}` : traitsOf(c.key) || '—',
  }
}))

const canLay = computed(() => available.value.length >= 2 && chosen.value.length === needed.value && affordable.value)
const preview = computed(() => {
  if (!store.meta || chosen.value.length === 0) return null
  const keys = chosen.value.map(uid => run.value.champions.find(c => c.uid === uid)?.key).filter((k): k is string => !!k)
  return nuzlolEggPreview(store.meta.champions, run.value, keys)
})
const previewLabel = computed(() => {
  const p = preview.value
  if (!p) return ''
  return [...p.roles.map(nuzlolRoleLabel), ...p.regionNames].join(' · ')
})
const version = computed(() => store.meta?.version ?? '')

const toggle = (uid: string) => {
  if (chosen.value.includes(uid)) {
    chosen.value = chosen.value.filter(u => u !== uid)
  } else if (needed.value === 1) {
    chosen.value = [uid]
  } else if (chosen.value.length < needed.value) {
    chosen.value = [...chosen.value, uid]
  }
}

const lay = () => {
  if (!canLay.value) return
  eggsBefore = new Set(run.value.eggs.map(e => e.id))
  drawTiles.value = available.value
    .filter(c => !chosen.value.includes(c.uid))
    .map(c => ({ key: c.key, id: c.championId, name: nuzlolShortName(c), skinNum: c.skinNum, skinName: c.skinName }))
  emit('act', 'buy', needed.value ? { item: props.item.id, parents: chosen.value } : { item: props.item.id })
}

const randomParents = computed(() => egg.value?.parents.filter(p => p.how === 'random') ?? [])
const tileOf = (index: number): NuzlolStripTile | null => {
  const parent = randomParents.value[index]
  const champion = parent ? run.value.champions.find(c => c.uid === parent.uid) : undefined
  return parent ? { key: parent.key, id: parent.championId, name: parent.name, skinNum: champion?.skinNum, skinName: champion?.skinName } : null
}

const later = (fn: () => void, ms: number) => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(fn, ms)
}

// The API answered with the run: the new egg is the one that was not there before.
watch(() => run.value.eggs, (eggs) => {
  if (!eggsBefore || egg.value) return
  const laid = eggs.find(e => !eggsBefore?.has(e.id))
  if (!laid) return
  egg.value = laid
  if (!randomParents.value.length) {
    phase.value = 'reveal'
    return
  }
  phase.value = 'draw'
  later(() => { spinKeys.value = [`${laid.id}-0`, null] }, 120)
})

const landed = (index: number) => {
  voice.play(randomParents.value[index]?.key)
  if (index + 1 < randomParents.value.length) {
    later(() => {
      spinKeys.value = [spinKeys.value[0] ?? null, `${egg.value?.id}-${index + 1}`]
    }, 700)
  } else {
    later(() => { phase.value = 'reveal' }, 900)
  }
}

/** Each parent with its place among the drawn ones (-1 for a chosen parent). */
const drawRows = computed(() => (egg.value?.parents ?? []).map(parent => ({
  parent,
  index: randomParents.value.findIndex(p => p.uid === parent.uid),
})))

const shownEgg = computed(() => (egg.value ? run.value.eggs.find(e => e.id === egg.value?.id) ?? egg.value : null))

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <NuzlolModal size="lg" @close="emit('close')">
    <template #default="{ titleId }">
      <div class="flex flex-col gap-5 p-5 md:p-6">
        <header class="flex flex-col gap-1 pr-10">
          <p class="nz-kicker m-0 text-nz-gold">Couveuse</p>
          <h2 :id="titleId" class="nz-title m-0 text-[36px]">{{ item.name }}</h2>
          <p class="m-0 text-[14px] text-nz-text-2">{{ item.description }}</p>
          <p class="m-0 text-[12.5px] text-nz-muted">
            Deux défis liés aux parents pour l’éclore. Les parents ne pourront plus donner d’œuf pendant {{ run.rules.eggCooldown }} games.
          </p>
        </header>

        <template v-if="phase === 'choose'">
          <p v-if="available.length < 2" class="m-0 rounded-1 border border-nz-amber/40 bg-nz-amber/7 px-3 py-2.5 text-[13px] text-nz-amber">
            Il faut deux champions en vie qui n’ont pas été parents d’un œuf depuis {{ run.rules.eggCooldown }} games.
          </p>

          <section class="flex flex-col gap-2">
            <h3 class="nz-label m-0 text-[13px] text-nz-muted">
              <template v-if="needed === 0">Tes champions dans le tirage</template>
              <template v-else-if="needed === 1">Choisis un parent</template>
              <template v-else>Choisis les deux parents</template>
              <span v-if="needed" class="ml-1.5 text-nz-gold">{{ chosen.length }}/{{ needed }}</span>
            </h3>
            <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2.5 p-0">
              <li v-for="{ champion: c, wait, note } in rows" :key="c.uid" class="flex flex-col gap-1">
                <!-- Nothing to choose: the portraits only show who is in the draw. -->
                <button
                  v-if="needed"
                  type="button"
                  class="block w-full cursor-pointer border-0 bg-transparent p-0 text-left disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="wait > 0"
                  :aria-pressed="chosen.includes(c.uid)"
                  @click="toggle(c.uid)"
                >
                  <NuzlolPortrait :champion-id="c.championId" :skin-num="c.skinNum" :name="nuzlolShortName(c)" :shiny="c.shiny" :level="c.level" size="sm" :selected="chosen.includes(c.uid)" fluid />
                </button>
                <NuzlolPortrait v-else :champion-id="c.championId" :skin-num="c.skinNum" :name="nuzlolShortName(c)" :shiny="c.shiny" :level="c.level" size="sm" fluid />
                <span class="nz-label truncate text-[10px] text-nz-muted">{{ note }}</span>
              </li>
            </ul>
          </section>

          <section v-if="preview" class="flex flex-col gap-2 rounded-1 border border-nz-line-2 bg-nz-bg-2 p-3">
            <p class="m-0 text-[13px] text-nz-text-2">
              <template v-if="needed === 2 && chosen.length === 2">Peut éclore : </template>
              <template v-else>Au moins : </template>
              <b class="font-semibold text-nz-text">{{ previewLabel || 'poste ou région inconnus' }}</b>
              <span class="text-nz-muted"> — {{ preview.pool.length }} champion{{ preview.pool.length > 1 ? 's' : '' }}{{ needed === 2 && chosen.length === 2 ? '' : ', plus ceux du parent tiré' }}</span>
            </p>
            <ul v-if="version" class="m-0 flex list-none flex-wrap gap-1 p-0">
              <li v-for="c in preview.pool.slice(0, 16)" :key="c.key">
                <img :src="getChampionIconUrl(c.id, version)" :alt="c.name" :title="c.name" class="size-7 rounded-1 border border-nz-line-2" loading="lazy">
              </li>
              <li v-if="preview.pool.length > 16" class="nz-num inline-flex h-7 items-center px-1 text-[14px] text-nz-muted">+{{ preview.pool.length - 16 }}</li>
            </ul>
          </section>

          <div class="flex flex-wrap items-center gap-3">
            <button type="button" class="nz-btn" :disabled="!canLay || busy" :aria-busy="busy || undefined" @click="lay">
              <Icon name="lucide:egg" class="size-4" aria-hidden="true" />
              {{ needed === 0 ? 'Lancer le tirage' : 'Pondre l’œuf' }}
              · {{ coupons > 0 ? 'avec un bon' : `${price} or` }}
            </button>
            <span v-if="!affordable" class="text-[13px] text-nz-red-ink">Pas assez d’or ({{ run.gold }}).</span>
          </div>
        </template>

        <section v-else-if="phase === 'draw' && egg" class="flex flex-col gap-4" aria-live="polite">
          <div v-for="({ parent, index }, i) in drawRows" :key="parent.uid" class="flex flex-col gap-1.5">
            <span class="nz-label text-nz-muted">Parent {{ i + 1 }} · {{ parent.how === 'chosen' ? 'choisi' : 'tirage' }}</span>
            <div v-if="parent.how === 'chosen'" class="flex items-center gap-3 rounded-1 border border-nz-gold/45 bg-nz-gold/7 p-2">
              <img v-if="version" :src="getChampionIconUrl(parent.championId, version)" :alt="parent.name" class="size-12 rounded-1 border border-nz-gold/60">
              <span class="nz-cond text-[18px]">{{ parent.name }}</span>
            </div>
            <!-- No winner before its own roll: a strip resting on it would give the parent away. -->
            <NuzlolCaseStrip
              v-else
              :candidates="drawTiles"
              :winner="spinKeys[index] ? tileOf(index) : null"
              :spin-key="spinKeys[index] ?? null"
              :duration="7000"
              @landed="landed(index)"
            />
          </div>
        </section>

        <section v-else-if="phase === 'reveal' && shownEgg" class="flex flex-col gap-4">
          <NuzlolEggCard :egg="shownEgg" :run="run" :pool-shown="24" />
          <button type="button" class="nz-btn w-fit" @click="emit('close')">Mettre à couver</button>
        </section>
      </div>
    </template>
  </NuzlolModal>
</template>
