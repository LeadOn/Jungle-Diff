<script setup lang="ts">
import { computed } from 'vue'
import { getChampionIconUrl, getItemIconUrl } from '~/utils/ddragon'
import { nuzlolPlainText } from '~/utils/lol-nuzlol'
import type { LoLNuzlolLiveBuild } from '~/lib/types'
import { useNuzlolStore } from '~/stores/nuzlol'

/**
 * The build overlay: the items the champion played may hold during the game, in three grids side by side — its
 * six imposed items and the second build of level 8 (3 × 2 each, like the in-game inventory), then the extra
 * items its levels unlocked (one per level from level 2, nine at level 10: 3 × 3, in gold). Up to 21 icons fit the
 * default window. Runes and summoner spells are left out on purpose: the player sets them before the game, the
 * items are what goes wrong in it. Sized in `em` off the window (`NuzlolOverlay`), so resizing the window scales
 * it. Without a build (placing the overlays before any game), the empty inventory.
 *
 * `compact` is the overlay at rest: the champion and its six items on one line, and how many more its levels
 * allow — the whole card opens when the mouse rests on it.
 */
const props = defineProps<{
  build: LoLNuzlolLiveBuild | null
  version: string
  compact?: boolean
}>()

const store = useNuzlolStore()

interface ItemGroup {
  key: string
  label: string
  items: number[]
  extra: boolean
}

const groups = computed<ItemGroup[]>(() => {
  const build = props.build
  if (!build) {
    return []
  }
  const known = (ids: number[] | undefined) => (ids ?? []).filter(id => id > 0)
  return [
    { key: 'kit', label: 'Build', items: known(build.kit.items), extra: false },
    { key: 'kit2', label: 'Niv. 8', items: known(build.kit2?.items), extra: false },
    { key: 'extra', label: 'En plus', items: known(build.extraItems), extra: true },
  ].filter(group => group.items.length > 0)
})

const kitItems = computed(() => groups.value.find(group => group.key === 'kit')?.items ?? [])
/** The items allowed besides the six: the level-8 build and the extra items. */
const moreItems = computed(() => groups.value.filter(group => group.key !== 'kit').reduce((sum, group) => sum + group.items.length, 0))

const championIcon = computed(() => (props.build && props.version ? getChampionIconUrl(props.build.championId, props.version) : ''))
const itemIcon = (id: number) => (props.version ? getItemIconUrl(id, props.version) : '')
const itemName = (id: number) => nuzlolPlainText(store.meta?.items.find(item => item.id === id)?.name ?? `Objet ${id}`)
</script>

<template>
  <section
    v-if="compact"
    class="flex max-w-full flex-wrap items-center gap-[0.2em] rounded-2 border border-nz-gold/45 bg-nz-deep/85 p-[0.3em] text-[clamp(9px,min(4.5cqw,9cqh),26px)] text-nz-text"
    :aria-label="`Build imposé${build ? ` : ${build.name}` : ''}`"
  >
    <img v-if="championIcon" :src="championIcon" alt="" class="mr-[0.15em] size-[1.9em] shrink-0 rounded-1 border border-nz-gold/60 bg-nz-deep">
    <span v-if="build?.shiny" class="nz-shiny-tag">Shiny</span>
    <span v-else-if="!kitItems.length" class="nz-cond px-[0.2em] text-[0.8em] tracking-[0.12em] text-nz-muted uppercase">Libre</span>
    <template v-else>
      <img
        v-for="id in kitItems"
        :key="`compact-${id}`"
        :src="itemIcon(id)"
        :alt="itemName(id)"
        class="size-[1.7em] shrink-0 rounded-1 border border-nz-line-2 bg-nz-deep"
      >
      <span v-if="moreItems" class="nz-cond px-[0.2em] text-[0.8em] text-nz-gold">+{{ moreItems }}</span>
    </template>
  </section>
  <section
    v-else
    class="flex max-h-full max-w-full flex-col gap-[0.45em] overflow-hidden rounded-2 border border-nz-gold/45 bg-nz-deep/85 px-[0.6em] py-[0.5em] text-[clamp(9px,min(4.5cqw,9cqh),26px)] text-nz-text"
    aria-label="Build imposé"
  >
    <header class="flex min-w-0 items-center gap-[0.5em]">
      <img v-if="championIcon" :src="championIcon" alt="" class="size-[2.1em] shrink-0 rounded-1 border border-nz-gold/60 bg-nz-deep">
      <span v-else class="size-[2.1em] shrink-0 rounded-1 border border-dashed border-nz-line-2 bg-nz-deep" aria-hidden="true" />
      <span class="flex min-w-0 flex-col gap-[0.15em]">
        <span class="nz-cond truncate text-[1.1em] uppercase">{{ build?.name ?? 'Ton champion' }}</span>
        <span class="nz-cond truncate text-[0.66em] tracking-[0.12em] text-nz-muted uppercase">
          <template v-if="build">Niv. {{ build.level }}<template v-if="build.archetype"> · {{ build.archetype }}</template></template>
          <template v-else>Build imposé</template>
        </span>
      </span>
      <span v-if="build?.shiny" class="nz-shiny-tag ml-auto shrink-0">Shiny</span>
    </header>

    <p v-if="build?.shiny" class="m-0 text-[0.8em] text-nz-text-2">Un shiny joue ce qu’il veut : rien d’imposé.</p>
    <p v-else-if="build && !groups.length" class="m-0 text-[0.75em] text-nz-muted">Aucun objet imposé.</p>
    <div v-else class="flex items-start gap-[0.6em]">
      <template v-if="build">
        <div v-for="group in groups" :key="group.key" class="flex flex-col gap-[0.25em]">
          <span
            class="nz-cond text-[0.6em] leading-none tracking-[0.14em] uppercase"
            :class="group.extra ? 'text-nz-gold' : 'text-nz-muted'"
          >{{ group.label }}</span>
          <div class="grid grid-cols-3 gap-[0.15em]">
            <img
              v-for="id in group.items"
              :key="`${group.key}-${id}`"
              :src="itemIcon(id)"
              :alt="group.extra ? `En plus : ${itemName(id)}` : itemName(id)"
              class="size-[2em] rounded-1 border bg-nz-deep"
              :class="group.extra ? 'border-nz-gold' : 'border-nz-line-2'"
            >
          </div>
        </div>
      </template>
      <div v-else class="flex flex-col gap-[0.25em]" aria-hidden="true">
        <span class="nz-cond text-[0.6em] leading-none tracking-[0.14em] text-nz-muted uppercase">Build</span>
        <div class="grid grid-cols-3 gap-[0.15em]">
          <span v-for="n in 6" :key="`slot-${n}`" class="size-[2em] rounded-1 border border-dashed border-nz-line-2 bg-nz-deep" />
        </div>
      </div>
    </div>
  </section>
</template>
