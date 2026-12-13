<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useNuzlolTeamOrder } from '~/composables/useNuzlolDrag'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl, getItemIconUrl } from '~/utils/ddragon'
import {
  nuzlolChampion,
  nuzlolItemName,
  nuzlolRestBlocking,
  nuzlolRestLabel,
  nuzlolRestWaived,
  nuzlolWholeKit,
} from '~/utils/lol-nuzlol'
import { nuzlolKitRunes, sameRunePage } from '~/utils/lol-nuzlol-runes'
import type { NuzlolKitRunes } from '~/utils/lol-nuzlol-runes'
import { runeIconUrl } from '~/utils/lol-rune-page'
import type { LoLNuzlolAction, LoLNuzlolActionRequest, LoLNuzlolChampion, LoLNuzlolKit, LoLNuzlolRunDto } from '~/lib/types'
import LolRunePage from '~/components/lol/LolRunePage.vue'

/**
 * The « En game » tab: what the champion played may take, and nothing else — its rune pages and its items — for the
 * player to read in champion select or during the game without opening its sheet (its record,
 * affinity and choices are of no use there). The champion is picked among the team; inside the desktop app, the
 * one the game in progress is played with is picked on its own (`liveUid`, from `POST me/live`).
 *
 * It shows what the API's end-of-game check allows (`NuzlolEngine`): the items of both builds and the extra ones;
 * the keystones of both builds and the extra one; from rules version 2, the whole rune page of each build — before
 * version 2, the keystone alone. The summoner spells are free. The owner reorders the list by dragging (or Alt + arrows).
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  /** The team champion of the game in progress, when the desktop app reads one that counts. */
  liveUid: string | null
  busy?: boolean
}>()

const emit = defineEmits<{
  open: [uid: string]
  act: [action: LoLNuzlolAction, request: LoLNuzlolActionRequest]
}>()

const store = useNuzlolStore()
const version = computed(() => store.meta?.version ?? '')
const run = computed(() => props.dto.run)
const whole = computed(() => nuzlolWholeKit(run.value))

const team = computed(() => run.value.team
  .map(uid => nuzlolChampion(run.value, uid))
  .filter((c): c is LoLNuzlolChampion => !!c && c.status === 'alive'))

const playing = computed(() => run.value.status === 'active' || run.value.status === 'paused')
const { card, cardClass, shift } = useNuzlolTeamOrder(() => run.value, () => props.dto.canEdit && playing.value && !props.busy, order => emit('act', 'order', { to: 'team', order }))

// The live champion until the player picks another; a new game picks its champion again.
const picked = ref<string | null>(null)
watch(() => props.liveUid, () => { picked.value = null })
const liveInTeam = computed(() => (props.liveUid && team.value.some(c => c.uid === props.liveUid) ? props.liveUid : null))
const champion = computed(() => {
  const uid = picked.value ?? liveInTeam.value
  return team.value.find(c => c.uid === uid) ?? team.value[0] ?? null
})

const known = (ids: number[] | undefined) => (ids ?? []).filter(id => id > 0)
const itemName = (id: number) => nuzlolItemName(store.meta, id)
const itemIcon = (id: number) => (version.value ? getItemIconUrl(id, version.value) : '')
const championIcon = (c: LoLNuzlolChampion) => (version.value ? getChampionIconUrl(c.championId, version.value) : '')

interface ItemGroup { key: string, label: string, items: number[], extra: boolean }
const itemGroups = computed<ItemGroup[]>(() => {
  const c = champion.value
  if (!c) return []
  return [
    { key: 'kit', label: 'Build', items: known(c.kit.items), extra: false },
    { key: 'kit2', label: '2e build · niv. 8', items: known(c.kit2?.items), extra: false },
    { key: 'extra', label: 'En plus', items: known(c.extraItems), extra: true },
  ].filter(group => group.items.length > 0)
})

interface PageView { key: string, label: string, runes: NuzlolKitRunes }
/**
 * A rune page per build, then the second page its level 3 allowed: the whole page from rules version 2 (when it is
 * known), its keystone before.
 */
const pages = computed<PageView[]>(() => {
  const c = champion.value
  if (!c) return []
  const page = (key: string, label: string, kit: Pick<LoLNuzlolKit, 'keystone' | 'page'> | null): PageView | null => {
    return kit?.keystone ? { key, label, runes: nuzlolKitRunes(store.meta, kit) } : null
  }
  // The second build's page counts too (the engine's `PageOk` takes either): shown when it differs from the first.
  const kit2 = c.kit2
  const otherPage = whole.value && (kit2?.page?.perks.length ?? 0) >= 6 && !sameRunePage(kit2?.page, c.kit.page)
  const second = kit2?.keystone && (kit2.keystone !== c.kit.keystone || otherPage) ? page('kit2', '2e build', kit2) : null
  const extra = c.extraPage ? page('extra', '2e page · niv. 3', { keystone: c.extraKeystone, page: c.extraPage }) : null
  return [page('kit', 'Build', c.kit), second, extra].filter((p): p is PageView => !!p)
})
/** A second keystone allowed alone: a version-1 run, or chosen before the second page existed. */
const extraKeystone = computed(() => {
  const id = champion.value?.extraKeystone
  if (!id || champion.value?.extraPage) return null
  const rune = (store.meta?.runes ?? []).flatMap(tree => tree.keystones).find(r => r.id === id)
  return { id, name: rune?.name ?? `Rune ${id}`, icon: runeIconUrl(rune?.icon) }
})

/** The next game fixes part of the build: what it records is free this once. */
const pending = computed(() => {
  const c = champion.value
  if (c?.pendingRecord === 'second') return 'Cette game fixe son 2e build : les objets et la rune majeure que tu joues deviennent permis.'
  if (c?.pendingRecord) return 'Cette game fixe son nouveau build : ses 6 objets sont libres, ses runes et ses objets en plus ne changent pas.'
  return null
})
const unfixed = computed(() => !!champion.value && !champion.value.shiny && !itemGroups.value.some(group => group.key === 'kit'))
</script>

<template>
  <section class="flex flex-col gap-4" aria-labelledby="nz-ingame-title">
    <div class="flex flex-col gap-1">
      <p class="nz-kicker m-0 text-nz-gold">En game</p>
      <h2 id="nz-ingame-title" class="nz-title m-0 text-[30px]">Ce que ton champion a le droit de prendre</h2>
      <p class="m-0 max-w-[70ch] text-[13.5px] text-nz-muted">
        <template v-if="liveInTeam">Le champion de ta game en cours, lu par l’appli JungleDiff.</template>
        <template v-else>Choisis le champion que tu joues : ses runes et ses objets, rien d’autre. Les sorts d’invocateur sont libres.</template>
      </p>
    </div>

    <p v-if="!team.length" class="m-0 rounded-2 border border-dashed border-nz-line-2 px-4 py-8 text-center text-nz-muted">
      Personne dans l’équipe.
    </p>

    <template v-else>
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Champion joué">
        <li v-for="c in team" :key="c.uid" :class="cardClass(c.uid)" v-bind="card(c.uid)">
          <button
            type="button"
            class="relative flex cursor-pointer items-center gap-2 rounded-2 border bg-nz-panel py-1.5 pr-3 pl-1.5 text-left transition-colors duration-150 ease-out"
            :class="champion?.uid === c.uid ? 'border-nz-red text-nz-text' : 'border-nz-line-2 text-nz-text-2 hover:border-nz-gold'"
            :aria-pressed="champion?.uid === c.uid"
            @keydown.alt.left.prevent="shift(c.uid, -1)"
            @keydown.alt.right.prevent="shift(c.uid, 1)"
            @click="picked = c.uid"
          >
            <img v-if="championIcon(c)" :src="championIcon(c)" alt="" class="size-9 rounded-1 border border-nz-line-2 bg-nz-deep" :class="nuzlolRestBlocking(dto, c) ? 'opacity-50 grayscale' : ''">
            <span class="flex flex-col leading-tight">
              <span class="nz-cond text-[15px] tracking-[0.04em] uppercase">{{ c.nickname || c.name }}</span>
              <span class="nz-label text-[10.5px] text-nz-muted">Niv. {{ c.level }}<template v-if="nuzlolRestBlocking(dto, c)"> · au repos</template></span>
            </span>
            <span v-if="c.uid === liveInTeam" class="nz-label absolute -top-2 right-1.5 rounded-[3px] bg-nz-red px-1.5 py-px text-[9.5px] text-nz-white">En game</span>
          </button>
        </li>
      </ul>

      <article v-if="champion" class="nz-panel flex flex-col gap-5 p-4 md:p-5" :aria-label="`${champion.nickname || champion.name} en game`">
        <header class="flex flex-wrap items-center gap-3">
          <img v-if="championIcon(champion)" :src="championIcon(champion)" alt="" class="size-14 rounded-2 border border-nz-gold/60 bg-nz-deep">
          <div class="flex min-w-0 flex-col gap-0.5">
            <h3 class="nz-cond m-0 truncate text-[26px] text-nz-text uppercase">{{ champion.nickname || champion.name }}</h3>
            <p class="nz-label m-0 text-[11.5px] text-nz-muted">
              Niv. {{ champion.level }}<template v-if="champion.build"> · {{ champion.build }}</template><template v-if="champion.nickname"> · {{ champion.name }}</template>
            </p>
          </div>
          <span v-if="champion.shiny" class="nz-shiny-tag">Shiny</span>
          <button type="button" class="nz-btn-ghost nz-btn-sm ml-auto" @click="emit('open', champion.uid)">
            <Icon name="lucide:id-card" class="size-3.5" aria-hidden="true" />Fiche complète
          </button>
        </header>

        <p v-if="nuzlolRestWaived(dto, champion)" class="m-0 flex items-center gap-2 rounded-1 border border-nz-amber/50 bg-nz-amber/8 px-3 py-2.5 text-[13px] text-nz-amber">
          <Icon name="lucide:lock-open" class="size-4 shrink-0" aria-hidden="true" />
          Au repos, mais aucun autre champion de l’équipe n’est jouable (au repos ou non possédé) : la game compte normalement.
        </p>
        <p v-else-if="nuzlolRestBlocking(dto, champion)" class="m-0 flex items-center gap-2 rounded-1 border border-nz-amber/50 bg-nz-amber/8 px-3 py-2.5 text-[13px] text-nz-amber">
          <Icon name="lucide:lock" class="size-4 shrink-0" aria-hidden="true" />
          Au repos encore {{ nuzlolRestLabel(champion) }} : une game avec lui ne compte pas.
        </p>

        <p v-if="champion.shiny" class="m-0 text-[14px] text-nz-text-2">Un shiny joue ce qu’il veut : runes et objets sont libres.</p>

        <template v-else>
          <p v-if="pending" class="m-0 rounded-1 border border-nz-gold/40 bg-nz-gold/8 px-3 py-2.5 text-[13px] text-nz-gold-2">{{ pending }}</p>

          <div class="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div class="flex flex-col gap-5">
              <section class="flex flex-col gap-3">
                <h4 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Runes</h4>
                <p v-if="!pages.length" class="m-0 text-[13px] text-nz-muted">Aucune rune imposée pour l’instant.</p>
                <div v-for="page in pages" :key="page.key" class="flex flex-col gap-2.5 rounded-1 border border-nz-line-2 bg-nz-bg-2 p-3">
                  <span v-if="pages.length > 1" class="nz-label text-[11px] text-nz-muted">{{ page.label }}</span>
                  <LolRunePage v-if="whole && page.runes.page" :view="page.runes.page" :label="`Page de runes imposée (${page.label})`" class="self-center" />
                  <template v-else>
                    <div v-if="page.runes.keystone" class="flex items-center gap-2.5">
                      <img :src="page.runes.keystone.icon" alt="" class="size-11 rounded-full border border-nz-gold/60 bg-nz-deep p-0.5">
                      <b class="text-[14.5px] text-nz-text">{{ page.runes.keystone.name }}</b>
                    </div>
                    <p v-if="!whole" class="m-0 text-[12.5px] text-nz-muted">Seule la rune majeure est imposée sur cette run : le reste de la page est libre.</p>
                    <p v-else class="m-0 text-[12.5px] text-nz-muted">Le reste de la page n’est pas encore connu : ta prochaine game avec lui le fixe.</p>
                  </template>
                </div>
                <div v-if="extraKeystone" class="flex items-center gap-2.5 rounded-1 border border-nz-gold/50 bg-nz-bg-2 p-3">
                  <img v-if="extraKeystone.icon" :src="extraKeystone.icon" alt="" class="size-11 rounded-full border border-nz-gold bg-nz-deep p-0.5">
                  <span class="flex flex-col leading-tight">
                    <span class="nz-label text-[11px] text-nz-gold">Rune majeure en plus</span>
                    <b class="text-[14.5px] text-nz-text">{{ extraKeystone.name }}</b>
                    <span v-if="whole" class="text-[12px] text-nz-muted">Avec elle, seuls les fragments sont vérifiés.</span>
                  </span>
                </div>
              </section>
            </div>

            <section class="flex flex-col gap-3">
              <h4 class="nz-label m-0 text-[12px] tracking-[0.14em] text-nz-muted">Objets</h4>
              <p v-if="unfixed" class="m-0 text-[13px] text-nz-muted">
                Build fixé à la 1re game qui respecte l’archétype{{ champion.build ? ` ${champion.build}` : '' }}.
              </p>
              <div v-for="group in itemGroups" :key="group.key" class="flex flex-col gap-1.5">
                <span class="nz-label text-[11px]" :class="group.extra ? 'text-nz-gold' : 'text-nz-muted'">{{ group.label }}</span>
                <ul class="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
                  <li v-for="id in group.items" :key="`${group.key}-${id}`" class="flex min-w-0 flex-col items-center gap-1 text-center">
                    <img
                      v-if="itemIcon(id)"
                      :src="itemIcon(id)"
                      alt=""
                      class="size-11 rounded-1 border bg-nz-deep"
                      :class="group.extra ? 'border-nz-gold' : 'border-nz-line-2'"
                    >
                    <span class="line-clamp-2 text-[11.5px] leading-tight text-nz-text-2">{{ itemName(id) }}</span>
                  </li>
                </ul>
              </div>
              <p class="m-0 text-[12px] text-nz-muted">
                Toujours permis : les objets de départ (Doran, Sceau sombre, Cull, familier de jungle) et les composants
                des objets ci-dessus. L’ordre ne compte pas, et seuls les objets de fin de game sont jugés.
              </p>
            </section>
          </div>
        </template>
      </article>
    </template>
  </section>
</template>
