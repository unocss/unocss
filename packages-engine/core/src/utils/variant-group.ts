import type MagicString from 'magic-string'
import type { HighlightAnnotation } from '../types'
import { notNull } from '../utils'
import { escapeRegExp } from './escape'

const regexCache: Record<string, RegExp> = {}

const TERNARY_PREFIX_KEYWORDS = new Set([
  'await',
  'delete',
  'new',
  'typeof',
  'void',
  'yield',
])

const TERNARY_BINARY_KEYWORDS = new Set([
  'as',
  'in',
  'instanceof',
  'satisfies',
])

const CLOSE_TO_OPEN: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
}

const COMPOUND_ASSIGN_3 = new Set(['===', '!==', '<<=', '>>=', '**=', '&&=', '||=', '??='])
const COMPOUND_ASSIGN_2 = new Set(['==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^='])

function isEscaped(str: string, index: number): boolean {
  let backslashes = 0
  for (let i = index - 1; i >= 0 && str[i] === '\\'; i--)
    backslashes++
  return backslashes % 2 === 1
}

function skipWhitespaceAndCommentsBackward(str: string, index: number): number {
  let i = index
  while (i >= 0) {
    while (i >= 0 && /\s/.test(str[i]))
      i--
    if (i >= 1 && str[i] === '/' && str[i - 1] === '*') {
      const start = str.lastIndexOf('/*', i - 2)
      if (start < 0)
        return -1
      i = start - 1
      continue
    }
    break
  }
  return i
}

function findStringOpenOnLine(str: string, quoteIdx: number): number {
  const lineStart = str.lastIndexOf('\n', quoteIdx - 1) + 1
  const templateStack: { openPos: number, braceDepth: number }[] = []
  let inQuote = ''
  let openPos = -1
  let inBlockComment = false
  let braceDepth = 0

  for (let k = lineStart; k <= quoteIdx; k++) {
    const char = str[k]
    if (inBlockComment) {
      if (char === '*' && k + 1 <= quoteIdx && str[k + 1] === '/') {
        inBlockComment = false
        k++
      }
      continue
    }

    if (inQuote) {
      if (char === '\\') {
        k++
        continue
      }
      if (inQuote === '`' && char === '$' && k + 1 <= quoteIdx && str[k + 1] === '{') {
        templateStack.push({ openPos, braceDepth })
        braceDepth = 0
        inQuote = ''
        openPos = -1
        k++
        continue
      }
      if (char === inQuote) {
        if (k === quoteIdx)
          return openPos
        inQuote = ''
        openPos = -1
      }
      continue
    }

    if (char === '/' && k + 1 <= quoteIdx) {
      if (str[k + 1] === '/')
        return -1
      if (str[k + 1] === '*') {
        inBlockComment = true
        k++
        continue
      }
    }

    if (templateStack.length > 0) {
      if (char === '{') {
        braceDepth++
        continue
      }
      if (char === '}') {
        if (braceDepth === 0) {
          const prev = templateStack.pop()!
          openPos = prev.openPos
          braceDepth = prev.braceDepth
          inQuote = '`'
          continue
        }
        braceDepth--
        continue
      }
    }

    if (char === '\'' || char === '"' || char === '`') {
      if (k === quoteIdx)
        return -1
      inQuote = char
      openPos = k
    }
  }

  return -1
}

function skipStringBackward(str: string, closeIdx: number): number {
  const quote = str[closeIdx]
  for (let i = closeIdx - 1; i >= 0; i--) {
    const char = str[i]
    if (char === quote && !isEscaped(str, i))
      return i
    if (quote !== '`' && (char === '\n' || char === '\r') && !isEscaped(str, i))
      return -1
    if (quote === '`' && char === '}' && !isEscaped(str, i)) {
      const open = skipBalancedBackward(str, i)
      if (open > 0 && str[open - 1] === '$')
        i = open - 1
    }
  }
  return -1
}

function skipBalancedBackward(str: string, closeIdx: number): number {
  const stack: string[] = []
  for (let i = closeIdx; i >= 0; i--) {
    const char = str[i]
    if (char === '\'' || char === '"' || char === '`') {
      const open = skipStringBackward(str, i)
      if (open < 0)
        return -1
      i = open
      continue
    }
    if (char === '/' && i > 0 && str[i - 1] === '*') {
      const start = str.lastIndexOf('/*', i - 2)
      if (start < 0)
        return -1
      i = start
      continue
    }
    const opener = CLOSE_TO_OPEN[char]
    if (opener) {
      stack.push(opener)
      continue
    }
    if (char === '(' || char === '[' || char === '{') {
      if (stack.pop() !== char)
        return -1
      if (stack.length === 0)
        return i
    }
  }
  return -1
}

function countTopLevelColons(pre: string): number {
  let colons = 0
  let depth = 0
  let quote = ''
  let escaped = false
  for (let i = 0; i < pre.length; i++) {
    const char = pre[i]
    if (quote) {
      if (escaped)
        escaped = false
      else if (char === '\\')
        escaped = true
      else if (char === quote)
        quote = ''
      continue
    }
    if (depth > 0 && (char === '\'' || char === '"')) {
      quote = char
      continue
    }
    if (char === '[')
      depth++
    else if (char === ']' && depth > 0)
      depth--
    else if (char === ':' && depth === 0)
      colons++
  }
  return colons
}

function hasValidTernaryConditionBefore(str: string, questionIdx: number): boolean {
  const prev = skipWhitespaceAndCommentsBackward(str, questionIdx - 1)
  if (prev < 0)
    return false
  const char = str[prev]
  if (/[$\w)\]}]/.test(char))
    return true
  if (char === '\'' || char === '"' || char === '`')
    return findStringOpenOnLine(str, prev) >= 0
  if ((char === '+' && prev > 0 && str[prev - 1] === '+')
    || (char === '-' && prev > 0 && str[prev - 1] === '-')) {
    return true
  }
  return false
}

/**
 * Detect whether a `pre:(body)` match is actually the `consequent:(alternate)`
 * portion of a JS/TS ternary expression (`condition ? consequent:(alternate)`).
 *
 * Scans backwards through the preceding expression tokens in strict
 * operand/operator alternation so that variant groups inside string literals
 * of a ternary branch (e.g. `cond ? 'hover:(text-red)' : 'focus:(text-blue)'`)
 * or following `?` inside class strings (e.g. `bg-[url(?v=1)] hover:(...)`)
 * fail immediately and remain expanded.
 */
function isTernaryConsequent(raw: string, groupOffset: number, pre: string): boolean {
  let i = groupOffset - 1
  // Include any directly-attached JS identifier prefix (such as `$` in `$val`)
  // that the variant-group prefix character class did not capture.
  if (i >= 0 && /[$\w]/.test(raw[i]) && /[$\w]/.test(pre[0])) {
    while (i >= 0 && /[$\w]/.test(raw[i]))
      i--
  }

  // Minified nested ternaries like `a?b?c:d:(e)` absorb `c:d` into `pre`,
  // so track colons inside `pre` that must be balanced before the outer `?`.
  let colonDepth = countTopLevelColons(pre)
  let state: 'before-operand' | 'operand' | 'operand-or-before' = 'before-operand'

  if (i === groupOffset - 1) {
    const first = pre[0]
    if (first === ':' || first === '*' || first === '<')
      state = 'operand'
    else if (first === '+' || first === '-' || first === '[')
      state = 'operand-or-before'
  }

  while (true) {
    i = skipWhitespaceAndCommentsBackward(raw, i)
    if (i < 0)
      return false

    const char = raw[i]
    const canBeBeforeOperand = state !== 'operand'
    const canBeOperand = state !== 'before-operand'

    if (char === '?') {
      if (!canBeBeforeOperand)
        return false
      if (i > 0 && raw[i - 1] === '?') {
        i -= 2
        state = 'operand'
        continue
      }
      if (!hasValidTernaryConditionBefore(raw, i))
        return false
      if (colonDepth === 0)
        return true
      colonDepth--
      i--
      state = 'operand'
      continue
    }

    if (char === ':') {
      if (!canBeBeforeOperand)
        return false
      colonDepth++
      i--
      state = 'operand'
      continue
    }

    if (char === '.') {
      if (!canBeBeforeOperand)
        return false
      // Decimal point in numeric literals such as `1.5` or `.5` (including `a?.5:(b)`).
      if (i + 1 < raw.length && /\d/.test(raw[i + 1])) {
        if (i > 0 && /\d/.test(raw[i - 1])) {
          i--
          while (i >= 0 && /\d/.test(raw[i]))
            i--
          state = 'before-operand'
          continue
        }
        if (i === 0 || !/[$\w)\]}]/.test(raw[i - 1])) {
          i--
          state = 'before-operand'
          continue
        }
      }
      if (i > 0 && raw[i - 1] === '?') {
        i -= 2
        state = 'operand'
        continue
      }
      i--
      state = 'operand'
      continue
    }

    if (char === '=') {
      if (!canBeBeforeOperand)
        return false
      if (i >= 3 && raw.slice(i - 3, i + 1) === '>>>=')
        i -= 4
      else if (i >= 2 && COMPOUND_ASSIGN_3.has(raw.slice(i - 2, i + 1)))
        i -= 3
      else if (i >= 1 && COMPOUND_ASSIGN_2.has(raw.slice(i - 1, i + 1)))
        i -= 2
      else
        i--
      state = 'operand'
      continue
    }

    if (char === '>') {
      if (!canBeBeforeOperand)
        return false
      if (i >= 1 && raw[i - 1] === '=')
        i -= 2
      else if (i >= 2 && raw[i - 1] === '>' && raw[i - 2] === '>')
        i -= 3
      else if (i >= 1 && raw[i - 1] === '>')
        i -= 2
      else
        i--
      state = 'operand'
      continue
    }

    if (char === '<') {
      if (!canBeBeforeOperand)
        return false
      i -= (i >= 1 && raw[i - 1] === '<') ? 2 : 1
      state = 'operand'
      continue
    }

    if (char === '&' || char === '|') {
      if (!canBeBeforeOperand)
        return false
      i -= (i >= 1 && raw[i - 1] === char) ? 2 : 1
      state = 'operand'
      continue
    }

    if (char === '*' || char === '/' || char === '%' || char === '^') {
      if (!canBeBeforeOperand)
        return false
      i -= (char === '*' && i >= 1 && raw[i - 1] === '*') ? 2 : 1
      state = 'operand'
      continue
    }

    if (char === '!') {
      if (state === 'operand') {
        // TypeScript non-null assertion (e.g. `cond ? x!.prop:(y)`)
        i--
        continue
      }
      i--
      state = 'before-operand'
      continue
    }

    if (char === '~') {
      if (!canBeBeforeOperand)
        return false
      i--
      state = 'before-operand'
      continue
    }

    if (char === '+' || char === '-') {
      if (i > 0 && raw[i - 1] === char) {
        if (canBeOperand) {
          i -= 2
          state = 'operand'
          continue
        }
        i -= 2
        state = 'before-operand'
        continue
      }
      if (!canBeBeforeOperand)
        return false
      i--
      state = 'operand-or-before'
      continue
    }

    if (char === ')' || char === ']' || char === '}') {
      if (!canBeOperand)
        return false
      const open = skipBalancedBackward(raw, i)
      if (open < 0)
        return false
      i = open - 1
      state = char === '}' ? 'before-operand' : 'operand-or-before'
      continue
    }

    if (char === '\'' || char === '"' || char === '`') {
      if (!canBeOperand)
        return false
      const open = findStringOpenOnLine(raw, i)
      if (open < 0)
        return false
      i = open - 1
      state = 'before-operand'
      continue
    }

    if (/[$\w]/.test(char)) {
      const wordEnd = i + 1
      while (i >= 0 && /[$\w]/.test(raw[i]))
        i--
      const word = raw.slice(i + 1, wordEnd)
      if (canBeBeforeOperand) {
        if (TERNARY_PREFIX_KEYWORDS.has(word)) {
          state = 'before-operand'
          continue
        }
        if (TERNARY_BINARY_KEYWORDS.has(word)) {
          state = 'operand'
          continue
        }
        if (!canBeOperand)
          return false
      }
      state = 'before-operand'
      continue
    }

    return false
  }
}

export function splitVariantGroupBody(body: string) {
  const items: { index: number, value: string }[] = []
  let start = -1
  let depth = 0
  let quote = ''
  let escaped = false
  const push = (end: number) => {
    if (start >= 0)
      items.push({ index: start, value: body.slice(start, end) })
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

export function parseVariantGroup(str: string | MagicString, separators = ['-', ':'], depth = 5) {
  const regexClassGroup = makeRegexClassGroup(separators)
  let hasChanged
  const raw = str.toString()
  const hasQuestionMark = raw.includes('?')
  let content = raw
  const prefixes = new Set<string>()
  const groupsByOffset = new Map<number, VariantGroup>()

  do {
    hasChanged = false
    content = content.replace(
      regexClassGroup,
      (from, pre: string, sep: string, body: string, groupOffset: number) => {
        if (!separators.includes(sep))
          return from

        if (sep === ':' && hasQuestionMark && isTernaryConsequent(raw, groupOffset, pre))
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
            innerItems = [{
              offset: itemOffset,
              length: itemMatch.value.length,
              className: itemMatch.value,
            }]
          }
          for (const item of innerItems) {
            item.className = item.className === '~'
              ? (sep === ':' ? `${pre}${sep}~` : pre)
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
      const prefix = sortedPrefix.find(prefix => part.startsWith(prefix))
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

export function expandVariantGroup(str: string, separators?: string[], depth?: number): string
export function expandVariantGroup(str: MagicString, separators?: string[], depth?: number): MagicString
export function expandVariantGroup(str: string | MagicString, separators = ['-', ':'], depth = 5) {
  const res = parseVariantGroup(str, separators, depth)
  return typeof str === 'string'
    ? res.expanded
    : str
}
