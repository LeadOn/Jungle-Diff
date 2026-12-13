<script setup lang="ts">
import { computed } from 'vue'
import { useNuzlolTeamOrder } from '~/composables/useNuzlolDrag'
import { timeAgo } from '~/utils/date'
import { nuzlolEventTone, nuzlolLoadingArt, nuzlolLpUnit, nuzlolNextIsCapture, nuzlolNotableEvent, nuzlolOwnsInLeague, nuzlolPc, nuzlolPlainText, nuzlolRestBlocking, nuzlolRestLabel, nuzlolRestLeft, nuzlolRestWaived, nuzlolRiskRed, nuzlolShortName, nuzlolTeam, nuzlolWholeKit } from '~/utils/lol-nuzlol'
import { nuzlolWinGain, nuzlolWinsToRound } from '~/utils/lol-nuzlol-scene'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolRunDto } from '~/lib/types'
import NuzlolScene from './NuzlolScene.vue'

/**
 * Aventure, laid out as the standalone app's: what needs the player now (an open wheel, a champion
 * about to leave, a finished run), the mountain across the whole width, then the team, the next
 * round and the latest journal lines. The owner reorders the team by dragging its cards (or Alt + arrows).
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  now: number
  busy?: boolean
}>()

const emit = defineEmits<{
  open: [uid: string]
  tab: [tab: string]
  game: [no: number]
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const run = computed(() => props.dto.run)
const team = computed(() => nuzlolTeam(run.value))
const pcCount = computed(() => nuzlolPc(run.value).length)
const free = computed(() => Math.max(0, props.dto.teamSize - team.value.length))
const unit = computed(() => nuzlolLpUnit(run.value))
const live = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const limit = computed(() => Math.max(0, run.value.rules.obedienceLimit))

const playing = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const { card, cardClass, shift } = useNuzlolTeamOrder(() => run.value, () => props.dto.canEdit && playing.value && !props.busy, order => emit('act', 'order', { to: 'team', order }))

const pendingWheels = computed(() => run.value.wheels.filter(w => w.status === 'ready' || w.status === 'spun'))
const tradeOffers = computed(() => (props.dto.trades ?? []).filter(t => t.incoming && t.status === 'pending'))

/** Champions that may leave: why, and what to do about it. */
const risks = computed(() => (live.value
  ? team.value.flatMap(c => (props.dto.championStatus[c.uid]?.risks ?? []).map(r => ({ c, r })))
  : []))
const critical = computed(() => risks.value.some(x => nuzlolRiskRed(x.r)))
const riskTitle = computed(() => {
  const who = new Set(risks.value.map(x => x.c.uid)).size
  const firstRisk = risks.value[0]
  return who > 1 ? `${who} champions risquent de partir` : `${firstRisk ? nuzlolShortName(firstRisk.c) : ''} risque de partir`
})

const resting = (c: LoLNuzlolChampion) => live.value && nuzlolRestBlocking(props.dto, c) > 0
// The compact team says only what changes the game: a champion the account cannot pick in League.
const notOwned = (c: LoLNuzlolChampion) => nuzlolOwnsInLeague(props.dto.ownedChampions, c.key) === false
const cardRisk = (c: LoLNuzlolChampion) => props.dto.championStatus[c.uid]?.risks[0] ?? null
const hearts = (c: LoLNuzlolChampion) => Array.from({ length: limit.value }, (_, i) => i < c.affinity)

// ── Next round, as the zip's card: a big number, a gauge, one line of rule.
const placement = computed(() => run.value.validGames < run.value.rules.placementGames)
const round = computed(() => {
  const r = run.value.rules
  // Every placement game is a capture game, round open or not.
  if (placement.value) {
    const left = r.placementGames - run.value.validGames
    return { big: left, label: left > 1 ? 'Games de capture' : 'Game de capture', mode: 'capture' as const, sub: `Placements ${run.value.validGames}/${r.placementGames} : chacune est une game de capture.` }
  }
  if (run.value.rounds.pending > 0) {
    const n = run.value.rounds.pending
    return { big: n, label: n > 1 ? 'Rounds ouverts' : 'Round ouvert', mode: 'capture' as const, sub: 'Gagne-la : la roue tire un champion que tu n’as jamais affronté.' }
  }
  const got = run.value.rounds.progress || 0
  const wins = nuzlolWinsToRound(run.value)
  const gain = nuzlolWinGain(run.value)
  const pace = wins && gain ? ` Au rythme de tes dernières victoires (+${Math.round(gain)} ${unit.value}), ≈ ${wins} victoire${wins > 1 ? 's' : ''}.` : ''
  return { big: Math.max(0, r.roundEveryLP - got), label: `${unit.value} à gagner`, mode: 'lp' as const, got, sub: `Un round tous les ${r.roundEveryLP} ${unit.value} gagnés : les défaites ne retirent rien.${pace}` }
})
const modeChip = computed(() => (placement.value ? 'Placements' : unit.value === 'pts' ? 'Mode points' : 'Mode LP'))
// A capture game has no other event: the card already says it. The others rarely carry a double XP or an objective.
const nextEvent = computed(() => (nuzlolNextIsCapture(run.value) || run.value.nextEvent?.kind === 'capture' ? null : run.value.nextEvent))
const restingTeam = computed(() => (live.value ? team.value.filter(c => nuzlolRestLeft(c) > 0) : []))

const eggs = computed(() => run.value.eggs.filter(e => e.status === 'incubating'))
const recent = computed(() => [...run.value.journal].reverse().filter(e => nuzlolNotableEvent(e.type)).slice(0, 5))
</script>

<template>
  <div class="flex flex-col gap-3.5">
    <!-- The mountain runs edge to edge, flush under the game bar: the page's container is undone here. -->
    <NuzlolScene :run="run" :upcoming="dto.upcoming" class="mx-[calc(50%-50vw)] -mt-5 mb-1 md:-mt-6" @game="emit('game', $event)" />

    <button
      v-if="pendingWheels.length"
      type="button"
      class="nz-panel-gold flex w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left"
      @click="emit('tab', 'wheel')"
    >
      <span class="nz-ping shrink-0" aria-hidden="true" />
      <b class="nz-cond text-[15px] tracking-[0.08em] whitespace-nowrap uppercase">Roue de capture prête</b>
      <span class="flex-1 text-[13.5px] text-nz-muted">
        {{ pendingWheels.length > 1 ? `${pendingWheels.length} roues en attente` : `${pendingWheels[0]?.candidates.length ?? 0} champions jamais affrontés : va révéler ta capture` }}
      </span>
      <em class="nz-label text-[13px] whitespace-nowrap text-nz-gold not-italic">Ouvrir la roue →</em>
    </button>

    <button
      v-if="tradeOffers.length"
      type="button"
      class="flex w-full cursor-pointer items-center gap-3.5 rounded-2 border border-nz-teal/55 bg-gradient-to-r from-nz-teal/14 to-nz-panel to-65% px-4 py-3 text-left"
      @click="emit('tab', 'team')"
    >
      <Icon name="lucide:arrow-left-right" class="size-5 shrink-0 text-nz-teal" aria-hidden="true" />
      <b class="nz-cond text-[15px] tracking-[0.08em] whitespace-nowrap uppercase">{{ tradeOffers.length > 1 ? `${tradeOffers.length} offres d’échange` : 'Offre d’échange' }}</b>
      <span class="flex-1 text-[13.5px] text-nz-muted">
        {{ tradeOffers.length > 1 ? 'D’autres joueurs te proposent un échange' : `${tradeOffers[0]?.otherPlayer.nickname} te propose ${tradeOffers[0]?.gets?.name ?? 'un champion'} contre ${tradeOffers[0]?.gives?.name ?? 'un des tiens'}` }}
      </span>
      <em class="nz-label text-[13px] whitespace-nowrap text-nz-teal not-italic">Voir l’offre →</em>
    </button>

    <div
      v-if="risks.length"
      class="flex items-start gap-3.5 rounded-2 border px-4 py-3"
      :class="critical ? 'border-nz-red/60 bg-gradient-to-r from-nz-red/16 to-nz-panel to-65%' : 'border-nz-amber/55 bg-gradient-to-r from-nz-amber/14 to-nz-panel to-65%'"
      role="status"
    >
      <span class="nz-ping mt-[5px] shrink-0" :class="critical ? 'nz-ping-red' : ''" aria-hidden="true" />
      <div class="grid min-w-0 flex-1 gap-2">
        <b class="nz-cond text-[15px] tracking-[0.06em] uppercase">{{ riskTitle }}</b>
        <ul class="m-0 grid list-none gap-1.5 p-0">
          <li v-for="{ c, r } in risks" :key="c.uid + r.kind">
            <button type="button" class="-mx-1.5 flex w-[calc(100%+12px)] cursor-pointer items-center gap-2.5 rounded-2 border-0 bg-transparent px-1.5 py-1 text-left hover:bg-nz-white/5" @click="emit('open', c.uid)">
              <img :src="nuzlolLoadingArt(c.championId, c.skinNum)" alt="" class="size-[34px] shrink-0 rounded-full object-cover object-[50%_15%]">
              <span class="text-[13.5px] leading-[1.4] text-nz-text-2">
                <strong class="text-nz-text">{{ nuzlolShortName(c) }} · {{ r.short }}</strong> {{ r.reason }}
                <em class="block text-[12.5px] text-nz-gold not-italic">{{ r.fix }}</em>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div v-if="run.status === 'over' && run.won" class="nz-panel-gold flex flex-wrap items-center gap-3.5 px-4 py-3">
      <b class="nz-cond text-[15px] tracking-[0.08em] text-nz-gold-2 uppercase">Challenger !</b>
      <span class="flex-1 text-[13.5px] text-nz-text-2">La run est gagnée, en {{ run.validGames }} games. Le mémorial garde l’histoire de l’équipe.</span>
      <button type="button" class="nz-label cursor-pointer border-0 bg-transparent p-0 text-[13px] text-nz-gold" @click="emit('tab', 'memorial')">Voir le mémorial →</button>
    </div>
    <div v-else-if="run.status === 'over'" class="nz-panel-red flex flex-wrap items-center gap-3.5 px-4 py-3">
      <b class="nz-cond text-[15px] tracking-[0.08em] uppercase">Run terminée</b>
      <span class="flex-1 text-[13.5px] text-nz-muted">{{ nuzlolWholeKit(run) ? 'Toute l’équipe est tombée' : 'Plus aucun champion en vie' }} : tu as tenu {{ run.validGames }} games. Le mémorial garde leur histoire.</span>
      <button type="button" class="nz-label cursor-pointer border-0 bg-transparent p-0 text-[13px] text-nz-gold" @click="emit('tab', 'memorial')">Voir le mémorial →</button>
    </div>

    <div class="grid gap-3.5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <section class="nz-panel px-[18px] py-4">
        <header class="nz-label mb-3 flex flex-wrap items-center gap-2.5 text-[13px] text-nz-muted">
          <h2 class="m-0 mr-auto text-[13px]">Équipe · {{ team.length }} / {{ dto.teamSize }}</h2>
          <span class="nz-chip" :title="`1 changement toutes les ${run.rules.teamChangeEvery} games valides. Remplir une place libre est gratuit.`">
            <Icon name="lucide:arrow-left-right" class="size-3" aria-hidden="true" />{{ run.teamChanges }} changement{{ run.teamChanges > 1 ? 's' : '' }}
          </span>
          <button v-if="pcCount" type="button" class="nz-label cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-nz-gold hover:text-nz-gold-2" @click="emit('tab', 'team')">PC · {{ pcCount }} →</button>
        </header>
        <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2 p-0">
          <li v-for="c in team" :key="c.uid" :class="cardClass(c.uid)" v-bind="card(c.uid)">
            <button
              type="button"
              class="group relative block aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-2 border bg-nz-deep p-0 text-left transition-[transform,border-color] duration-150 ease-out hover:-translate-y-[3px] focus-visible:-translate-y-[3px]"
              :class="[c.shiny ? 'nz-shiny-frame' : resting(c) ? 'border-nz-amber/70' : cardRisk(c) && nuzlolRiskRed(cardRisk(c)!) ? 'border-nz-red' : cardRisk(c) ? 'border-nz-amber' : 'border-nz-line-2 hover:border-nz-gold']"
              :aria-label="`${nuzlolShortName(c)}, niveau ${c.level}${c.shiny ? ', shiny' : ''}${resting(c) ? `, au repos encore ${nuzlolRestLabel(c)}` : ''}${notOwned(c) ? ', non possédé' : ''}`"
              @keydown.alt.left.prevent="shift(c.uid, -1)"
              @keydown.alt.right.prevent="shift(c.uid, 1)"
              @click="emit('open', c.uid)"
            >
              <img :src="nuzlolLoadingArt(c.championId, c.skinNum)" alt="" loading="lazy" class="absolute inset-0 size-full object-cover" :class="resting(c) ? 'brightness-50 grayscale' : ''">
              <span v-if="c.shiny" class="nz-holo absolute inset-0" aria-hidden="true" />
              <span class="nz-art-fade absolute inset-0" aria-hidden="true" />
              <span class="nz-label absolute top-[5px] left-[5px] z-[2] rounded-[3px] bg-nz-deep/75 px-[5px] py-0.5 text-[10px] text-nz-text">Niv. {{ c.level }}</span>
              <span
                v-if="notOwned(c)"
                class="absolute top-[5px] right-[5px] z-[2] grid size-[18px] place-items-center rounded-full bg-nz-deep/75 text-nz-amber"
                :title="dto.canEdit ? 'Non possédé : pas dans ta collection LoL' : `Non possédé : pas dans la collection LoL de ${dto.player.nickname}`"
              ><Icon name="lucide:ban" class="size-3.5" aria-hidden="true" /></span>
              <span v-if="c.shiny" class="nz-shiny-tag absolute top-6 left-[5px] z-[3]">✦ Shiny</span>
              <span
                v-if="resting(c)"
                class="nz-label absolute inset-x-1 top-[34%] z-[3] flex flex-col items-center rounded-[3px] border border-nz-amber/60 bg-nz-deep/90 px-1 py-1 text-center text-[10px] text-nz-amber"
              ><span class="inline-flex items-center gap-1"><Icon name="lucide:lock" class="size-2.5" aria-hidden="true" />Au repos</span><small class="text-[9px] text-nz-text-2">{{ nuzlolRestLabel(c) }}</small></span>
              <span
                v-else-if="cardRisk(c)"
                class="nz-label absolute inset-x-1 top-[26px] z-[3] rounded-[3px] px-1 py-[3px] text-center text-[9.5px]"
                :class="cardRisk(c)?.level === 'critical' ? 'animate-[nz-pulse_1.6s_ease-in-out_infinite] bg-nz-red text-nz-white' : nuzlolRiskRed(cardRisk(c)!) ? 'bg-nz-red text-nz-white' : 'bg-nz-amber text-nz-on-gold'"
              >⚠ {{ cardRisk(c)?.short }}</span>
              <span class="absolute inset-x-1.5 bottom-1.5 z-[2] grid gap-px">
                <strong class="nz-cond truncate text-[14px] leading-[1.05] text-nz-text">{{ nuzlolShortName(c) }}</strong>
                <span v-if="limit" class="flex gap-px" role="img" :aria-label="`Affinité ${c.affinity} sur ${limit}`">
                  <Icon v-for="(on, i) in hearts(c)" :key="i" name="lucide:heart" class="size-2.5" :class="on ? 'fill-nz-heart text-nz-heart' : 'text-nz-white/25'" aria-hidden="true" />
                </span>
                <small class="nz-label truncate text-[9.5px] text-nz-gold-2">{{ c.shiny ? 'Tous les builds' : c.build ?? '' }}</small>
              </span>
            </button>
          </li>
          <li v-for="k in free" :key="`free-${k}`" class="nz-label grid aspect-[2/3] place-items-center rounded-2 border border-dashed border-nz-line-2 text-[10.5px] text-nz-faint">
            Libre
          </li>
        </ul>
        <p v-if="!team.length" class="m-0 mt-2 text-[12.5px] text-nz-muted">Équipe vide{{ pcCount ? ' : ajoute un champion depuis le PC.' : '.' }}</p>
      </section>

      <section class="nz-panel flex flex-col gap-2.5 px-[18px] py-4" :class="nextEvent?.kind === 'doubleXp' ? '!border-nz-gold/55' : ''">
        <header class="nz-label flex items-center justify-between gap-2 text-[13px]">
          <h2 class="m-0 text-[13px] text-nz-gold">Prochain round</h2>
          <span class="nz-chip">{{ modeChip }}</span>
        </header>
        <p class="m-0 flex items-baseline gap-2.5">
          <b class="nz-num text-[56px] leading-[0.9] text-nz-text">{{ round.big }}</b>
          <span class="nz-label text-[15px] text-nz-text-2">{{ round.label }}</span>
        </p>
        <p
          v-if="round.mode === 'capture'"
          class="nz-label m-0 animate-[nz-pulse_2s_ease-in-out_infinite] rounded-1 border border-dashed border-nz-gold/55 bg-nz-gold/7 p-2 text-center text-[12.5px] text-nz-gold"
        >La prochaine game est une game de capture</p>
        <span v-else class="relative block h-[26px] overflow-hidden rounded-1 border border-nz-line-2 bg-nz-bg-2">
          <span class="absolute inset-y-0 left-0 bg-gradient-to-r from-nz-gold/35 to-nz-gold/70 transition-[width] duration-200 ease-out" :style="{ width: `${Math.min(100, ((round.got ?? 0) / Math.max(1, run.rules.roundEveryLP)) * 100)}%` }" />
          <span class="nz-label relative grid h-full place-items-center text-[12px] text-nz-text">{{ round.got }} / {{ run.rules.roundEveryLP }} {{ unit }}</span>
        </span>
        <p class="m-0 text-[12.5px] text-nz-muted">{{ round.sub }}</p>

        <div
          v-if="nextEvent"
          class="mt-1 flex flex-wrap items-center gap-2.5 rounded-1 border px-3 py-2.5"
          :class="nextEvent.kind === 'doubleXp' ? 'border-nz-gold/55 bg-nz-gold/8' : 'border-nz-line-2 bg-nz-bg-2'"
        >
          <Icon :name="nextEvent.kind === 'doubleXp' ? 'lucide:chevrons-up' : 'lucide:target'" class="size-4 shrink-0 text-nz-gold" aria-hidden="true" />
          <span class="min-w-0 flex-1 text-[13px] text-nz-text-2">
            <b class="nz-cond text-[15px] tracking-[0.04em] uppercase" :class="nextEvent.kind === 'doubleXp' ? 'text-nz-gold-2' : 'text-nz-text'">{{ nextEvent.kind === 'doubleXp' ? 'Double XP' : 'Objectif' }}</b>
            · {{ nextEvent.kind === 'doubleXp' ? 'une victoire vaut deux niveaux.' : nextEvent.label }}
          </span>
          <span v-if="nextEvent.gold" class="nz-num inline-flex items-center gap-1.5 text-[17px] text-nz-gold-2"><span class="nz-coin" aria-hidden="true" />+{{ nextEvent.gold }}</span>
        </div>
        <p v-for="c in restingTeam" :key="c.uid" class="m-0 flex items-start gap-2 rounded-1 border border-nz-amber/40 bg-nz-amber/7 px-3 py-2 text-[12.5px] text-nz-amber">
          <Icon :name="nuzlolRestWaived(dto, c) ? 'lucide:lock-open' : 'lucide:lock'" class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span v-if="nuzlolRestWaived(dto, c)"><b>{{ nuzlolShortName(c) }}</b> est au repos, mais personne d’autre ne peut être joué (au repos ou non possédé) : il joue normalement.</span>
          <span v-else><b>{{ nuzlolShortName(c) }}</b> est au repos : encore {{ nuzlolRestLabel(c) }} sans lui. Joué, la game ne compte pas.</span>
        </p>
        <p class="m-0 mt-auto text-[12px] text-nz-muted">MVP : un niveau de plus et +{{ run.rules.mvpGold }} or.</p>
      </section>

      <section class="nz-panel flex flex-col px-[18px] py-4">
        <header class="nz-label mb-3 flex items-center justify-between gap-2 text-[13px] text-nz-muted">
          <h2 class="m-0 text-[13px]">Journal récent</h2>
          <button type="button" class="nz-label cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-nz-gold hover:text-nz-gold-2" @click="emit('tab', 'journal')">Tout le journal →</button>
        </header>
        <p v-if="!recent.length" class="m-0 text-[13px] text-nz-muted">Rien encore : la première game écrira la première ligne.</p>
        <ol v-else class="m-0 grid list-none gap-[9px] p-0">
          <li v-for="entry in recent" :key="entry.id" class="flex items-start gap-2.5">
            <span class="mt-[5px] size-2 shrink-0 rounded-full" :class="nuzlolEventTone(entry.type)" aria-hidden="true" />
            <span class="grid text-[13px] font-semibold text-nz-text">
              {{ nuzlolPlainText(entry.text) }}
              <small class="nz-label text-[10.5px] font-bold text-nz-muted">{{ now ? timeAgo(entry.on, now) : '' }}</small>
            </span>
          </li>
        </ol>
      </section>

      <section v-if="eggs.length" class="nz-panel px-[18px] py-4 xl:col-span-3">
        <header class="nz-label mb-3 flex items-center justify-between gap-2 text-[13px] text-nz-muted">
          <h2 class="m-0 text-[13px]">Œufs en incubation · {{ eggs.length }}</h2>
          <button type="button" class="nz-label cursor-pointer border-0 bg-transparent p-0 text-[12.5px] text-nz-gold hover:text-nz-gold-2" @click="emit('tab', 'shop')">Boutique →</button>
        </header>
        <ul class="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="egg in eggs" :key="egg.id" class="flex gap-3 rounded-2 border border-nz-line bg-nz-bg-2 px-3 py-2.5">
            <Icon name="lucide:egg" class="mt-0.5 size-5 shrink-0 text-nz-gold" aria-hidden="true" />
            <div class="min-w-0">
              <b class="nz-cond text-[16px] tracking-[0.03em]">{{ egg.name }}</b>
              <p v-for="g in egg.goals" :key="g.label" class="m-0 mt-1 flex items-start gap-1.5 text-[12.5px]" :class="g.done ? 'text-nz-green' : 'text-nz-text-2'">
                <Icon :name="g.done ? 'lucide:check' : 'lucide:circle'" class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                <span>{{ g.label }}<template v-if="!g.done && g.target > 1"> · {{ g.progress }}/{{ g.target }}</template></span>
              </p>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
