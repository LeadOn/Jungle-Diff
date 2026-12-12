<script setup lang="ts">
import { computed, ref } from 'vue'
import { useNuzlolVoice } from '~/composables/useNuzlolVoice'
import type { LoLNuzlolStarterOption } from '~/lib/types'
import { nuzlolLoadingArt } from '~/utils/lol-nuzlol'
import NuzlolKit from './NuzlolKit.vue'
import NuzlolOwnedNote from './NuzlolOwnedNote.vue'
import NuzlolOwnedTag from './NuzlolOwnedTag.vue'

/**
 * The three starters, dealt face down and revealed one at a time, each with its voice line. The
 * draw itself happened on the API when the run was created: revealing only turns the cards. A
 * revealed card says whether the account owns the champion in League (`leagueOwned`), like the
 * wheel and the team.
 */
const props = withDefaults(defineProps<{
  options: LoLNuzlolStarterOption[]
  canEdit: boolean
  busy?: boolean
  /** `dto.ownedChampions`: keys owned in League, `null` while unknown, absent from an older API. */
  leagueOwned?: string[] | null
  /** The run owner's nickname, named in the tooltips of a run read by someone else. */
  owner?: string | null
}>(), {
  busy: false,
  leagueOwned: undefined,
  owner: null,
})

const emit = defineEmits<{
  choose: [index: number, nickname: string]
}>()

const voice = useNuzlolVoice()
const revealed = ref(props.canEdit ? 0 : props.options.length)
const picked = ref<number | null>(null)
const nickname = ref('')

const allRevealed = computed(() => revealed.value >= props.options.length)

const league = computed(() => (props.leagueOwned ? new Set(props.leagueOwned) : null))
const ownsInLeague = (key: string): boolean | null | undefined => {
  if (props.leagueOwned === undefined) return undefined
  return league.value ? league.value.has(key) : null
}

const revealNext = () => {
  const option = props.options[revealed.value]
  if (!option) return
  revealed.value++
  voice.play(option.key)
}

const pick = (index: number) => {
  if (!props.canEdit || !allRevealed.value) return
  picked.value = index
  voice.play(props.options[index]?.key)
}

// Data Dragon lacks the loading art of some recent skins: fall back to the base skin, then to nothing.
const onArtError = (event: Event, championId: string) => {
  const img = event.target as HTMLImageElement
  const base = nuzlolLoadingArt(championId, 0)
  if (img.src !== base) img.src = base
  else img.classList.add('invisible')
}

const confirm = () => {
  if (picked.value == null) return
  emit('choose', picked.value, nickname.value.trim())
}
</script>

<template>
  <section aria-labelledby="nz-starter-title" class="flex flex-col gap-7">
    <div class="flex flex-wrap items-end justify-between gap-5">
      <div>
        <p class="nz-kicker m-0 text-nz-red">Début de l’aventure</p>
        <h2 id="nz-starter-title" class="nz-title m-0 mt-2 text-nz-text">Choisis ton starter</h2>
        <p class="m-0 mt-2 max-w-[60ch] text-[14.5px] text-nz-text-2">
          Trois champions tirés au sort. Celui que tu prends est le seul jouable au départ : les autres se gagnent en capturant.
        </p>
        <NuzlolOwnedNote :owned-champions="leagueOwned" :can-edit="canEdit" class="mt-2" />
      </div>
      <button v-if="canEdit && !allRevealed" type="button" class="nz-btn" @click="revealNext">
        <Icon name="lucide:eye" class="size-4" />
        Révéler le {{ revealed === 0 ? '1er' : `${revealed + 1}e` }}
      </button>
    </div>

    <div class="flex flex-wrap justify-center gap-[clamp(18px,2vw,40px)] [perspective:1600px]">
      <article
        v-for="(option, index) in options"
        :key="option.key"
        class="relative aspect-[308/500] w-[clamp(232px,28vw,330px)] overflow-hidden rounded-2 border bg-nz-deep transition-[transform,border-color,box-shadow,opacity] duration-200 ease-out"
        :class="[
          index >= revealed ? 'border-nz-line-2'
          : picked === index ? '-translate-y-1.5 border-nz-red nz-glow-red'
            : option.shiny ? 'nz-shiny-frame'
              : 'border-nz-line-2',
          picked != null && picked !== index ? 'opacity-55' : '',
          index < revealed && canEdit && allRevealed && picked !== index ? 'hover:-translate-y-1.5 hover:border-nz-gold hover:nz-lift' : '',
        ]"
      >
        <div v-if="index < revealed" class="nz-flip absolute inset-0">
          <button
            type="button"
            class="absolute inset-0 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-default"
            :disabled="!canEdit || !allRevealed"
            :aria-pressed="picked === index"
            :aria-label="`Choisir ${option.name}`"
            data-photo
            @click="pick(index)"
          >
            <img
              :src="nuzlolLoadingArt(option.championId, option.skinNum)"
              :alt="option.name"
              class="absolute inset-0 size-full object-cover object-[50%_12%]"
              @error="onArtError($event, option.championId)"
            >
            <span v-if="option.shiny" class="nz-holo absolute inset-0" aria-hidden="true" />
            <span class="nz-art-fade-both absolute inset-0" aria-hidden="true" />
          </button>
          <span v-if="option.shiny" class="nz-shiny-tag pointer-events-none absolute top-3 right-3 z-10">
            <Icon name="lucide:sparkles" class="size-3" aria-hidden="true" /> Shiny
          </span>
          <div class="pointer-events-none absolute inset-x-3.5 top-3.5 z-10 flex flex-col gap-1">
            <strong class="nz-cond text-[34px] text-nz-text">{{ option.name }}</strong>
            <span class="text-[12.5px] text-nz-text-2">{{ option.title }}</span>
            <NuzlolOwnedTag :owned="ownsInLeague(option.key)" :owner="owner" class="mt-1 bg-nz-deep/80" />
          </div>
          <div class="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2">
            <span class="nz-label text-nz-gold-2">{{ option.skinPending ? 'Skin tiré dès que le client LoL est lu' : option.skinName }}</span>
            <NuzlolKit :kit="option.kit" :archetype="option.build" tone="night" />
            <button
              type="button"
              class="nz-tag pointer-events-auto w-fit cursor-pointer text-nz-gold-2 hover:border-nz-gold"
              @click="voice.play(option.key)"
            >
              <Icon name="lucide:volume-2" class="size-3" />
              Réécouter
            </button>
          </div>
        </div>

        <!-- Face down. The next card to turn is a button; the others wait their turn. -->
        <component
          :is="canEdit && index === revealed ? 'button' : 'div'"
          v-else
          :type="canEdit && index === revealed ? 'button' : undefined"
          class="nz-card-back absolute inset-0 flex flex-col items-center justify-center gap-3 border-0 p-0"
          :class="canEdit && index === revealed ? 'nz-wait cursor-pointer' : 'opacity-80'"
          @click="canEdit && index === revealed ? revealNext() : undefined"
        >
          <img src="~/assets/img/JungleDiff_Logo.png" alt="" class="w-[34%] object-contain drop-shadow-[0_0_14px_var(--nz-red)]">
          <b class="nz-cond text-[22px] tracking-[0.3em] text-nz-gold">Carte {{ index + 1 }}</b>
          <em v-if="canEdit && index === revealed" class="nz-label animate-[nz-pulse_1.6s_ease-in-out_infinite] text-nz-gold-2 not-italic">Cliquer pour révéler</em>
        </component>
      </article>
    </div>

    <!-- The nickname belongs to the champion picked, so its bar only comes once one is. -->
    <p v-if="canEdit && allRevealed && picked == null" class="nz-label m-0 text-center text-[13px] text-nz-muted">
      Clique un champion pour le choisir
    </p>
    <form
      v-else-if="canEdit && allRevealed && picked != null"
      :key="picked"
      class="nz-panel mx-auto flex w-full max-w-[860px] flex-wrap items-end justify-center gap-3 px-5 py-4 animate-[nz-rise_200ms_ease-out]"
      @submit.prevent="confirm"
    >
      <label class="flex min-w-[220px] flex-1 flex-col gap-1.5">
        <span class="nz-label text-nz-muted">Surnom de {{ options[picked]?.name }} (facultatif)</span>
        <input v-model="nickname" maxlength="24" placeholder="Comme dans un Nuzlocke" class="nz-input">
      </label>
      <button type="submit" class="nz-btn" :disabled="busy" :aria-busy="busy || undefined">
        Partir avec {{ options[picked]?.name }}
      </button>
    </form>
  </section>
</template>

<style scoped>
/* A card turning face up: a half turn on its axis, then a short gold glow. */
.nz-flip {
  animation: nz-flip 700ms ease-in-out both, nz-flip-glow 1.4s ease-out 300ms both;
}

@keyframes nz-flip {
  0% { transform: rotateY(90deg) scale(1.04); opacity: 0.4; }
  100% { transform: rotateY(0deg); opacity: 1; }
}

@keyframes nz-flip-glow {
  0% { box-shadow: inset 0 0 0 0 transparent; }
  25% { box-shadow: inset 0 0 60px 4px color-mix(in oklch, var(--nz-gold-2) 55%, transparent); }
  100% { box-shadow: inset 0 0 0 0 transparent; }
}

/* The next card to turn breathes until it is clicked. */
.nz-wait {
  animation: nz-wait 1.8s ease-in-out infinite;
}

@keyframes nz-wait {
  50% { box-shadow: inset 0 0 0 1px var(--nz-gold), inset 0 0 0 7px var(--nz-deep), inset 0 0 50px color-mix(in oklch, var(--nz-gold) 35%, transparent); }
}
</style>
