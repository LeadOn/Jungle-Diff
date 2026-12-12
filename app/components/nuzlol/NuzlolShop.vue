<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { nuzlolShortName, nuzlolTeam } from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolRunDto, LoLNuzlolShopItem } from '~/lib/types'
import NuzlolEggCard from './NuzlolEggCard.vue'
import NuzlolEggDialog from './NuzlolEggDialog.vue'

/**
 * The shop, the bag and the incubator. Gold comes from games (the rules set how much); every
 * purchase and use goes through the API, which owns the prices the run was created with.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  busy?: boolean
}>()

const emit = defineEmits<{
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const store = useNuzlolStore()

const run = computed(() => props.dto.run)
const playing = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const editable = computed(() => props.dto.canEdit && playing.value)

const items = computed(() => (store.meta?.shopItems ?? []).map(item => ({
  ...item,
  price: run.value.rules.prices[item.id] ?? item.price,
})))

const owned = (id: string) => run.value.inventory[id] ?? 0
const boughtOut = (item: LoLNuzlolShopItem) => item.id === 'slot' && item.max != null && run.value.slotsBought >= item.max
const eggsFull = computed(() => run.value.eggs.filter(e => e.status === 'incubating').length >= run.value.rules.maxEggs)

const bag = computed(() => items.value.filter(item => !item.instant && !item.egg && owned(item.id) > 0))
/** An egg coupon (a streak bonus) lays that egg without paying. */
const affordable = (item: LoLNuzlolShopItem) => run.value.gold >= item.price || (!!item.egg && owned(item.id) > 0)

// Eggs open the laying dialog: picking parents and the draw happen there.
const laying = ref<LoLNuzlolShopItem | null>(null)
const buy = (item: LoLNuzlolShopItem) => {
  if (item.egg) laying.value = item
  else emit('act', 'buy', { item: item.id })
}

/** Who an item may be used on, as the engine checks it. */
const targetsOf = (item: LoLNuzlolShopItem): LoLNuzlolChampion[] => {
  if (item.target === 'dead') return run.value.champions.filter(c => c.status === 'dead')
  if (item.id === 'obey') return nuzlolTeam(run.value).filter(c => props.dto.championStatus[c.uid]?.resting)
  if (item.target === 'team') return nuzlolTeam(run.value).filter(c => c.status === 'alive')
  return []
}

const chosen = ref<Record<string, string>>({})

const use = (item: LoLNuzlolShopItem) => {
  const target = chosen.value[item.id]
  if (!target) return
  emit('act', 'use', { item: item.id, target })
}

const incubating = computed(() => run.value.eggs.filter(e => e.status === 'incubating'))
const hatched = computed(() => run.value.eggs.filter(e => e.status === 'hatched'))
const hatchedName = (uid: string | null) => {
  const c = uid ? run.value.champions.find(x => x.uid === uid) : undefined
  return c ? nuzlolShortName(c) : '—'
}
/** The glyph on each shelf, as the standalone shop draws one per item. */
const ICONS: Record<string, string> = {
  revive: 'lucide:heart-pulse',
  treat: 'lucide:cookie',
  bond: 'lucide:heart-handshake',
  obey: 'lucide:flask-conical',
  teamTicket: 'lucide:ticket',
  reroll: 'lucide:dices',
  slot: 'lucide:square-plus',
}
const iconOf = (item: LoLNuzlolShopItem) => (item.egg ? 'lucide:egg' : ICONS[item.id] ?? 'lucide:package')

const hatchedNames = computed(() => hatched.value.map(e => hatchedName(e.resultUid)).join(', '))
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1.5">
        <h2 class="nz-title m-0 text-[38px]">Boutique</h2>
        <p class="nz-label m-0 text-[12px] text-nz-muted">
          {{ run.rules.winGold }} or par victoire · {{ run.rules.lossGold }} par défaite · {{ run.rules.killGold }} par kill
        </p>
      </div>
      <p class="m-0 flex items-center gap-2 rounded-2 border border-nz-gold/45 bg-nz-gold/8 px-3.5 py-2">
        <span class="nz-coin size-[18px]" aria-hidden="true" />
        <b class="nz-num text-[28px] text-nz-gold-2">{{ run.gold }}</b>
        <small class="nz-label text-nz-gold">or</small>
      </p>
    </div>

    <div v-if="!run.rules.shopEnabled" class="flex flex-col items-center gap-2 rounded-2 border border-dashed border-nz-line-2 px-6 py-12 text-center">
      <h3 class="nz-title m-0 text-[30px]">Boutique désactivée</h3>
      <p class="m-0 text-nz-muted">Les règles de cette run ont fermé la boutique.</p>
    </div>

    <ul v-else class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3.5 p-0">
      <li v-for="item in items" :key="item.id" class="nz-panel grid grid-cols-[54px_minmax(0,1fr)] gap-3.5 p-4">
        <span
          class="grid size-[54px] place-items-center rounded-2 border border-nz-gold/35 bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklch,var(--nz-gold)_30%,transparent),color-mix(in_oklch,var(--nz-gold)_5%,transparent))] text-nz-gold-2"
          :class="item.egg === 'rare' ? 'hue-rotate-180' : item.egg === 'legend' ? 'hue-rotate-[260deg] saturate-200' : ''"
          aria-hidden="true"
        >
          <Icon :name="iconOf(item)" class="size-6" aria-hidden="true" />
        </span>
        <div class="flex min-w-0 flex-col gap-1">
          <b class="nz-cond text-[20px] tracking-[0.02em]">{{ item.name }}</b>
          <p class="m-0 text-[13px] text-nz-text-2">{{ item.description }}</p>
        </div>
        <div class="col-span-2 flex items-center gap-3 border-t border-nz-line pt-3">
          <span class="nz-num flex items-center gap-1.5 text-[19px] text-nz-gold-2"><span class="nz-coin" aria-hidden="true" />{{ item.price }}</span>
          <span class="nz-label text-nz-muted">
            <template v-if="item.egg && owned(item.id)">{{ owned(item.id) }} bon{{ owned(item.id) > 1 ? 's' : '' }} gratuit{{ owned(item.id) > 1 ? 's' : '' }}</template>
            <template v-else-if="!item.instant && owned(item.id)">{{ owned(item.id) }} dans le sac</template>
            <template v-else-if="item.id === 'slot'">{{ run.slotsBought }}/{{ item.max }} achetée{{ run.slotsBought > 1 ? 's' : '' }}</template>
          </span>
          <button
            v-if="editable"
            type="button"
            class="nz-btn nz-btn-sm ml-auto"
            :disabled="busy || !affordable(item) || boughtOut(item) || (!!item.egg && eggsFull)"
            :title="item.egg && eggsFull ? 'La couveuse est pleine' : undefined"
            @click="buy(item)"
          >
            {{ item.egg ? 'Pondre' : 'Acheter' }}
          </button>
        </div>
      </li>
    </ul>

    <section v-if="bag.length" class="flex flex-col gap-3">
      <h2 class="nz-label m-0 text-[13px] text-nz-muted">Sac</h2>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li v-for="item in bag" :key="item.id" class="nz-panel flex flex-wrap items-center gap-3 px-4 py-2.5">
          <Icon :name="iconOf(item)" class="size-5 text-nz-gold-2" aria-hidden="true" />
          <span class="min-w-0 flex-1"><b class="nz-cond text-[17px] tracking-[0.03em]">{{ item.name }}</b> <span class="nz-num text-[15px] text-nz-muted">×{{ owned(item.id) }}</span></span>
          <template v-if="item.id === 'reroll'">
            <span class="text-[12.5px] text-nz-muted">S’utilise sur une roue déjà tournée.</span>
          </template>
          <template v-else-if="editable">
            <select
              v-model="chosen[item.id]"
              :aria-label="`Cible de ${item.name}`"
              class="nz-input h-9 min-w-[180px] cursor-pointer text-[13px]"
              :disabled="!targetsOf(item).length"
            >
              <option :value="undefined" disabled>{{ targetsOf(item).length ? 'Sur qui ?' : 'Personne pour l’instant' }}</option>
              <option v-for="c in targetsOf(item)" :key="c.uid" :value="c.uid">{{ nuzlolShortName(c) }}</option>
            </select>
            <button type="button" class="nz-btn nz-btn-sm" :disabled="busy || !chosen[item.id]" @click="use(item)">Utiliser</button>
          </template>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="nz-label m-0 text-[13px] text-nz-muted">Couveuse <span class="text-nz-text">· {{ incubating.length }}/{{ run.rules.maxEggs }}</span></h2>
      <p v-if="!incubating.length" class="m-0 rounded-2 border border-dashed border-nz-line-2 px-5 py-7 text-center text-[13.5px] text-nz-muted">
        <b class="nz-cond block text-[22px] text-nz-text">Aucun œuf en couveuse</b>
        Un œuf mêle deux de tes champions : il fait éclore un champion de leur poste ou de leur région, une fois ses deux défis réussis.
      </p>
      <ul v-else class="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        <li v-for="egg in incubating" :key="egg.id">
          <NuzlolEggCard :egg="egg" :run="run" />
        </li>
      </ul>
      <p v-if="hatchedNames" class="m-0 text-[12.5px] text-nz-muted">
        Éclos : <span class="text-nz-text-2">{{ hatchedNames }}</span>
      </p>
    </section>

    <NuzlolEggDialog
      v-if="laying"
      :dto="dto"
      :item="laying"
      :price="laying.price"
      :busy="busy"
      @close="laying = null"
      @act="(action, request) => emit('act', action, request)"
    />
  </div>
</template>
