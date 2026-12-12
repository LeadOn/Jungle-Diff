import { shallowRef } from 'vue'
import { DESKTOP_COMMANDS, DESKTOP_EVENTS } from '~/lib/types/desktop'
import type { DesktopOverlayHit, DesktopOverlayKind, DesktopOverlayPayload, DesktopOverlayState } from '~/lib/types/desktop'

// Module-level on purpose: one overlay state per window. Only ever written in the browser.
const state = shallowRef<DesktopOverlayState | null>(null)
let following = false

const bridge = () => (import.meta.client ? window.__TAURI__ ?? null : null)

const call = async (command: string, args?: Record<string, unknown>): Promise<void> => {
  const tauri = bridge()
  if (!tauri) throw new Error('L\'application de bureau n\'est pas là.')
  await tauri.core.invoke(command, args)
}

/**
 * The in-game overlays of the desktop app (1.2.0 and up): small transparent windows over the game, each loading
 * `/overlay/{kind}`. The main window pushes them the game in progress (`useNuzlolLive`) and drives their placement
 * from `/desktop`; an overlay window follows what to show and whether the mouse is over it (the app follows the
 * mouse, the windows let every click through), and lets the player move and resize it. The app keeps where they
 * sit. Inert in a plain browser.
 */
export const useDesktopOverlay = () => {
  /** Follows what the overlays show. Listening first, so that a change during the first read is not missed. */
  const follow = async (): Promise<void> => {
    const tauri = bridge()
    if (!tauri || following) return
    following = true
    try {
      await tauri.event.listen<DesktopOverlayState>(DESKTOP_EVENTS.overlay, (event) => { state.value = event.payload })
    } catch (error) {
      // Not listening: the next call tries again.
      following = false
      throw error
    }
    try {
      const first = await tauri.core.invoke<DesktopOverlayState>(DESKTOP_COMMANDS.overlayState)
      state.value ??= first
    } catch (error) {
      console.error('[desktop] overlay state unavailable', error)
    }
  }

  /** Hands the overlays the game in progress, or `null` once there is nothing to show. Main window only. */
  const push = (payload: DesktopOverlayPayload | null) => call(DESKTOP_COMMANDS.overlayPush, { payload })

  /** Starts or ends the placement: the overlays take the mouse, then give it back to the game. */
  const arrange = (arranging: boolean) => call(DESKTOP_COMMANDS.overlayArrange, { arranging })

  const enable = (kind: DesktopOverlayKind, enabled: boolean) => call(DESKTOP_COMMANDS.overlayEnable, { kind, enabled })

  /** Puts every overlay back where it starts. */
  const reset = () => call(DESKTOP_COMMANDS.overlayReset)

  /** How much of an overlay shows while the mouse is elsewhere, 0.1 to 1. Main window only. */
  const setIdleOpacity = (opacity: number) => call(DESKTOP_COMMANDS.overlayOpacity, { opacity })

  /**
   * Tells the app what this overlay draws, at rest (the area the mouse opens it from) or `opened` up (the area that
   * keeps it open, and its close button `close`, app 1.3.0), or `null` when it shows nothing. Overlay windows only:
   * the app reads which overlay from the window itself.
   */
  const reportHit = (hit: DesktopOverlayHit | null, opened: boolean, close: DesktopOverlayHit | null = null) =>
    call(DESKTOP_COMMANDS.overlayHit, { hit, opened, close })

  /** Closes an overlay until the next game, or shows it again (app 1.3.0). Main window only. */
  const dismiss = (kind: DesktopOverlayKind, dismissed: boolean) => call(DESKTOP_COMMANDS.overlayDismiss, { kind, dismissed })

  /** Moves the overlay's window with the mouse, until the button is released (placement only). */
  const drag = async (): Promise<void> => {
    await bridge()?.window?.getCurrentWindow().startDragging()
  }

  /** Resizes the overlay's window, in logical pixels (placement only). */
  const resize = async (width: number, height: number): Promise<void> => {
    const tauri = bridge()
    const LogicalSize = tauri?.dpi?.LogicalSize
    if (!tauri?.window || !LogicalSize) return
    await tauri.window.getCurrentWindow().setSize(new LogicalSize(width, height))
  }

  return { state, follow, push, arrange, enable, reset, setIdleOpacity, reportHit, dismiss, drag, resize }
}
