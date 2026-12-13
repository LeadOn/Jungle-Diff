<script setup lang="ts">
import { computed } from 'vue'
import type { DesktopClientAccount, DesktopClientData, DesktopStatus } from '~/lib/types/desktop'
import type { LeaguePlayer } from '~/lib/types'
import { usePatchStore } from '~/stores/patch'
import { getProfileIconUrl } from '~/utils/ddragon'
import { DOT_TONES, desktopClientTone, desktopPhaseLabel } from '~/utils/desktop'
import { challengesLabel } from '~/utils/lol-challenges'

/**
 * The top of `/desktop` in the app: who is signed in to the client, its level, the client's state, and the
 * link to the JungleDiff profile when the account is a crew member's. A night band without art: splash art is
 * kept for the three heroes the design system names.
 */
const props = defineProps<{
  status: DesktopStatus
  client: DesktopClientData | null
  /** The JungleDiff account behind the client's, matched by Riot ID. */
  player: LeaguePlayer | null
}>()

const patchStore = usePatchStore()

const account = computed<DesktopClientAccount | null>(() => props.client?.account ?? null)
const tone = computed(() => desktopClientTone(props.status))
const connected = computed(() => props.status.client === 'connected')

const riotId = computed(() => props.status.summoner?.riotId ?? account.value?.riotId ?? null)
const name = computed(() => riotId.value?.split('#')[0] ?? null)
const tag = computed(() => riotId.value?.split('#')[1] ?? null)

const iconStyle = computed(() =>
  account.value && patchStore.currentPatch
    ? { backgroundImage: `url('${getProfileIconUrl(account.value.profileIconId, patchStore.currentPatch)}')` }
    : {})

/** The XP toward the next level, from app 1.5.0. */
const xp = computed(() => {
  const since = account.value?.xpSinceLastLevel
  const until = account.value?.xpUntilNextLevel
  if (since == null || until == null || since + until <= 0) return null
  return { since, total: since + until, share: Math.round((since / (since + until)) * 100) }
})

const stateLine = computed(() => {
  if (!connected.value) return 'Client LoL fermé'
  return desktopPhaseLabel(props.status.phase)
})

const challenges = computed(() => (props.player ? challengesLabel(props.player) : null))
</script>

<template>
  <section aria-label="Compte du client" class="relative overflow-hidden rounded-5 bg-night px-5 py-5 text-on-night shadow-card md:px-7 md:py-6">
    <div class="flex flex-wrap items-center gap-4 md:gap-5">
      <span
        class="relative size-16 shrink-0 overflow-hidden rounded-full border-[3px] border-on-night-line bg-night-2 bg-cover bg-center md:size-[76px]"
        :style="iconStyle"
        aria-hidden="true"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <p class="m-0 flex items-center gap-2 text-[12.5px] font-semibold text-on-night-2" role="status">
          <UiStatusDot :tone="DOT_TONES[tone]" />
          {{ stateLine }}
          <span v-if="status.summoner?.platformId" class="type-mono text-on-night-2">· {{ status.summoner.platformId }}</span>
        </p>
        <h2 v-if="name" class="type-d3 m-0 min-w-0 truncate text-on-night">
          {{ name }}<span class="type-mono ml-1.5 align-middle text-[0.875rem] text-on-night-2">#{{ tag }}</span>
        </h2>
        <h2 v-else class="type-d3 m-0 text-on-night">
          {{ connected ? 'Compte en cours de lecture…' : 'Lance League of Legends' }}
        </h2>
        <div v-if="account" class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span class="inline-flex h-6 items-center rounded-1 bg-night-2 px-2 text-[12px] font-semibold text-on-night">
            Niveau <span class="fig ml-1">{{ account.level }}</span>
          </span>
          <span v-if="xp" class="flex items-center gap-2 text-[12px] text-on-night-2" :title="`${xp.since} / ${xp.total} XP`">
            <span class="h-1.5 w-20 overflow-hidden rounded-full bg-night-2 sm:w-28" aria-hidden="true">
              <span class="block h-full rounded-full bg-on-night-blue" :style="{ width: `${xp.share}%` }" />
            </span>
            <span class="whitespace-nowrap"><span class="fig">{{ xp.share }} %</span> vers le niveau {{ account.level + 1 }}</span>
          </span>
          <span v-if="challenges" class="text-[12px] text-on-night-2">{{ challenges }}</span>
        </div>
      </div>
      <div class="flex w-full flex-wrap items-center justify-between gap-2 md:w-auto md:shrink-0 md:flex-col md:items-end">
        <NuxtLink
          v-if="player"
          :to="`/summoner/${player.id}`"
          class="inline-flex h-8 items-center gap-1.5 rounded-2 border border-on-night-line bg-night/80 px-3 text-[12.5px] font-semibold text-on-night no-underline transition-colors duration-[120ms] ease-out hover:bg-night-2"
        >
          Profil JungleDiff
          <Icon name="lucide:arrow-right" class="size-3.5" aria-hidden="true" />
        </NuxtLink>
        <span class="type-mono text-[11.5px] text-on-night-2">App v{{ status.appVersion }}</span>
      </div>
    </div>
  </section>
</template>
