<script setup lang="ts">
import { useRoute } from '#app'
import NuzlolOverlay from '~/components/nuzlol/NuzlolOverlay.vue'
import { DESKTOP_OVERLAY_KINDS } from '~/lib/types/desktop'
import type { DesktopOverlayKind } from '~/lib/types/desktop'

/**
 * An in-game overlay of the desktop app (1.2.0 and up), which loads this page in a transparent window of its
 * own over the game: no layout, no background, and nothing drawn on the server (what it shows only exists in
 * the app). `kind` is `build`, `drop` or `item`.
 */
definePageMeta({ layout: false })

const route = useRoute()
const found = DESKTOP_OVERLAY_KINDS.find(k => k === route.params.kind)
if (!found) throw createError({ statusCode: 404, statusMessage: 'Overlay inconnu' })
const kind: DesktopOverlayKind = found

useHead({ htmlAttrs: { class: 'jd-overlay' } })
useSeoMeta({ title: 'Overlay', robots: 'noindex, nofollow' })
</script>

<template>
  <ClientOnly>
    <NuzlolOverlay :kind="kind" />
  </ClientOnly>
</template>
