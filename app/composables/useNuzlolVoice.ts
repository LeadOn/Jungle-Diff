import { onMounted, ref } from 'vue'
import { nuzlolVoiceUrls } from '~/utils/lol-nuzlol'

export type NuzlolVoiceMode = 'voices' | 'muted'

const STORAGE_KEY = 'jd-nuzlol-voice'
const mode = ref<NuzlolVoiceMode>('voices')
let current: HTMLAudioElement | null = null
/** Raised by each line asked for and each mode change: a fallback started for an older one stops there. */
let playing = 0
let audioContext: AudioContext | null = null

// The unlock chime: a quick rising arpeggio (E5, G#5, B5, E6), soft and under half a second.
const CHIME_NOTES = [659.25, 830.61, 987.77, 1318.51]
const CHIME_STEP = 0.07
// Pick lines are mastered loud: played at full volume they drown the page. Lowered at the players' request.
const VOICE_VOLUME = 0.3
const CHIME_GAIN = 0.07

/**
 * NuzLoL's sound: champion voice lines, plus one short synthesized chime when a champion is unlocked
 * (the player asked for it; nothing else beeps). The chime is generated with Web Audio, so it downloads
 * nothing and needs no CSP entry. Browsers only play after a gesture, so lines are played from clicks
 * and reveals the player started; a chime the browser refuses is simply skipped. The mode is a
 * per-device choice kept in localStorage, read after mount, and mutes both.
 */
export function useNuzlolVoice() {
  onMounted(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'muted') mode.value = 'muted'
    } catch {
      // Storage unavailable (private mode): voices stay on.
    }
  })

  const setMode = (value: NuzlolVoiceMode) => {
    mode.value = value
    playing++
    if (value === 'muted') current?.pause()
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // Not persisted, still applied for this visit.
    }
  }

  const play = (championKey: string | null | undefined) => {
    if (!import.meta.client || mode.value === 'muted' || !championKey) return
    current?.pause()
    const urls = nuzlolVoiceUrls(championKey)
    // A line that fails loads the next locale later: by then another line may have started, or the voices been cut.
    const token = ++playing
    const tryAt = (index: number) => {
      const url = urls[index]
      if (!url || token !== playing || mode.value === 'muted') return
      const audio = new Audio(url)
      audio.volume = VOICE_VOLUME
      current = audio
      // French first; the default locale when CommunityDragon has no French line for this champion.
      audio.addEventListener('error', () => tryAt(index + 1), { once: true })
      audio.play().catch(() => {
        // Autoplay refused without a gesture: silently skipped, the portrait replays it on click.
      })
    }
    tryAt(0)
  }

  const chime = () => {
    if (!import.meta.client || mode.value === 'muted' || typeof AudioContext === 'undefined') return
    try {
      audioContext ??= new AudioContext()
      const ctx = audioContext
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      const start = ctx.currentTime + 0.02
      CHIME_NOTES.forEach((frequency, i) => {
        const at = start + i * CHIME_STEP
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.value = frequency
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(CHIME_GAIN, at + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + (i === CHIME_NOTES.length - 1 ? 0.6 : 0.22))
        osc.connect(gain).connect(ctx.destination)
        osc.start(at)
        osc.stop(at + 0.65)
      })
    } catch {
      // No audio device or a refused context: the popup still shows.
    }
  }

  return { mode, setMode, play, chime }
}
