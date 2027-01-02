import type MagicString from 'magic-string'
import type { HighlightAnnotation } from '../types'
import { notNull } from '../utils'
import { escapeRegExp } from './escape'
import { findTernaryColons } from './ternary'

const regexCache: Record<string, RegExp> = {}
// A Tailwind v4 CSS variable shorthand after a utility (`bg-(--x)`) or a modifier (`/(--x)`).
const regexCssVarShorthand = /(?<=[-/])\(--[^\s()]+\)/g

export function splitVariantGroupBody(body: string) {
  const items: { index: number, value: string }[] = []
  let start = -1
  let depth = 0
  let quote = ''
  let escaped = false
  const push = (end: number) => {
    if (start >= 0) {
      items.push({
        index: start,
        value: body.slice(start, end),
      })
    }
    start = -1
  }
  for (let i = 0; i < body.length; i++) {
    const char = body[i]
    if (quote) {
      if (escaped)
        escaped = false
      else if (char === '\\')
        escaped = true
      else if (char === quote)
        quote = ''
      continue
    }
    // Mirror bodyBracket: quoted values are only valid inside square brackets.
    if (depth > 0 && (char === '\'' || char === '"')) {
      if (start < 0)
        start = i
      quote = char
      continue
    }
    if (char === '[') {
      if (start < 0)
        start = i
      depth++
      continue
    }
    if (char === ']') {
      if (start < 0)
        start = i
      if (depth)
        depth--
      continue
    }
    if (/\s/.test(char) && depth === 0)
      push(i)
    else if (start < 0)
      start = i
  }
  push(body.length)
  return items
}

export function makeRegexClassGroup(separators = ['-', ':']) {
  const escaped = separators.map(s => escapeRegExp(s))
  const key = escaped.join('|')
  if (!regexCache[key]) {
    // The body accepts `@` and `*` because the container and children variants
    // are valid inside a group, not just as its prefix. A single unmatchable
    // character makes the whole group fail to match, so omitting them silently
    // left the group unexpanded.
    // Both the prefix and body must consume nested attribute brackets as a unit.
    // Stopping at the inner `]` leaves `[&[open]]:(...)` or `hover:([&[open]]:...)`
    // unexpanded, and the unmatched group can later produce malformed CSS.
    // Quoted body values can contain literal brackets, as in `content-['[']`.
    const nestedBracket = '\\[[^\\[\\]]*\\]'
    const quotedValue = `'(?:\\\\.|[^'\\\\])*'|"(?:\\\\.|[^"\\\\])*"`
    // The character class already accepts &, > and :; optional copies create exponentially many prefix parses.
    const prefixBracket = `\\[(?:[^\\s\\[\\]]|${nestedBracket})*\\]`
    const bodyBracket = `\\[(?:[^\\[\\]'"]|${quotedValue}|${nestedBracket})*\\]`
    regexCache[key] = new RegExp(`((?:[!@*<~\\w+:_-]|${prefixBracket})+?)(${key})\\(((?:[~!<>@*\\w\\s:/\\\\,%#.$?-]|${bodyBracket})+?)\\)(?!\\s*?=>)`, 'gm')
  }
  regexCache[key].lastIndex = 0
  return regexCache[key]
}

interface VariantGroup {
  length: number
  items: HighlightAnnotation[]
}

export interface VariantGroupOptions {
  /**
   * Treat `pre-(--var)` as the Tailwind v4 CSS variable shorthand supported by
   * `presetWind4` and keep it intact instead of expanding it to `pre---var`.
   *
   * Disabled by default, so a custom rule such as `foo---bar` can still be
   * written as `foo-(--bar)`.
   *
   * @default false
   */
  cssVarShorthand?: boolean
}

export function parseVariantGroup(str: string | MagicString, separators = ['-', ':'], depth = 5, options: VariantGroupOptions = {}) {
  const regexClassGroup = makeRegexClassGroup(separators)
  let hasChanged
  let content = str.toString()
  const prefixes = new Set<string>()
  const groupsByOffset = new Map<number, VariantGroup>()
  const source = content
  const ternaryColons = separators.includes(':') && source.includes('?')
    ? findTernaryColons(source)
    : undefined
  // Ranges of `(--var)` shorthands masked before group matching, as [start, end).
  const shorthandRanges: [number, number][] = []

  // `bg-(--primary)` and `bg-red/(--opacity)` are Tailwind v4 shorthands for a
  // CSS variable value, not groups. Mask only the parenthesized part, regardless
  // of the configured separators, so the shorthand is never expanded and its
  // parentheses don't stop an outer group such as `hover:(bg-(--primary) underline)`
  // from matching. `$` is valid in a group body but not in a prefix.
  if (options.cssVarShorthand) {
    content = content.replace(regexCssVarShorthand, (match: string, offset: number) => {
      shorthandRanges.push([offset, offset + match.length])
      return '$'.repeat(match.length)
    })
  }

  // Put back the masked shorthands that fall inside an item.
  const restoreShorthands = (value: string, offset: number) => {
    for (const [start, end] of shorthandRanges) {
      if (start >= offset && end <= offset + value.length)
        value = value.slice(0, start - offset) + source.slice(start, end) + value.slice(end - offset)
    }
    return value
  }

  do {
    hasChanged = false
    content = content.replace(
      regexClassGroup,
      (from, pre: string, sep: string, body: string, groupOffset: number) => {
        if (!separators.includes(sep))
          return from

        if (sep === ':' && ternaryColons?.has(groupOffset + pre.length))
          return from

        hasChanged = true
        prefixes.add(pre + sep)
        const bodyOffset = groupOffset + pre.length + sep.length + 1
        const group: VariantGroup = { length: from.length, items: [] }
        groupsByOffset.set(groupOffset, group)

        // Whitespace inside quoted arbitrary values belongs to the utility, not the group.
        for (const itemMatch of splitVariantGroupBody(body)) {
          const itemOffset = bodyOffset + itemMatch.index
          let innerItems = groupsByOffset.get(itemOffset)?.items
          if (innerItems) {
            // We won't need to look up this group from this offset again.
            // It gets added to the current group below.
            groupsByOffset.delete(itemOffset)
          }
          else {
            innerItems = [
              {
                offset: itemOffset,
                length: itemMatch.value.length,
                className: restoreShorthands(itemMatch.value, itemOffset),
              },
            ]
          }
          for (const item of innerItems) {
            item.className = item.className === '~'
              ? (sep === ':'
                  ? `${pre}${sep}~`
                  : pre)
              : item.className.replace(/^(!?)(.*)/, `$1${pre}${sep}$2`)
            group.items.push(item)
          }
        }
        // The replacement string just needs to be the same length (so it doesn't mess up offsets)
        // and not contain any grouping/separator characters (so any outer groups will match on
        // the next pass). The final value of `content` won't be used; we construct the final result
        // below using groupsByOffset.
        return '$'.repeat(from.length)
      },
    )
    depth -= 1
  } while (hasChanged && depth)

  let expanded: MagicString | string

  // `groupsByOffset` is keyed by offset but iterates in insertion order, and a
  // group is inserted in the pass that matched it. A group nested inside
  // another is matched first, so an outer group starting earlier in the string
  // is inserted later than a sibling that starts after it. Rebuilding the
  // string from that order interleaves the slices wrongly and leaves the
  // unexpanded source behind, so walk the groups in positional order instead.
  const groupsInOrder = [...groupsByOffset].sort(([a], [b]) => a - b)

  if (typeof str === 'string') {
    expanded = ''
    let prevOffset = 0
    for (const [offset, group] of groupsInOrder) {
      expanded += str.slice(prevOffset, offset)
      expanded += group.items.map(item => item.className).join(' ')
      prevOffset = offset + group.length
    }
    expanded += str.slice(prevOffset)
  }
  else {
    expanded = str
    for (const [offset, group] of groupsInOrder) {
      expanded.overwrite(
        offset,
        offset + group.length,
        group.items.map(item => item.className).join(' '),
      )
    }
  }

  return {
    prefixes: Array.from(prefixes),
    hasChanged,
    groupsByOffset,
    // Computed lazily because MagicString's toString does a lot of work
    get expanded() { return expanded.toString() },
  }
}

export function collapseVariantGroup(str: string, prefixes: string[]): string {
  const collection = new Map<string, string[]>()

  const sortedPrefix = prefixes.sort((a, b) => b.length - a.length)
  const parts = splitVariantGroupBody(str).map(item => item.value)
  // Preserve the boundary empty strings produced by the previous whitespace split.
  if (/^\s/.test(str))
    parts.unshift('')
  if (/\s$/.test(str))
    parts.push('')

  return parts
    .map((part) => {
      // Skip a prefix that would leave a bare `(--var)` shorthand as the group item:
      // `bg-((--primary) red-500)` matches no utility. A shorter prefix may still apply.
      const prefix = sortedPrefix.find(prefix => part.startsWith(prefix) && part[prefix.length] !== '(')
      if (!prefix)
        return part

      const body = part.slice(prefix.length)
      if (collection.has(prefix)) {
        collection.get(prefix)!.push(body)
        return null
      }
      else {
        const items = [body]
        collection.set(prefix, items)
        return {
          prefix,
          items,
        }
      }
    })
    .filter(notNull)
    .map((i) => {
      if (typeof i === 'string')
        return i
      return `${i.prefix}(${i.items.join(' ')})`
    })
    .join(' ')
}

export function expandVariantGroup(str: string, separators?: string[], depth?: number, options?: VariantGroupOptions): string
export function expandVariantGroup(str: MagicString, separators?: string[], depth?: number, options?: VariantGroupOptions): MagicString
export function expandVariantGroup(str: string | MagicString, separators = ['-', ':'], depth = 5, options: VariantGroupOptions = {}) {
  const res = parseVariantGroup(str, separators, depth, options)
  return typeof str === 'string'
    ? res.expanded
    : str
}
