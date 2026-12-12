/**
 * The simple Markdown of the changelog's entries, parsed into a tree the page renders with Vue's own elements: no
 * HTML string ever reaches the DOM, so the text cannot inject markup. Paragraphs, `-` or `*` lists, `**bold**`,
 * `*italic*` or `_italic_`, `` `code` `` and `[links](https://…)` (http, https or a path of the site; any other
 * target is kept as plain text). Everything else stays as typed.
 */

export type ChangelogInline =
  | { type: 'text', text: string }
  | { type: 'strong' | 'em', children: ChangelogInline[] }
  | { type: 'code', text: string }
  | { type: 'link', href: string, external: boolean, children: ChangelogInline[] }

export type ChangelogBlock =
  | { type: 'paragraph', children: ChangelogInline[] }
  | { type: 'list', items: ChangelogInline[][] }

const SAFE_HREF = /^(?:https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i

/** The target a link may keep: an absolute http(s) URL or a path of the site, else null. */
export function safeHref(href: string): string | null {
  const value = href.trim()
  return SAFE_HREF.test(value) ? value : null
}

const pushText = (out: ChangelogInline[], text: string) => {
  if (!text) return
  const last = out[out.length - 1]
  if (last?.type === 'text') last.text += text
  else out.push({ type: 'text', text })
}

/** Inline Markdown into nodes; `depth` keeps emphasis inside emphasis from recursing without end. */
export function parseChangelogInline(source: string, depth = 0): ChangelogInline[] {
  const out: ChangelogInline[] = []
  let i = 0
  while (i < source.length) {
    const rest = source.slice(i)
    const char = source[i]!

    if (char === '\\' && i + 1 < source.length && /[\\`*_[\]()]/.test(source[i + 1]!)) {
      pushText(out, source[i + 1]!)
      i += 2
      continue
    }

    if (char === '`') {
      const end = source.indexOf('`', i + 1)
      if (end > i + 1) {
        out.push({ type: 'code', text: source.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }

    if (char === '[' && depth < 2) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest)
      if (link) {
        const href = safeHref(link[2]!)
        const children = parseChangelogInline(link[1]!, depth + 1)
        if (href) out.push({ type: 'link', href, external: /^https?:/i.test(href), children })
        else {
          for (const child of children) {
            if (child.type === 'text') pushText(out, child.text)
            else out.push(child)
          }
        }
        i += link[0].length
        continue
      }
    }

    if ((char === '*' || char === '_') && depth < 2) {
      const strong = source.startsWith(char.repeat(2), i)
      const marker = strong ? char.repeat(2) : char
      const end = source.indexOf(marker, i + marker.length)
      const inner = end > 0 ? source.slice(i + marker.length, end) : ''
      // An emphasis opens on a non-space and closes after one (`2 * 3 * 4` stays text); `_` inside a word too.
      const wordUnderscore = char === '_' && /\w/.test(source[i - 1] ?? '')
      if (inner && !/^\s|\s$/.test(inner) && !wordUnderscore && (strong || !inner.includes(char))) {
        out.push({ type: strong ? 'strong' : 'em', children: parseChangelogInline(inner, depth + 1) })
        i = end + marker.length
        continue
      }
    }

    pushText(out, char)
    i += 1
  }
  return out
}

const LIST_ITEM = /^\s*[-*]\s+(.*)$/

/** Blocks of an entry: paragraphs split by blank lines, lists by their `-` or `*` lines. */
export function parseChangelogMarkdown(source: string): ChangelogBlock[] {
  const blocks: ChangelogBlock[] = []
  let paragraph: string[] = []
  let items: string[] | null = null

  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', children: parseChangelogInline(paragraph.join(' ')) })
    if (items?.length) blocks.push({ type: 'list', items: items.map(item => parseChangelogInline(item)) })
    paragraph = []
    items = null
  }

  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) {
      flush()
      continue
    }
    const item = LIST_ITEM.exec(raw)
    if (item) {
      if (paragraph.length) flush()
      items ??= []
      items.push(item[1]!.trim())
    } else if (items && /^\s+/.test(raw)) {
      // An indented line carries on the item above it.
      items[items.length - 1] += ` ${line}`
    } else {
      if (items) flush()
      paragraph.push(line)
    }
  }
  flush()
  return blocks
}
