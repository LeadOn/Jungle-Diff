<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NuzlolOverlayBuild from '~/components/nuzlol/NuzlolOverlayBuild.vue'
import NuzlolOverlayDrop from '~/components/nuzlol/NuzlolOverlayDrop.vue'
import NuzlolOverlayItem from '~/components/nuzlol/NuzlolOverlayItem.vue'
import { useDesktopOverlay } from '~/composables/useDesktopOverlay'
import type { DesktopOverlayHit, DesktopOverlayKind } from '~/lib/types/desktop'
import { useNuzlolStore } from '~/stores/nuzlol'

/**
 * One in-game overlay, filling its window of the desktop app: nothing at all outside a NuzLoL game that counts
 * (the window is transparent and lets every click through to League), then its card — only when it has something
 * to say, at the place the player chose. At rest the card is compact and faint (`idleOpacity`, set on `/desktop`);
 * the mouse resting on it opens it up, whole and opaque, from the same corner. Both hug their content, the rest of
 * the window staying empty: the build keeps to the side of the window nearest the screen's edge, the two alerts sit
 * on its left and open to the right. The app follows the mouse, never the window: this page reports what it draws
 * (`reportHit`, at rest and open) and reads back whether it is hovered.
 *
 * A left click on it, once the mouse has opened it, lets the player move it (dragged anywhere) and resize it (by its corner) until the cursor
 * leaves it; the placement from `/desktop` does the same for all three at once, with a preview of those that only
 * show when needed. Opened, it has a close button (app 1.3.0): a click on it hides the overlay until the next game.
 * The click still goes through the window: the app tells it apart from the area this page reports for the button.
 */
const props = defineProps<{ kind: DesktopOverlayKind }>()

const MIN_WIDTH = 160
const MIN_HEIGHT = 64
const DEFAULT_IDLE_OPACITY = 0.3

const TITLES: Record<DesktopOverlayKind, string> = {
  build: 'Build imposé',
  drop: 'Drop sur kill',
  item: 'Objet hors build',
}

type AnchorX = 'start' | 'center' | 'end'
type AnchorY = 'start' | 'end'
const ANCHOR_X: Record<AnchorX, string> = { start: 'justify-start', center: 'justify-center', end: 'justify-end' }
const ANCHOR_Y: Record<AnchorY, string> = { start: 'items-start', end: 'items-end' }

const overlay = useDesktopOverlay()
const store = useNuzlolStore()
const inApp = ref(true)

const state = computed(() => overlay.state.value)
const arranging = computed(() => state.value?.arranging ?? false)
const moving = computed(() => state.value?.moving === props.kind)
const hovered = computed(() => state.value?.hovered === props.kind)
/** Drawn whole and opaque: under the mouse, being moved, or placed from `/desktop`. */
const open = computed(() => arranging.value || moving.value || hovered.value)
/** Its frame is up: dragged to move, by its corner to resize. */
const editable = computed(() => arranging.value || moving.value)
const idleOpacity = computed(() => state.value?.idleOpacity ?? DEFAULT_IDLE_OPACITY)
const enabled = computed(() => state.value?.enabled.includes(props.kind) ?? false)
/** Closed by the player for this game (app 1.3.0). */
const dismissed = computed(() => state.value?.dismissed?.includes(props.kind) ?? false)
/** The close button: on the card the mouse opened, from an app that knows it (1.3.0), never while moving it. */
const closable = computed(() => Array.isArray(state.value?.dismissed) && hovered.value && !editable.value)
const live = computed(() => state.value?.payload?.live ?? null)
const version = computed(() => live.value?.version || store.meta?.version || '')

/** Whether the card has something to say; while placing, an empty card stands in for it. */
const hasContent = computed(() => {
  const status = live.value
  if (!status) return false
  if (props.kind === 'build') return !!status.build
  if (props.kind === 'drop') return status.drops.length > 0
  return (status.itemWarning?.items.length ?? 0) > 0
})
const shown = computed(() => enabled.value && (arranging.value || (hasContent.value && !dismissed.value)))

// The card, compact or open, sits in a corner of the window and opens from it. The build keeps to the side
// nearest the edge of the screen (on the right, against the right edge); the two alerts sit on the left and open
// to the right, as the players asked. Vertically, the half of the screen decides: an overlay low on the screen
// opens upwards.
const anchor = ref<{ x: AnchorX, y: AnchorY }>({ x: 'start', y: 'start' })
const placeAnchor = () => {
  const screen = window.screen as Screen & { availLeft?: number, availTop?: number }
  if (!screen.availWidth || !screen.availHeight) return
  const x = (window.screenX - (screen.availLeft ?? 0) + window.innerWidth / 2) / screen.availWidth
  const y = (window.screenY - (screen.availTop ?? 0) + window.innerHeight / 2) / screen.availHeight
  const side: AnchorX = props.kind !== 'build' || x < 1 / 3 ? 'start' : x > 2 / 3 ? 'end' : 'center'
  const next = { x: side, y: y > 0.5 ? 'end' : 'start' } as const
  if (next.x !== anchor.value.x || next.y !== anchor.value.y) anchor.value = next
}

// What the card covers, compact or open, is all the mouse can open it from or keep it open over: reported to the
// app, `null` when it shows nothing. While it is moved or placed the whole window takes the mouse. Open, the close
// button sits astride the card's corner: the area covers it too, and the button is reported on its own.
const card = ref<HTMLElement | null>(null)
const closer = ref<HTMLElement | null>(null)
const area = (box: DOMRect): DesktopOverlayHit => ({ x: Math.floor(box.left), y: Math.floor(box.top), width: Math.ceil(box.width), height: Math.ceil(box.height) })
let reported = ''
const reportHit = () => {
  if (!inApp.value || (shown.value && editable.value)) return
  let hit: DesktopOverlayHit | null = null
  let close: DesktopOverlayHit | null = null
  if (shown.value) {
    const box = card.value?.getBoundingClientRect()
    if (!box?.width || !box.height) return
    hit = area(box)
    const button = closable.value ? closer.value?.getBoundingClientRect() : undefined
    if (button?.width && button.height) {
      close = area(button)
      const right = Math.max(hit.x + hit.width, close.x + close.width)
      const bottom = Math.max(hit.y + hit.height, close.y + close.height)
      const x = Math.min(hit.x, close.x)
      const y = Math.min(hit.y, close.y)
      hit = { x, y, width: right - x, height: bottom - y }
    }
  }
  const opened = shown.value && open.value
  const key = JSON.stringify([hit, opened, close])
  if (key === reported) return
  reported = key
  overlay.reportHit(hit, opened, close).catch((error: unknown) => {
    reported = ''
    console.error('[overlay] hover area not reported', error)
  })
}

let observer: ResizeObserver | null = null
const onWindowResize = () => {
  placeAnchor()
  reportHit()
}

onMounted(() => {
  inApp.value = !!window.__TAURI__
  if (!inApp.value) return
  overlay.follow().catch((error: unknown) => console.error('[overlay] state not followed', error))
  // Rune and item names, and the icons' version when the API's answer lacks it.
  store.fetchMeta().catch((error: unknown) => console.error('[overlay] NuzLoL meta unavailable', error))
  placeAnchor()
  observer = new ResizeObserver(() => reportHit())
  if (card.value) observer.observe(card.value)
  window.addEventListener('resize', onWindowResize)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', onWindowResize)
})

watch(card, (element, previous) => {
  if (previous) observer?.unobserve(previous)
  if (element) observer?.observe(element)
})
// A move ends with a state change: the window may sit elsewhere on the screen by then.
watch(state, placeAnchor)
watch([shown, open, editable, anchor, closable], reportHit, { flush: 'post' })

// Moving: the whole card moves the window (but its buttons), its corner resizes it.
const onDragStart = (event: PointerEvent) => {
  if (!editable.value || event.button !== 0) return
  if (event.target instanceof Element && event.target.closest('button, [data-resize]')) return
  overlay.drag().catch((error: unknown) => console.error('[overlay] drag refused', error))
}

let resizeFrom: { x: number, y: number, width: number, height: number } | null = null
let frame = 0
const onResizeStart = (event: PointerEvent) => {
  if (event.button !== 0 || !(event.currentTarget instanceof Element)) return
  event.preventDefault()
  event.currentTarget.setPointerCapture(event.pointerId)
  resizeFrom = { x: event.screenX, y: event.screenY, width: window.innerWidth, height: window.innerHeight }
}
const onResizeMove = (event: PointerEvent) => {
  const from = resizeFrom
  if (!from) return
  const width = Math.max(MIN_WIDTH, Math.round(from.width + event.screenX - from.x))
  const height = Math.max(MIN_HEIGHT, Math.round(from.height + event.screenY - from.y))
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    overlay.resize(width, height).catch((error: unknown) => console.error('[overlay] resize refused', error))
  })
}
const onResizeEnd = () => {
  resizeFrom = null
}

const finishing = ref(false)
const finish = async () => {
  finishing.value = true
  try {
    await overlay.arrange(false)
  } catch (error) {
    console.error('[overlay] placement not saved', error)
  } finally {
    finishing.value = false
  }
}
</script>

<template>
  <!-- A right click never reaches the page during a game (it goes through to League); while moving, no menu. -->
  <div class="nz-skin h-dvh w-dvw overflow-hidden bg-transparent p-1.5 select-none [container-type:size]" @contextmenu.prevent>
    <p v-if="!inApp" class="m-0 rounded-1 bg-nz-panel p-3 text-[13px] text-nz-text-2">
      Cette page s’affiche dans l’application JungleDiff, par-dessus ta game.
    </p>
    <Transition
      enter-active-class="transition-opacity duration-300 ease-out"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-200 ease-in"
      leave-to-class="opacity-0"
    >
      <div
        v-if="shown"
        class="relative flex size-full transition-opacity duration-150 ease-out"
        :class="[open ? 'opacity-100' : 'opacity-(--idle)', ANCHOR_X[anchor.x], ANCHOR_Y[anchor.y], editable ? 'cursor-move' : '']"
        :style="{ '--idle': idleOpacity }"
        @pointerdown="onDragStart"
      >
        <!-- Moved or placed, the whole window is the overlay: drawn faintly, so that it can be grabbed anywhere. -->
        <span v-if="editable" class="pointer-events-none absolute inset-0 rounded-2 bg-nz-deep/40" aria-hidden="true" />
        <div ref="card" class="relative max-h-full min-w-0 max-w-full">
          <NuzlolOverlayBuild v-if="kind === 'build'" :build="live?.build ?? null" :version="version" :compact="!open" />
          <NuzlolOverlayDrop
            v-else-if="kind === 'drop'"
            :drops="live?.drops ?? []"
            :on-defeat="live?.dropOnDefeat ?? false"
            :version="version"
            :compact="!open"
          />
          <NuzlolOverlayItem v-else :warning="live?.itemWarning ?? null" :version="version" :compact="!open" />
          <!-- Never clicked in the page (the window lets the click through): the app reads it from the reported area. -->
          <span
            v-if="closable"
            ref="closer"
            class="absolute -top-1.5 -right-1.5 grid size-[22px] place-items-center rounded-full border border-nz-gold/70 bg-nz-deep text-nz-text shadow-[0_2px_8px_-2px] shadow-nz-deep"
            title="Fermer jusqu’à la prochaine game"
            aria-hidden="true"
          >
            <Icon name="lucide:x" class="size-3.5" aria-hidden="true" />
          </span>
        </div>

        <template v-if="editable">
          <span class="pointer-events-none absolute inset-0 rounded-2 border-2 border-dashed border-nz-gold" aria-hidden="true" />
          <span class="nz-label pointer-events-none absolute top-1.5 left-1.5 rounded-1 bg-nz-gold px-1.5 py-0.5 text-nz-on-gold">
            <template v-if="arranging">{{ TITLES[kind] }}<template v-if="!hasContent"> · aperçu</template></template>
            <template v-else>Glisse pour le déplacer</template>
          </span>
          <button type="button" class="nz-btn nz-btn-sm absolute top-1.5 right-1.5" :disabled="finishing" @click="finish">
            Terminer
          </button>
          <span
            data-resize
            class="absolute right-0 bottom-0 flex size-6 cursor-nwse-resize items-end justify-end text-nz-gold"
            title="Glisse pour redimensionner"
            @pointerdown="onResizeStart"
            @pointermove="onResizeMove"
            @pointerup="onResizeEnd"
            @pointercancel="onResizeEnd"
          >
            <Icon name="lucide:move-diagonal-2" class="size-4" aria-hidden="true" />
          </span>
        </template>
      </div>
    </Transition>
  </div>
</template>
