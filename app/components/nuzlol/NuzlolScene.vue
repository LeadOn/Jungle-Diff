<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useNuzlolStore } from '~/stores/nuzlol'
import { getChampionIconUrl } from '~/utils/ddragon'
import { NUZLOL_MODE_LABELS, NUZLOL_STATUS_LABELS } from '~/utils/lol-nuzlol'
import { NUZLOL_SCENE_HEIGHT, type NuzlolSceneArt, type NuzlolSceneModel, nuzlolScene } from '~/utils/lol-nuzlol-scene'
import type { LoLNuzlolGameEvent, LoLNuzlolRunState } from '~/lib/types'
import '~/assets/css/nuzlol-scene.css'

/**
 * The run's mountain, the standalone app's centrepiece: a trail scrolled sideways over the game
 * client's own paintings, one medallion per game, weather from the last results, and the road on to
 * the Challenger summit. The markup comes from `nuzlolScene` (`lol-nuzlol-scene.ts`); this component
 * scales it to its height, cross-fades the painting of the stretch in view, wires the drag and the
 * wheel, and turns a click on a step into `game`.
 */
const props = defineProps<{
  run: LoLNuzlolRunState
  /** What the next games are worth (`dto.upcoming`), drawn on the steps ahead. */
  upcoming?: (LoLNuzlolGameEvent | null)[]
}>()

const emit = defineEmits<{
  game: [no: number]
}>()

const store = useNuzlolStore()
const scene = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)

const icon = (championId: string) => (store.meta?.version ? getChampionIconUrl(championId, store.meta.version) : '')

/**
 * What the mountain is drawn from. A re-read brings a new run object every minute, most often the same run: the markup
 * is only rebuilt, and the SVG only replaced, when one of these changed.
 */
const sceneKey = computed(() => {
  const r = props.run
  return JSON.stringify([
    r.id, r.number, r.playerId, r.mode, r.status, r.startedOn, r.rank, r.mmr, r.streak, r.validGames, r.rounds, r.rules,
    r.team, r.champions, r.games, r.wheels, r.badges, props.upcoming ?? null, store.meta?.version ?? null,
  ])
})
// SVG ids are document-wide: the scene's own (`nzs-…`, clip paths and gradients) get this instance's prefix.
const idPrefix = useId()
const scoped = (html: string) => html.replace(/(id="|url\(#|href="#)nzs-/g, `$1${idPrefix}-nzs-`)
let built: { key: string, model: NuzlolSceneModel } | null = null
const model = computed(() => {
  const key = sceneKey.value
  if (built?.key !== key) {
    const drawn = nuzlolScene(props.run, { icon, upcoming: props.upcoming })
    built = { key, model: { ...drawn, art: scoped(drawn.art), track: scoped(drawn.track), weatherHtml: scoped(drawn.weatherHtml) } }
  }
  return built.model
})
const art = ref<NuzlolSceneArt>(model.value.artKey)

let scale = 1
const layout = () => {
  const el = scene.value
  const tr = track.value
  if (!el || !tr) return
  scale = el.clientHeight / NUZLOL_SCENE_HEIGHT
  const svg = tr.querySelector<SVGSVGElement>('svg')
  if (svg) {
    svg.style.width = `${model.value.width * scale}px`
    svg.style.height = `${el.clientHeight}px`
  }
}

/** The painting behind the trail is the one of the stretch in the middle of the view. */
const updateArt = () => {
  const tr = track.value
  if (!tr) return
  const x = (tr.scrollLeft + tr.clientWidth / 2) / scale
  let next = model.value.artKey
  for (const zone of model.value.artZones) if (zone.x <= x) next = zone.art
  art.value = next
}

// The last step stands at 40 % of the view: what is ahead (the next games' events) gets the larger part.
const focusLeft = () => Math.max(0, model.value.focusX * scale - (track.value?.clientWidth ?? 0) * 0.4)

// Whether the view has been placed on the last step with the scene at its size. Mounted before its
// styles apply (a first load under `nuxt dev`), the scene has no height yet: the resize that follows places it.
let placed = false

const focus = (smooth: boolean) => {
  const tr = track.value
  if (!tr) return
  const left = focusLeft()
  if (smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) tr.scrollTo({ left, behavior: 'smooth' })
  else tr.scrollLeft = left
  placed = scale > 0 && tr.clientWidth > 0
  updateArt()
}

// A re-read redraws the markup: lay it out again, keep the reader where they were, and glide to a new step. The
// watcher runs before the render (`flush: 'pre'`): once the new SVG is in, without the width `layout` gives it, the
// track has already clamped its scroll back to the start.
watch(model, async (next, prev) => {
  const keep = track.value?.scrollLeft ?? 0
  await nextTick()
  layout()
  rove()
  if (prev && next.focusX > prev.focusX) focus(true)
  else if (track.value) {
    track.value.scrollLeft = keep
    updateArt()
  }
}, { flush: 'pre' })

// Drag to pan; a drag never counts as a click on a step.
let down: { x: number, left: number, moved: boolean } | null = null
const onPointerDown = (event: PointerEvent) => {
  if (event.button !== 0 || !track.value) return
  down = { x: event.clientX, left: track.value.scrollLeft, moved: false }
}
const onPointerMove = (event: PointerEvent) => {
  if (!down || !track.value) return
  const dx = event.clientX - down.x
  if (!down.moved && Math.abs(dx) < 6) return
  down.moved = true
  track.value.classList.add('drag')
  track.value.scrollLeft = down.left - dx
}
let dragged = false
const onPointerUp = () => {
  dragged = !!down?.moved
  down = null
  track.value?.classList.remove('drag')
}

/** A vertical wheel walks the trail, until it reaches an end: then the page scrolls as usual. */
const onWheel = (event: WheelEvent) => {
  const tr = track.value
  if (!tr || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
  const max = tr.scrollWidth - tr.clientWidth
  if ((event.deltaY < 0 && tr.scrollLeft <= 0) || (event.deltaY > 0 && tr.scrollLeft >= max - 1)) return
  tr.scrollLeft += event.deltaY
  event.preventDefault()
}

const stepOf = (target: EventTarget | null): number | null => {
  const node = target instanceof Element ? target.closest<SVGGElement>('.sc-node') : null
  const no = node ? Number(node.dataset.no) : Number.NaN
  return Number.isFinite(no) ? no : null
}
const onClick = (event: MouseEvent) => {
  if (dragged) {
    dragged = false
    return
  }
  const no = stepOf(event.target)
  if (no != null) emit('game', no)
}
/**
 * The steps are one tab stop (a roving tabindex): the latest game, or the one last reached; the arrows move along the
 * trail, Home and End to its ends, Enter or Space opens the game.
 */
let rovingNo: number | null = null
const steps = () => [...(track.value?.querySelectorAll<SVGGElement>('.sc-node[data-no]') ?? [])]
  .sort((a, b) => Number(a.dataset.no) - Number(b.dataset.no))
const rove = () => {
  const all = steps()
  const current = all.find(n => Number(n.dataset.no) === rovingNo) ?? all[all.length - 1]
  for (const n of all) n.setAttribute('tabindex', n === current ? '0' : '-1')
}
const onKey = (event: KeyboardEvent) => {
  const no = stepOf(event.target)
  if (no == null) return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('game', no)
    return
  }
  const all = steps()
  const at = all.findIndex(n => Number(n.dataset.no) === no)
  const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: all.length - 1 }[event.key]
  const target = next === undefined ? undefined : all[Math.max(0, Math.min(all.length - 1, next))]
  if (!target) return
  event.preventDefault()
  rovingNo = Number(target.dataset.no)
  rove()
  target.focus()
}

let observer: ResizeObserver | null = null
onMounted(() => {
  layout()
  rove()
  focus(false)
  observer = new ResizeObserver(() => {
    layout()
    if (placed) updateArt()
    else focus(false)
  })
  if (scene.value) observer.observe(scene.value)
  window.addEventListener('pointerup', onPointerUp)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('pointerup', onPointerUp)
})

const statusLabel = computed(() => NUZLOL_STATUS_LABELS[props.run.status].toUpperCase())
</script>

<template>
  <section
    ref="scene"
    class="nz-scene"
    :data-weather="model.weather"
    :data-biome="model.biomeKey"
    :data-art="art"
    aria-label="La montagne : chaque game est une étape du sentier"
  >
    <!-- eslint-disable vue/no-v-html -- markup built by lol-nuzlol-scene.ts from numbers and escaped texts -->
    <div class="contents" aria-hidden="true" v-html="model.art" />
    <!-- eslint-enable vue/no-v-html -->
    <div class="sc-vignette" aria-hidden="true" />
    <!-- eslint-disable vue/no-v-html -- markup built by lol-nuzlol-scene.ts from numbers and escaped texts -->
    <div
      ref="track"
      class="sc-track"
      @scroll.passive="updateArt"
      @wheel="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @click="onClick"
      @keydown="onKey"
      v-html="model.track"
    />
    <div class="contents" aria-hidden="true" v-html="model.weatherHtml" />
    <!-- eslint-enable vue/no-v-html -->

    <!-- The ruler: ranks and altitudes on the left, and where the run stands. -->
    <div class="pointer-events-none absolute inset-y-0 left-0 z-[3] w-[150px] border-r-2 border-nz-teal/50 bg-gradient-to-r from-nz-deep/80 via-nz-deep/45 to-transparent max-sm:hidden" aria-hidden="true">
      <div
        v-for="tick in model.ticks"
        :key="tick.top"
        class="nz-label absolute inset-x-0 grid -translate-y-1/2 pl-3.5 text-[11.5px] leading-[1.25] text-nz-text/80 before:absolute before:top-1/2 before:left-0 before:h-px before:w-[9px] before:bg-nz-text/60 before:content-['']"
        :style="{ top: tick.top }"
      >
        <span>{{ tick.label }}</span>
        <span class="text-[10.5px] text-nz-muted">{{ tick.altitude }}</span>
      </div>
      <div
        class="nz-label absolute left-2 grid max-w-[168px] -translate-y-1/2 rounded-[3px] bg-nz-gold py-1.5 pr-2.5 pl-4 text-[11px] leading-[1.25] text-nz-on-gold [clip-path:polygon(9px_0,100%_0,100%_100%,9px_100%,0_50%)]"
        :style="{ top: model.here.top }"
      >
        <b>Vous êtes ici</b>
        <span>{{ model.here.label }}</span>
      </div>
    </div>

    <div class="pointer-events-none absolute top-3.5 left-3.5 z-[4] min-w-[170px] rounded-2 border border-nz-white/10 bg-nz-deep/72 px-[15px] py-[11px] backdrop-blur-sm sm:left-[164px]">
      <p class="nz-label m-0 text-nz-muted">Run #{{ run.number }} · {{ NUZLOL_MODE_LABELS[run.mode] }} · {{ statusLabel }}</p>
      <p class="nz-cond mt-1 mb-1 text-[28px] leading-[1.05] tracking-[0.02em] text-[var(--tier,var(--nz-text))]" :style="model.rankColor ? { '--tier': model.rankColor } : undefined">{{ model.rankLabel }}</p>
      <p class="nz-label m-0 text-[11px] leading-[1.45] text-nz-text/85">{{ model.sub }}</p>
      <p class="mt-1.5 mb-0 text-[13px] font-semibold italic leading-[1.2] text-nz-gold-2">{{ model.biomeLabel }}</p>
      <p v-if="model.mmr" class="nz-label mt-1.5 mb-0 text-nz-text-2">{{ model.mmr }}</p>
    </div>

    <p class="nz-label pointer-events-none absolute right-3.5 bottom-4 z-[4] m-0 rounded-1 border border-nz-white/12 bg-nz-deep/72 px-2.5 py-1.5 text-[11.5px]">
      Météo · {{ model.weatherLabel }}
    </p>
    <p class="nz-label pointer-events-none absolute bottom-4 left-1/2 z-[4] m-0 -translate-x-1/2 text-[11.5px] text-nz-white/55 max-md:hidden">
      Glisse ou fais défiler pour parcourir le sentier
    </p>
  </section>
</template>
