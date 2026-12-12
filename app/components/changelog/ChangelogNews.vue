<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from '#app'
import type { ChangelogApp } from '~/lib/types/changelog'
import { CHANGELOG_APP_LABELS, useChangelog } from '~/composables/useChangelog'
import ChangelogRelease from './ChangelogRelease.vue'

/**
 * « Quoi de neuf », mounted once by the default layout: the releases of the site the reader has not seen, then,
 * inside the desktop app, the app's own (its version arrives with its first status). Closing it (the button,
 * Escape, a click outside, or the link to the whole history) records the version running as seen. Nothing on
 * the server, nothing on `/changelog`, which already shows everything.
 */
const route = useRoute()
const changelog = useChangelog()

onMounted(changelog.load)

const APPS: readonly ChangelogApp[] = ['site', 'desktop']

const app = computed<ChangelogApp | null>(() => {
  if (route.path === '/changelog') return null
  return APPS.find(candidate => changelog.toAnnounce(candidate).length > 0) ?? null
})

const releases = computed(() => (app.value ? changelog.toAnnounce(app.value) : []))
const version = computed(() => (app.value ? changelog.currentVersion(app.value) : null))
const historyLink = computed(() => (app.value === 'desktop' ? '/changelog?app=desktop' : '/changelog'))

const close = () => {
  if (app.value) changelog.markSeen(app.value)
}
</script>

<template>
  <UiDialog v-if="app" :key="app" size="lg" @close="close">
    <template #default="{ titleId }">
      <div class="flex max-h-[84vh] flex-col">
        <header class="grid gap-1 border-b border-line px-5 pt-5 pb-4 sm:px-6">
          <p class="type-label text-canopy">{{ CHANGELOG_APP_LABELS[app] }} v{{ version }}</p>
          <h2 :id="titleId" class="type-d2 text-ink">Quoi de neuf</h2>
          <p v-if="releases.length > 1" class="type-small text-ink-3">
            {{ releases.length }} versions depuis ta dernière visite.
          </p>
        </header>
        <div class="grid min-h-0 gap-7 overflow-y-auto px-5 py-5 sm:px-6">
          <ChangelogRelease v-for="release in releases" :key="release.version" :release="release" heading-tag="h3" />
        </div>
        <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
          <NuxtLink :to="historyLink" class="type-small font-semibold text-canopy no-underline hover:underline hover:underline-offset-[3px]" @click="close">
            Tout l'historique
          </NuxtLink>
          <UiButton variant="primary" data-autofocus @click="close">C'est noté</UiButton>
        </footer>
      </div>
    </template>
  </UiDialog>
</template>
