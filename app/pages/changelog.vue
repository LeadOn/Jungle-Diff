<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter, useSeoMeta } from '#app'
import type { ChangelogApp } from '~/lib/types/changelog'
import type { UiSegmentedOption } from '~/components/ui/Segmented.vue'
import { CHANGELOG_APP_LABELS, useChangelog } from '~/composables/useChangelog'
import ChangelogRelease from '~/components/changelog/ChangelogRelease.vue'
import { compareSemver } from '~/utils/changelog'

/**
 * The players' changelog, whole: one card per release, newest first, for the site or (`?app=desktop`) the desktop
 * app. Bundled data, so the page renders on the server like any other. Reading it counts as seeing the version
 * running: « Quoi de neuf » does not show it afterwards.
 */
const route = useRoute()
const router = useRouter()
const changelog = useChangelog()

const app = computed<ChangelogApp>(() => (route.query.app === 'desktop' ? 'desktop' : 'site'))
// The site's never lists a release above the version running (one written before its bump); the app's lists them
// all, since a browser does not know which one is installed.
const releases = computed(() => {
  const site = changelog.currentVersion('site')
  return app.value === 'desktop' || !site
    ? changelog.releases[app.value]
    : changelog.releases.site.filter(release => compareSemver(release.version, site) <= 0)
})

const options: UiSegmentedOption<ChangelogApp>[] = [
  { value: 'site', label: 'Site' },
  { value: 'desktop', label: CHANGELOG_APP_LABELS.desktop },
]

const setApp = (value: ChangelogApp) => {
  router.replace({ query: { ...route.query, app: value === 'desktop' ? 'desktop' : undefined } })
}

onMounted(() => {
  changelog.load()
  // The app's version arrives with its first status: mark it once known.
  watch(() => [app.value, changelog.currentVersion(app.value)] as const, ([value]) => changelog.markSeen(value), { immediate: true })
})

useSeoMeta({
  title: 'Nouveautés',
  description: 'Ce qui change sur JungleDiff et son application de bureau, version par version.',
})
</script>

<template>
  <div class="mx-auto grid w-full max-w-[760px] gap-6">
    <header class="grid gap-3">
      <h1 class="type-d2 text-[clamp(1.75rem,1.2rem+2vw,2.75rem)] text-ink">Nouveautés</h1>
      <p class="max-w-[58ch] text-pretty text-base leading-[1.55] text-ink-2">
        Ce qui change pour les joueurs, version par version. Les nouveautés arrivent aussi dans une fenêtre
        « Quoi de neuf » à la première visite après une mise à jour.
      </p>
      <UiSegmented :model-value="app" :options="options" aria-label="Changelog de" class="w-fit" @update:model-value="setApp" />
    </header>

    <UiEmptyState
      v-if="releases.length === 0"
      title="Aucune version publiée pour l'instant"
      :description="app === 'desktop'
        ? 'Les nouveautés de l\'application de bureau apparaîtront ici à sa prochaine version.'
        : 'Les nouveautés de JungleDiff apparaîtront ici à sa prochaine version.'"
    />

    <UiPanel v-for="release in releases" :key="release.version" as="div" class="px-5 py-5 sm:px-6">
      <ChangelogRelease :release="release" />
    </UiPanel>
  </div>
</template>
