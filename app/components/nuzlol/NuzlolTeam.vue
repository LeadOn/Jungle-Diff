<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNuzlolDrag } from '~/composables/useNuzlolDrag'
import {
  nuzlolFallen,
  nuzlolOwnsInLeague,
  nuzlolPc,
  nuzlolReorder,
  nuzlolRestBlocking,
  nuzlolRestWaived,
  nuzlolRiskRed,
  nuzlolSadCount,
  nuzlolShift,
  nuzlolShortName,
  nuzlolTeam,
  nuzlolTraded,
  nuzlolTradedLine,
} from '~/utils/lol-nuzlol'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolOwnedNote from './NuzlolOwnedNote.vue'
import NuzlolOwnedTag from './NuzlolOwnedTag.vue'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * The team and the PC. A card opens the champion's sheet; a swap trades a team member for a PC one
 * and spends a team change, which the API counts. Each living champion says whether the run's account
 * owns it in League (`NuzlolOwnedTag`), as far as its desktop app told the API. The owner drags the cards: within the
 * team or the PC to reorder them (`order`, free; Alt + arrows on a card), a PC champion onto the team's free space to
 * bring it in, a team member onto the PC to send it there (`move`), a PC champion onto a team member to prepare that
 * swap, still confirmed with « Échanger » since it spends a team change.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  busy?: boolean
}>()

const emit = defineEmits<{
  open: [uid: string]
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const run = computed(() => props.dto.run)
const team = computed(() => nuzlolTeam(run.value))
const pc = computed(() => nuzlolPc(run.value))
const pcAlive = computed(() => pc.value.filter(c => c.status === 'alive'))
const fallen = computed(() => nuzlolFallen(run.value))
// Given to another player's run: neither fallen nor gone, shown apart.
const traded = computed(() => nuzlolTraded(run.value))
const freeSlots = computed(() => Math.max(0, props.dto.teamSize - team.value.length))
const canSwap = computed(() => props.dto.canEdit && props.dto.canEditTeam && run.value.teamChanges > 0 && team.value.length > 0 && pcAlive.value.length > 0)

const swapping = ref(false)
const out = ref<string | null>(null)
const into = ref<string | null>(null)

const startSwap = () => {
  swapping.value = true
  out.value = null
  into.value = null
}

const pick = (c: LoLNuzlolChampion, side: 'team' | 'pc') => {
  if (!swapping.value) {
    emit('open', c.uid)
    return
  }
  if (c.status !== 'alive') return
  if (side === 'team') out.value = out.value === c.uid ? null : c.uid
  else into.value = into.value === c.uid ? null : c.uid
}

const confirmSwap = () => {
  if (!out.value || !into.value) return
  emit('act', 'swap', { out: out.value, in: into.value })
  swapping.value = false
}

type Place = 'team' | 'pc'
interface Carried { uid: string, from: Place }

const playing = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const draggable = computed(() => props.dto.canEdit && playing.value && !swapping.value)
const { dragged, source, target, isOver, dropClass } = useNuzlolDrag<Carried>(() => draggable.value && !props.busy)

const sendOrder = (place: Place, order: string[] | null) => {
  if (order) emit('act', 'order', { to: place, order })
}
const move = (uid: string, to: Place) => emit('act', 'move', { uid, to })
const prepareSwap = (outUid: string, inUid: string) => {
  swapping.value = true
  out.value = outUid
  into.value = inUid
}

const onTeamCard = (c: LoLNuzlolChampion) => target(`team:${c.uid}`, p => p.uid !== c.uid, p => (p.from === 'team'
  ? sendOrder('team', nuzlolReorder(run.value.team, p.uid, c.uid))
  : prepareSwap(c.uid, p.uid)))
const onTeamZone = () => target('team', p => p.from === 'team' || freeSlots.value > 0, p => (p.from === 'team'
  ? sendOrder('team', nuzlolReorder(run.value.team, p.uid, null))
  : move(p.uid, 'team')))
const onPcCard = (c: LoLNuzlolChampion) => target(`pc:${c.uid}`, p => p.from === 'pc' && p.uid !== c.uid, p => sendOrder('pc', nuzlolReorder(run.value.pc, p.uid, c.uid)))
const onPcZone = () => target('pc', p => p.from === 'team', p => move(p.uid, 'pc'))
const shift = (place: Place, c: LoLNuzlolChampion, delta: -1 | 1) => {
  if (draggable.value) sendOrder(place, nuzlolShift(run.value[place], c.uid, delta))
}

const ownsInLeague = (c: LoLNuzlolChampion) => nuzlolOwnsInLeague(props.dto.ownedChampions, c.key)
/** Named in the tooltip when someone else reads the run. */
const ownerName = computed(() => (props.dto.canEdit ? null : props.dto.player.nickname))

const riskOf = (uid: string) => props.dto.championStatus[uid]?.risks.some(r => r.kind !== 'sad' && nuzlolRiskRed(r)) ?? false
</script>

<template>
  <div class="flex flex-col gap-7">
    <section class="flex flex-col gap-3.5">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div class="flex flex-col gap-1.5">
          <h2 class="nz-title m-0 flex items-baseline gap-3 text-[38px]">
            Équipe <span class="nz-num text-[20px] text-nz-muted">{{ team.length }}/{{ dto.teamSize }}</span>
          </h2>
          <p class="nz-label m-0 text-[12px] text-nz-muted">
            <b class="text-nz-gold">{{ run.teamChanges }}</b> changement{{ run.teamChanges > 1 ? 's' : '' }} d’équipe disponible{{ run.teamChanges > 1 ? 's' : '' }} · 1 toutes les {{ run.rules.teamChangeEvery }} games
          </p>
        </div>
        <div v-if="dto.canEdit" class="flex gap-2">
          <template v-if="swapping">
            <button type="button" class="nz-btn nz-btn-sm" :disabled="!out || !into || busy" :aria-busy="busy || undefined" @click="confirmSwap">Échanger</button>
            <button type="button" class="nz-btn-ghost nz-btn-sm" @click="swapping = false">Annuler</button>
          </template>
          <button v-else-if="canSwap" type="button" class="nz-btn-ghost nz-btn-sm" @click="startSwap">
            <Icon name="lucide:arrow-left-right" class="size-3.5" aria-hidden="true" />
            Changer l’équipe
          </button>
        </div>
      </header>
      <NuzlolOwnedNote :owned-champions="dto.ownedChampions" :can-edit="dto.canEdit" />
      <p v-if="swapping" class="nz-panel-gold m-0 flex items-center gap-3 px-4 py-2.5 text-[13.5px] text-nz-text-2">
        <span class="nz-ping" aria-hidden="true" />
        Choisis qui sort de l’équipe, puis qui entre depuis le PC.
      </p>
      <p v-else-if="draggable" class="m-0 text-[12.5px] text-nz-muted">
        Glisse les cartes pour réordonner l’équipe et le PC (ou Alt + ← → sur une carte), un champion du PC sur une place libre pour le faire entrer.
      </p>
      <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 rounded-2 p-0 transition-[outline-color] duration-150 ease-out" :class="isOver('team') ? 'outline-2 outline-offset-4 outline-dashed outline-nz-gold' : ''" v-bind="onTeamZone()">
        <li v-for="c in team" :key="c.uid" class="flex flex-col gap-1.5" :class="dropClass(`team:${c.uid}`, dragged?.uid === c.uid)" v-bind="{ ...source({ uid: c.uid, from: 'team' }), ...onTeamCard(c) }">
          <button
            type="button"
            class="block border-0 bg-transparent p-0 text-left"
            :class="draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'"
            :aria-pressed="swapping ? out === c.uid : undefined"
            :aria-keyshortcuts="draggable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined"
            @click="pick(c, 'team')"
            @keydown.alt.left.prevent="shift('team', c, -1)"
            @keydown.alt.right.prevent="shift('team', c, 1)"
          >
            <NuzlolPortrait
              :champion-id="c.championId"
              :skin-num="c.skinNum"
              :name="nuzlolShortName(c)"
              :sub="c.nickname ? c.name : c.skinName"
              :shiny="c.shiny"
              :level="c.level"
              :status="c.status"
              :selected="swapping && out === c.uid"
              :rest="nuzlolRestBlocking(dto, c)"
              size="lg"
              fluid
            />
          </button>
          <div class="flex flex-wrap gap-1.5">
            <NuzlolOwnedTag :owned="ownsInLeague(c)" :owner="ownerName" />
            <span v-if="nuzlolRestWaived(dto, c)" class="nz-chip w-fit border-nz-amber/50 text-nz-amber" title="Aucun autre champion de l’équipe n’est jouable : il joue normalement"><Icon name="lucide:lock-open" class="size-3" aria-hidden="true" />Au repos · jouable</span>
            <span v-else-if="nuzlolRestBlocking(dto, c)" class="nz-chip w-fit border-nz-amber/50 text-nz-amber"><Icon name="lucide:lock" class="size-3" aria-hidden="true" />Bloqué · {{ nuzlolRestBlocking(dto, c) }} game{{ nuzlolRestBlocking(dto, c) > 1 ? 's' : '' }}</span>
            <span v-else-if="c.sad" class="nz-chip w-fit border-nz-red bg-nz-red/15 text-nz-red-ink">Triste{{ nuzlolSadCount(run, c) ? ` ${nuzlolSadCount(run, c)}` : '' }}</span>
            <span v-else-if="riskOf(c.uid)" class="nz-chip w-fit border-nz-red/55 text-nz-red-ink">Risque de départ</span>
            <span v-else-if="c.preEvolution" class="nz-chip w-fit border-nz-gold/50 text-nz-gold-2">Évolué · 2e vie</span>
          </div>
        </li>
        <li
          v-for="n in freeSlots"
          :key="`free-${n}`"
          class="nz-label flex aspect-[308/560] items-center justify-center rounded-2 border border-dashed border-nz-line-2 text-[12px] tracking-[0.14em] text-nz-faint"
        >
          Place libre
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-3 rounded-2 transition-[outline-color] duration-150 ease-out" :class="isOver('pc') ? 'outline-2 outline-offset-4 outline-dashed outline-nz-gold' : ''" v-bind="onPcZone()">
      <h2 class="nz-label m-0 text-[13px] text-nz-muted">PC <span class="text-nz-text">· {{ pcAlive.length }}</span></h2>
      <p v-if="!pcAlive.length" class="m-0 rounded-2 border border-dashed border-nz-line-2 px-5 py-8 text-center text-[13.5px] text-nz-muted">
        <b class="nz-cond block text-[22px] text-nz-text">Le PC est vide</b>
        Les champions capturés quand l’équipe est pleine arrivent ici.
      </p>
      <ul v-else class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-2.5 p-0">
        <li v-for="c in pcAlive" :key="c.uid" class="flex flex-col gap-1.5" :class="dropClass(`pc:${c.uid}`, dragged?.uid === c.uid)" v-bind="{ ...source({ uid: c.uid, from: 'pc' }), ...onPcCard(c) }">
          <button
            type="button"
            class="block w-full border-0 bg-transparent p-0 text-left"
            :class="draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'"
            :aria-pressed="swapping ? into === c.uid : undefined"
            :aria-keyshortcuts="draggable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined"
            @click="pick(c, 'pc')"
            @keydown.alt.left.prevent="shift('pc', c, -1)"
            @keydown.alt.right.prevent="shift('pc', c, 1)"
          >
            <NuzlolPortrait
              :champion-id="c.championId"
              :skin-num="c.skinNum"
              :name="nuzlolShortName(c)"
              :shiny="c.shiny"
              :level="c.level"
              :rest="nuzlolRestBlocking(dto, c)"
              size="sm"
              :selected="swapping && into === c.uid"
              fluid
            />
          </button>
          <NuzlolOwnedTag :owned="ownsInLeague(c)" :owner="ownerName" />
        </li>
      </ul>
    </section>

    <section v-if="fallen.length" class="flex flex-col gap-3">
      <h2 class="nz-label m-0 text-[13px] text-nz-muted">Tombés <span class="text-nz-red-ink">· {{ fallen.length }}</span></h2>
      <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5 p-0">
        <li v-for="c in fallen" :key="c.uid">
          <button type="button" class="block w-full cursor-pointer border-0 bg-transparent p-0 text-left" @click="emit('open', c.uid)">
            <NuzlolPortrait
              :champion-id="c.championId"
              :skin-num="c.skinNum"
              :name="nuzlolShortName(c)"
              :shiny="c.shiny"
              :level="c.level"
              :status="c.status"
              size="sm"
              fluid
            />
          </button>
        </li>
      </ul>
    </section>

    <section v-if="traded.length" class="flex flex-col gap-3">
      <h2 class="nz-label m-0 text-[13px] text-nz-muted">Échangés <span class="text-nz-teal">· {{ traded.length }}</span></h2>
      <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5 p-0">
        <li v-for="c in traded" :key="c.uid">
          <button
            type="button"
            class="block w-full cursor-pointer border-0 bg-transparent p-0 text-left"
            :title="nuzlolTradedLine(c)"
            @click="emit('open', c.uid)"
          >
            <NuzlolPortrait
              :champion-id="c.championId"
              :skin-num="c.skinNum"
              :name="nuzlolShortName(c)"
              :shiny="c.shiny"
              :level="c.level"
              :status="c.status"
              size="sm"
              fluid
            />
            <span v-if="c.tradedWith" class="mt-1 block truncate text-[11.5px] text-nz-text-2">à {{ c.tradedWith }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
