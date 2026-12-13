import { ref, shallowRef } from 'vue'
import type { LoLNuzlolRunState } from '~/lib/types'
import { nuzlolReorder, nuzlolShift } from '~/utils/lol-nuzlol'

/**
 * Drag and drop on the run page (HTML5, a mouse's): `source(payload)` makes an element draggable, `target(key, accept,
 * drop)` makes one a drop zone for what `accept` takes, `isOver(key)` lights the zone under the pointer and `dragged` is
 * what is being carried. A zone that takes the drop stops it there, so a card can sit inside a larger zone that takes
 * other payloads (a PC card reorders the PC, the PC around it takes a team member). Spread both on the element with
 * `v-bind`. Every drag has a click or keyboard way besides: this only saves steps.
 */
export function useNuzlolDrag<T>(enabled: () => boolean) {
  const dragged = shallowRef<T | null>(null)
  const over = ref<string | null>(null)

  const end = () => {
    dragged.value = null
    over.value = null
  }

  const source = (payload: T) => (enabled()
    ? {
        draggable: true,
        onDragstart: (event: DragEvent) => {
          // Firefox starts no drag without data.
          event.dataTransfer?.setData('text/plain', '')
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
          dragged.value = payload
        },
        onDragend: end,
      }
    : {})

  const target = (key: string, accept: (payload: T) => boolean, drop: (payload: T) => void) => ({
    onDragover: (event: DragEvent) => {
      const payload = dragged.value
      if (payload === null || !accept(payload)) return
      event.preventDefault()
      event.stopPropagation()
      over.value = key
    },
    onDragleave: (event: DragEvent) => {
      const into = event.relatedTarget
      if (over.value === key && !(into instanceof Node && (event.currentTarget as Node).contains(into))) over.value = null
    },
    onDrop: (event: DragEvent) => {
      const payload = dragged.value
      if (payload === null || !accept(payload)) return
      event.preventDefault()
      event.stopPropagation()
      end()
      drop(payload)
    },
  })

  const isOver = (key: string) => over.value === key
  /** A drop zone's ring while something hovers it, and the element being carried dimmed. */
  const dropClass = (key: string, carried: boolean) => [isOver(key) ? 'rounded-2 outline-2 outline-offset-2 outline-nz-gold' : '', carried ? 'opacity-45' : '']

  return { dragged, source, target, isOver, dropClass }
}

/**
 * The team reordered by dragging a card onto another (`order`, free), or with Alt + arrows on a focused card: the
 * Aventure and « En game » lists. `card(uid)` goes on the draggable element, `cardClass(uid)` lights it.
 */
export function useNuzlolTeamOrder(run: () => LoLNuzlolRunState, enabled: () => boolean, send: (order: string[]) => void) {
  const { dragged, source, target, dropClass } = useNuzlolDrag<string>(enabled)
  const apply = (order: string[] | null) => {
    if (order) send(order)
  }
  const card = (uid: string) => ({ ...source(uid), ...target(uid, from => from !== uid, from => apply(nuzlolReorder(run().team, from, uid))) })
  const cardClass = (uid: string) => dropClass(uid, dragged.value === uid)
  const shift = (uid: string, delta: -1 | 1) => {
    if (enabled()) apply(nuzlolShift(run().team, uid, delta))
  }
  return { card, cardClass, shift }
}
