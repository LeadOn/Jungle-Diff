<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { isAbortError } from '~/lib/types/error'
import { NUZLOL_MODE_LABELS, nuzlolPc, nuzlolShortName, nuzlolTeam } from '~/utils/lol-nuzlol'
import type { LoLNuzlolRunDto, LoLNuzlolTradeChampionDto, LoLNuzlolTradeOfferRequest, LoLNuzlolTradePartnerDto } from '~/lib/types'
import NuzlolModal from './NuzlolModal.vue'
import NuzlolPortrait from './NuzlolPortrait.vue'

/**
 * Offering a trade: another player's run of the same queue, the champion asked, the champion given, gold on either
 * side. The API judges the offer (a champion already held, an egg parent, the wait): its refusal shows as a toast and
 * the dialog stays open; it closes once the offer is sent.
 */
const props = defineProps<{
  dto: LoLNuzlolRunDto
  busy?: boolean
  offer: (request: LoLNuzlolTradeOfferRequest) => Promise<boolean>
}>()

const emit = defineEmits<{ close: [] }>()

const api = useGameOnLol()
const requests = new AbortController()
const partners = shallowRef<LoLNuzlolTradePartnerDto[] | null>(null)
const loadError = ref(false)

const partnerId = ref<number | null>(null)
const want = ref<string | null>(null)
const give = ref<string | null>(null)
const giveGold = ref(0)
const wantGold = ref(0)

const run = computed(() => props.dto.run)
const partner = computed(() => partners.value?.find(p => p.runId === partnerId.value) ?? null)
const mine = computed(() => [...nuzlolTeam(run.value), ...nuzlolPc(run.value)].filter(c => c.status === 'alive'))
// What may be asked: the partner's living champions. One it gave away (`place: 'traded'`) is never offered.
const offered = computed(() => partner.value?.champions.filter(c => c.place !== 'traded') ?? [])
const wanted = computed(() => offered.value.find(c => c.uid === want.value) ?? null)
const given = computed(() => mine.value.find(c => c.uid === give.value) ?? null)
const ready = computed(() => !!partner.value && !!wanted.value && !!given.value && !props.busy)

onMounted(async () => {
  try {
    partners.value = await api.getNuzlolTradePartners(run.value.id, requests.signal)
  } catch (error) {
    if (!isAbortError(error)) loadError.value = true
  }
})
onBeforeUnmount(() => requests.abort())

const pickPartner = (p: LoLNuzlolTradePartnerDto) => {
  partnerId.value = p.runId
  want.value = null
  wantGold.value = 0
}

const clampGold = (raw: string, max: number) => {
  const value = Math.round(Number(raw))
  return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0
}

const portraitName = (c: LoLNuzlolTradeChampionDto) => c.nickname || c.name

const send = async () => {
  if (!ready.value || !partner.value || !wanted.value || !given.value) return
  const sent = await props.offer({ toRunId: partner.value.runId, give: given.value.uid, want: wanted.value.uid, giveGold: giveGold.value, wantGold: wantGold.value })
  if (sent) emit('close')
}
</script>

<template>
  <NuzlolModal size="xl" @close="emit('close')">
    <template #default="{ titleId }">
      <div class="flex flex-col gap-5 p-5 md:p-6">
        <header class="flex flex-col gap-1 pr-10">
          <p class="nz-kicker m-0 text-nz-gold">Échange · {{ NUZLOL_MODE_LABELS[run.mode] }}</p>
          <h2 :id="titleId" class="nz-title m-0 text-[36px]">Proposer un échange</h2>
          <p class="m-0 text-[13px] text-nz-muted">
            Un champion contre un champion, de l’or en plus de chaque côté si vous voulez. Il arrive avec son niveau, ses builds et ses runes, mais repart de zéro en affinité.
          </p>
        </header>

        <p v-if="loadError" class="m-0 rounded-1 border border-nz-red/40 bg-nz-red/8 px-3 py-2.5 text-[13px] text-nz-red-ink">Les runs des autres joueurs n’ont pas pu être lues.</p>
        <p v-else-if="!partners" class="m-0 text-[13px] text-nz-muted">Lecture des runs des autres joueurs…</p>
        <p v-else-if="!partners.length" class="m-0 rounded-1 border border-nz-line-2 bg-nz-bg-2 px-3 py-2.5 text-[13px] text-nz-text-2">
          Personne d’autre ne joue une run {{ NUZLOL_MODE_LABELS[run.mode] }} en ce moment.
        </p>

        <template v-else>
          <section class="flex flex-col gap-2">
            <h3 class="nz-label m-0 text-[13px] text-nz-muted">Avec qui ?</h3>
            <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
              <li v-for="p in partners" :key="p.runId">
                <button
                  type="button"
                  class="nz-chip cursor-pointer gap-2 py-1.5 disabled:cursor-not-allowed disabled:opacity-50"
                  :class="p.runId === partnerId ? '!border-nz-gold text-nz-gold-2' : 'text-nz-text-2 hover:text-nz-text'"
                  :aria-pressed="p.runId === partnerId"
                  :disabled="p.tradeWait > 0"
                  @click="pickPartner(p)"
                >
                  <b>{{ p.player.nickname }}</b>
                  <span class="text-nz-muted">run #{{ p.number }}</span>
                  <span v-if="p.tradeWait > 0" class="text-nz-amber">échange dans {{ p.tradeWait }} game{{ p.tradeWait > 1 ? 's' : '' }}</span>
                </button>
              </li>
            </ul>
          </section>

          <div v-if="partner" class="grid gap-5 md:grid-cols-2">
            <section class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[13px] text-nz-muted">Tu demandes à {{ partner.player.nickname }}</h3>
              <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2 p-0">
                <li v-for="c in offered" :key="c.uid">
                  <button type="button" class="block w-full cursor-pointer border-0 bg-transparent p-0" :aria-pressed="c.uid === want" @click="want = c.uid">
                    <NuzlolPortrait :champion-id="c.championId" :skin-num="c.skinNum" :name="portraitName(c)" :sub="c.place === 'pc' ? 'PC' : c.build ?? undefined" :level="c.level" :shiny="c.shiny" size="sm" fluid :selected="c.uid === want" />
                  </button>
                </li>
              </ul>
              <label class="flex items-center gap-2 text-[13px] text-nz-text-2">
                <span>Et</span>
                <input type="number" min="0" :max="partner.gold" :value="wantGold" class="nz-input h-8 w-24" @change="wantGold = clampGold(($event.target as HTMLInputElement).value, partner.gold)">
                <span>or en plus <span class="text-nz-muted">(il en a {{ partner.gold }})</span></span>
              </label>
            </section>

            <section class="flex flex-col gap-2">
              <h3 class="nz-label m-0 text-[13px] text-nz-muted">Tu donnes</h3>
              <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-2 p-0">
                <li v-for="c in mine" :key="c.uid">
                  <button type="button" class="block w-full cursor-pointer border-0 bg-transparent p-0" :aria-pressed="c.uid === give" @click="give = c.uid">
                    <NuzlolPortrait :champion-id="c.championId" :skin-num="c.skinNum" :name="nuzlolShortName(c)" :sub="run.pc.includes(c.uid) ? 'PC' : c.build ?? undefined" :level="c.level" :shiny="c.shiny" size="sm" fluid :selected="c.uid === give" />
                  </button>
                </li>
              </ul>
              <label class="flex items-center gap-2 text-[13px] text-nz-text-2">
                <span>Et</span>
                <input type="number" min="0" :max="run.gold" :value="giveGold" class="nz-input h-8 w-24" @change="giveGold = clampGold(($event.target as HTMLInputElement).value, run.gold)">
                <span>or en plus <span class="text-nz-muted">(tu en as {{ run.gold }})</span></span>
              </label>
            </section>
          </div>

          <footer v-if="partner" class="flex flex-wrap items-center justify-between gap-3 border-t border-nz-line pt-4">
            <p class="m-0 text-[13.5px] text-nz-text-2">
              <template v-if="wanted && given">
                <b class="text-nz-text">{{ nuzlolShortName(given) }}</b><template v-if="giveGold"> + {{ giveGold }} or</template>
                contre <b class="text-nz-text">{{ portraitName(wanted) }}</b><template v-if="wantGold"> + {{ wantGold }} or</template>.
                {{ partner.player.nickname }} pourra accepter ou refuser.
              </template>
              <template v-else>Choisis le champion demandé et celui que tu donnes.</template>
            </p>
            <button type="button" class="nz-btn" :disabled="!ready" @click="send">Envoyer l’offre</button>
          </footer>
        </template>
      </div>
    </template>
  </NuzlolModal>
</template>
