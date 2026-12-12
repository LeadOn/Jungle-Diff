<script setup lang="ts">
import { computed, h } from 'vue'
import type { VNodeChild } from 'vue'
import { parseChangelogMarkdown } from '~/utils/changelog-markdown'
import type { ChangelogInline } from '~/utils/changelog-markdown'
import { NuxtLink } from '#components'

/**
 * An entry's simple Markdown, rendered as Vue elements from `parseChangelogMarkdown`'s tree: no `v-html`, so the
 * text cannot bring markup of its own.
 */
const props = defineProps<{ text: string }>()

const blocks = computed(() => parseChangelogMarkdown(props.text))

const LINK = 'font-semibold text-canopy underline underline-offset-[3px] hover:no-underline'

const inline = (nodes: ChangelogInline[]): VNodeChild[] => nodes.map((node) => {
  switch (node.type) {
    case 'text': return node.text
    case 'strong': return h('strong', { class: 'font-semibold text-ink' }, inline(node.children))
    case 'em': return h('em', inline(node.children))
    case 'code': return h('code', { class: 'type-mono rounded-1 bg-neutral-soft px-1 py-px text-ink' }, node.text)
    case 'link': return node.external
      ? h('a', { href: node.href, target: '_blank', rel: 'noopener noreferrer', class: LINK }, inline(node.children))
      : h(NuxtLink, { to: node.href, class: LINK }, () => inline(node.children))
  }
})

const Blocks = () => blocks.value.map(block => block.type === 'paragraph'
  ? h('p', inline(block.children))
  : h('ul', { class: 'grid list-disc gap-1 pl-5' }, block.items.map(item => h('li', inline(item)))))
</script>

<template>
  <div class="grid gap-1.5">
    <Blocks />
  </div>
</template>
