import type { DynamicRule, ResolvedConfig } from '../types'

export interface CompiledDynamicRule<Theme extends object = object> {
  rule: DynamicRule<Theme>
  prefix?: string
  requiredSub?: string
}

export interface SmallDynamicRule<Theme extends object = object> {
  rule: DynamicRule<Theme>
  charCode: number // -1 if any char
  prefix?: string
  requiredSub?: string
  requiresDash: boolean
}

export interface DynamicRuleDispatch<Theme extends object = object> {
  smallRules?: SmallDynamicRule<Theme>[]
  asciiBuckets: (CompiledDynamicRule<Theme>[] | undefined)[]
  noDashAsciiBuckets: (CompiledDynamicRule<Theme>[] | undefined)[]
  otherBuckets: Map<number, CompiledDynamicRule<Theme>[]> | null
  wildcard: CompiledDynamicRule<Theme>[]
  noDashWildcard: CompiledDynamicRule<Theme>[]
}

export interface CompiledShortcut {
  isStatic: boolean
  staticKey?: string
  regex?: RegExp
  requiredSub?: string
  hasPrefix: boolean
}

const dispatchMap = new WeakMap<ResolvedConfig<any>, DynamicRuleDispatch<any>>()
const shortcutDispatchMap = new WeakMap<ResolvedConfig<any>, CompiledShortcut[]>()

export function setDynamicRuleDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
  dispatch: DynamicRuleDispatch<Theme>,
) {
  dispatchMap.set(config, dispatch)
}

export function getDynamicRuleDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
): DynamicRuleDispatch<Theme> {
  let dispatch = dispatchMap.get(config)
  if (!dispatch) {
    dispatch = createDynamicRuleDispatch(config.rulesDynamic)
    dispatchMap.set(config, dispatch)
  }
  return dispatch
}

export function setShortcutDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
  dispatch: CompiledShortcut[],
) {
  shortcutDispatchMap.set(config, dispatch)
}

export function getShortcutDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
): CompiledShortcut[] {
  let dispatch = shortcutDispatchMap.get(config)
  if (!dispatch) {
    dispatch = createShortcutDispatch(config.shortcuts)
    shortcutDispatchMap.set(config, dispatch)
  }
  return dispatch
}

function addCharCode(code: number, ignoreCase: boolean, out: Set<number>) {
  out.add(code)
  if (ignoreCase) {
    if (code >= 65 && code <= 90) {
      out.add(code + 32)
    }
    else if (code >= 97 && code <= 122) {
      out.add(code - 32)
    }
    else if (code >= 128) {
      const ch = String.fromCharCode(code)
      const lower = ch.toLowerCase()
      const upper = ch.toUpperCase()
      if (lower.length === 1)
        out.add(lower.charCodeAt(0))
      if (upper.length === 1)
        out.add(upper.charCodeAt(0))
    }
  }
}

function findMatchingParen(src: string, openPos: number, end: number): number {
  let depth = 0
  let inClass = false
  for (let i = openPos; i < end; i++) {
    const c = src.charCodeAt(i)
    if (c === 92) { // \
      i++
      continue
    }
    if (inClass) {
      if (c === 93) // ]
        inClass = false
      continue
    }
    if (c === 91) { // [
      inClass = true
    }
    else if (c === 40) { // (
      depth++
    }
    else if (c === 41) { // )
      depth--
      if (depth === 0)
        return i
    }
  }
  return -1
}

function splitTopLevelBranches(src: string, start: number, end: number): [number, number][] {
  const branches: [number, number][] = []
  let depth = 0
  let inClass = false
  let branchStart = start
  for (let i = start; i < end; i++) {
    const c = src.charCodeAt(i)
    if (c === 92) { // \
      i++
      continue
    }
    if (inClass) {
      if (c === 93)
        inClass = false
      continue
    }
    if (c === 91) {
      inClass = true
    }
    else if (c === 40) {
      depth++
    }
    else if (c === 41) {
      depth--
    }
    else if (c === 124 && depth === 0) { // |
      branches.push([branchStart, i])
      branchStart = i + 1
    }
  }
  branches.push([branchStart, end])
  return branches
}

function parseEscapeChar(src: string, pos: number): number {
  const c = src.charCodeAt(pos)
  switch (c) {
    case 116: return 9 // \t
    case 110: return 10 // \n
    case 114: return 13 // \r
    case 102: return 12 // \f
    case 118: return 11 // \v
    // Shorthand classes, backrefs, unicode/hex escapes, boundaries -> bail
    case 68: case 100: // D, d
    case 87: case 119: // W, w
    case 83: case 115: // S, s
    case 66: case 98: // B, b
    case 80: case 112: // P, p
    case 107: case 117: case 120: case 99: // k, u, x, c
      return -1
    default:
      if (c >= 48 && c <= 57) // \0..\9
        return -1
      return c
  }
}

function consumeQuantifier(src: string, pos: number, end: number): { nextPos: number, optional: boolean } {
  if (pos >= end)
    return { nextPos: pos, optional: false }
  const c = src.charCodeAt(pos)
  if (c === 63 || c === 42) { // ? or *
    let nextPos = pos + 1
    if (nextPos < end && src.charCodeAt(nextPos) === 63)
      nextPos++
    return { nextPos, optional: true }
  }
  if (c === 43) { // +
    let nextPos = pos + 1
    if (nextPos < end && src.charCodeAt(nextPos) === 63)
      nextPos++
    return { nextPos, optional: false }
  }
  if (c === 123) { // {m,n}
    const close = src.indexOf('}', pos + 1)
    if (close !== -1 && close < end) {
      const inner = src.slice(pos + 1, close)
      const comma = inner.indexOf(',')
      const minStr = comma === -1
        ? inner
        : inner.slice(0, comma)
      if (/^\d+$/.test(minStr)) {
        let nextPos = close + 1
        if (nextPos < end && src.charCodeAt(nextPos) === 63)
          nextPos++
        return { nextPos, optional: Number(minStr) === 0 }
      }
    }
  }
  return { nextPos: pos, optional: false }
}

type BranchStatus = 'consumed' | 'nullable' | 'bail'

function collectSequenceFirstChars(
  src: string,
  start: number,
  end: number,
  ignoreCase: boolean,
  out: Set<number>,
): BranchStatus {
  let pos = start
  while (pos < end) {
    const c = src.charCodeAt(pos)
    let atomEnd = pos + 1
    let atomNullable = false

    if (c === 94) { // ^
      pos++
      continue
    }
    if (c === 36) { // $
      return 'nullable'
    }
    if (c === 46) { // .
      return 'bail'
    }
    if (c === 40) { // (
      const close = findMatchingParen(src, pos, end)
      if (close === -1)
        return 'bail'
      let bodyStart = pos + 1
      if (src.charCodeAt(bodyStart) === 63) { // (?...
        const next = src.charCodeAt(bodyStart + 1)
        if (next === 58) { // (?:
          bodyStart += 2
        }
        else if (next === 60) { // (?<name>...)
          const afterLt = src.charCodeAt(bodyStart + 2)
          if (afterLt === 61 || afterLt === 33) // (?<= or (?<!
            return 'bail'
          const gt = src.indexOf('>', bodyStart + 2)
          if (gt === -1 || gt >= close)
            return 'bail'
          bodyStart = gt + 1
        }
        else {
          // (?= (?! or modifiers
          return 'bail'
        }
      }

      const subBranches = splitTopLevelBranches(src, bodyStart, close)
      let anyNullable = false
      for (const [bs, be] of subBranches) {
        const st = collectSequenceFirstChars(src, bs, be, ignoreCase, out)
        if (st === 'bail')
          return 'bail'
        if (st === 'nullable')
          anyNullable = true
      }
      atomNullable = anyNullable
      atomEnd = close + 1
    }
    else if (c === 91) { // [
      let i = pos + 1
      if (i >= end || src.charCodeAt(i) === 94) // [^...]
        return 'bail'
      let prevChar = -1
      while (i < end && src.charCodeAt(i) !== 93) {
        let ch: number
        if (src.charCodeAt(i) === 92) {
          i++
          if (i >= end)
            return 'bail'
          if (src.charCodeAt(i) === 100) { // \d
            for (let d = 48; d <= 57; d++)
              out.add(d)
            prevChar = -1
            i++
            continue
          }
          ch = parseEscapeChar(src, i)
          if (ch === -1)
            return 'bail'
        }
        else {
          ch = src.charCodeAt(i)
        }

        // Check for range a-z
        if (ch === 45 && prevChar !== -1 && i + 1 < end && src.charCodeAt(i + 1) !== 93) {
          i++
          let rangeEnd: number
          if (src.charCodeAt(i) === 92) {
            i++
            if (i >= end)
              return 'bail'
            rangeEnd = parseEscapeChar(src, i)
            if (rangeEnd === -1)
              return 'bail'
          }
          else {
            rangeEnd = src.charCodeAt(i)
          }
          if (rangeEnd < prevChar || rangeEnd - prevChar > 64)
            return 'bail'
          for (let r = prevChar; r <= rangeEnd; r++)
            addCharCode(r, ignoreCase, out)
          prevChar = -1
        }
        else {
          addCharCode(ch, ignoreCase, out)
          prevChar = ch
        }
        i++
      }
      if (i >= end)
        return 'bail'
      atomEnd = i + 1
    }
    else if (c === 92) { // \
      if (pos + 1 >= end)
        return 'bail'
      if (src.charCodeAt(pos + 1) === 100) { // \d
        for (let d = 48; d <= 57; d++)
          out.add(d)
        atomEnd = pos + 2
      }
      else {
        const ch = parseEscapeChar(src, pos + 1)
        if (ch === -1)
          return 'bail'
        addCharCode(ch, ignoreCase, out)
        atomEnd = pos + 2
      }
    }
    else {
      addCharCode(c, ignoreCase, out)
      atomEnd = pos + 1
    }

    const q = consumeQuantifier(src, atomEnd, end)
    pos = q.nextPos
    if (!atomNullable && !q.optional)
      return 'consumed'
  }
  return 'nullable'
}

function extractStartChars(matcher: RegExp): Set<number> | null {
  if (matcher.global || matcher.sticky)
    return null
  const src = matcher.source
  if (!src.length)
    return null
  const branches = splitTopLevelBranches(src, 0, src.length)
  const out = new Set<number>()
  for (const [bs, be] of branches) {
    if (bs >= be || src.charCodeAt(bs) !== 94) // must start with ^
      return null
    const st = collectSequenceFirstChars(src, bs + 1, be, matcher.ignoreCase, out)
    if (st !== 'consumed')
      return null
  }
  return out.size > 0
    ? out
    : null
}

function extractLiteralPrefix(matcher: RegExp): string | undefined {
  if (matcher.ignoreCase || matcher.global || matcher.sticky)
    return undefined
  const src = matcher.source
  if (src.charCodeAt(0) !== 94) // ^
    return undefined

  // Must not have top-level alternation
  if (splitTopLevelBranches(src, 0, src.length).length > 1)
    return undefined

  let prefix = ''
  let i = 1
  const len = src.length
  while (i < len) {
    const c = src.charCodeAt(i)
    if (c === 92) { // \
      if (i + 1 >= len)
        break
      const esc = parseEscapeChar(src, i + 1)
      if (esc === -1)
        break
      // Check if followed by optional quantifier
      const next = i + 2
      if (next < len) {
        const q = src.charCodeAt(next)
        if (q === 63 || q === 42 || (q === 123 && src.startsWith('{0', next)))
          break
      }
      prefix += String.fromCharCode(esc)
      i += 2
      continue
    }
    // Metacharacters stop literal prefix
    if (
      c === 40 || c === 41 || c === 91 || c === 93
      || c === 46 || c === 124 || c === 36 || c === 94
      || c === 63 || c === 42 || c === 43 || c === 123
    ) {
      break
    }
    // Check if followed by optional quantifier (?, *, {0...)
    if (i + 1 < len) {
      const q = src.charCodeAt(i + 1)
      if (q === 63 || q === 42 || (q === 123 && src.startsWith('{0', i + 1)))
        break
    }
    prefix += src[i]
    i++
  }

  return prefix.length >= 2
    ? prefix
    : undefined
}

/**
 * Extract the longest required top-level literal substring from a case-sensitive RegExp,
 * and whether a literal '-' is unconditionally required.
 */
export function extractRequiredLiteral(matcher: RegExp): { requiredSub?: string, requiresDash: boolean } {
  if (matcher.ignoreCase || matcher.global || matcher.sticky)
    return { requiresDash: false }
  const src = matcher.source
  const len = src.length

  // Bail if any top-level alternation '|' exists
  let depth = 0
  let inClass = false
  for (let i = 0; i < len; i++) {
    const c = src.charCodeAt(i)
    if (c === 92) {
      i++
      continue
    }
    if (inClass) {
      if (c === 93)
        inClass = false
      continue
    }
    if (c === 91)
      inClass = true
    else if (c === 40)
      depth++
    else if (c === 41)
      depth--
    else if (c === 124 && depth === 0)
      return { requiresDash: false }
  }

  let best = ''
  let current = ''
  let requiresDash = false
  depth = 0
  inClass = false

  for (let i = 0; i < len; i++) {
    const c = src.charCodeAt(i)
    if (inClass) {
      if (c === 92) {
        i++
      }
      else if (c === 93) {
        inClass = false
      }
      continue
    }
    if (c === 91) { // [
      if (current.length > best.length)
        best = current
      current = ''
      inClass = true
      continue
    }
    if (c === 40) { // (
      if (current.length > best.length)
        best = current
      current = ''
      depth++
      continue
    }
    if (c === 41) { // )
      depth--
      continue
    }
    if (depth > 0) {
      if (c === 92)
        i++
      continue
    }

    // Top-level (depth === 0)
    if (c === 92) { // \
      if (i + 1 >= len)
        break
      const esc = parseEscapeChar(src, i + 1)
      if (esc === -1) {
        if (current.length > best.length)
          best = current
        current = ''
        i++
        continue
      }
      const next = i + 2
      if (next < len) {
        const q = src.charCodeAt(next)
        if (q === 63 || q === 42 || (q === 123 && src.startsWith('{0', next))) {
          if (current.length > best.length)
            best = current
          current = ''
          i++
          continue
        }
      }
      if (esc === 45)
        requiresDash = true
      current += String.fromCharCode(esc)
      i++
      continue
    }

    if (c === 94 || c === 36 || c === 46 || c === 63 || c === 42 || c === 43 || c === 123 || c === 125) {
      if (current.length > best.length)
        best = current
      current = ''
      continue
    }

    // Plain literal char at depth 0 — check if followed by optional quantifier
    if (i + 1 < len) {
      const q = src.charCodeAt(i + 1)
      if (q === 63 || q === 42 || (q === 123 && src.startsWith('{0', i + 1))) {
        if (current.length > best.length)
          best = current
        current = ''
        continue
      }
    }
    if (c === 45)
      requiresDash = true
    current += src[i]
  }
  if (current.length > best.length)
    best = current

  // Also check for common '-($' pattern inside group
  if (!best && src.includes('-(\\$')) {
    best = '-$'
    requiresDash = true
  }

  return {
    requiredSub: best.length >= 2
      ? best
      : undefined,
    requiresDash,
  }
}

export function createShortcutDispatch(shortcuts: readonly any[]): CompiledShortcut[] {
  const out: CompiledShortcut[] = Array.from({ length: shortcuts.length })
  for (let i = 0; i < shortcuts.length; i++) {
    const s = shortcuts[i]
    const hasPrefix = !!s[2]?.prefix
    if (typeof s[0] === 'string') {
      out[i] = { isStatic: true, staticKey: s[0], hasPrefix }
    }
    else {
      const { requiredSub } = extractRequiredLiteral(s[0])
      out[i] = {
        isStatic: false,
        regex: s[0],
        requiredSub,
        hasPrefix,
      }
    }
  }
  return out
}

function tryFastLiteralStart(matcher: RegExp): { charCode: number, prefix?: string } | null {
  if (matcher.ignoreCase || matcher.global || matcher.sticky)
    return null
  const src = matcher.source
  const len = src.length
  if (len < 2 || src.charCodeAt(0) !== 94) // ^
    return null

  const c1 = src.charCodeAt(1)
  // First char must be a plain ASCII alphanumeric, '-', '_', '@', '!'
  if (
    !((c1 >= 97 && c1 <= 122) || (c1 >= 65 && c1 <= 90) || (c1 >= 48 && c1 <= 57) || c1 === 45 || c1 === 95 || c1 === 64 || c1 === 33)
  ) {
    return null
  }
  // If followed by optional quantifier (?, *, {0), bail to full parser
  if (len > 2) {
    const c2 = src.charCodeAt(2)
    if (c2 === 63 || c2 === 42 || c2 === 123 || c2 === 124)
      return null
  }
  // Ensure no top-level alternation '|' exists anywhere outside parens/brackets
  let depth = 0
  let inClass = false
  for (let i = 1; i < len; i++) {
    const c = src.charCodeAt(i)
    if (c === 92) {
      i++
      continue
    }
    if (inClass) {
      if (c === 93)
        inClass = false
      continue
    }
    if (c === 91)
      inClass = true
    else if (c === 40)
      depth++
    else if (c === 41)
      depth--
    else if (c === 124 && depth === 0)
      return null
  }

  // Extract literal prefix from position 1
  let end = 1
  while (end < len) {
    const c = src.charCodeAt(end)
    if (
      (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57)
      || c === 45 || c === 95 || c === 64 || c === 33 || c === 47 || c === 58
    ) {
      // Check if next char makes this char optional
      if (end + 1 < len) {
        const q = src.charCodeAt(end + 1)
        if (q === 63 || q === 42 || (q === 123 && src.startsWith('{0', end + 1)))
          break
      }
      end++
    }
    else {
      break
    }
  }
  const prefix = end - 1 >= 2
    ? src.slice(1, end)
    : undefined
  return { charCode: c1, prefix }
}

/**
 * Text that a token must contain to match a rule with `meta.prefix`.
 *
 * The result does not depend on the prefix, because users can edit `meta.prefix` in place
 * after the dispatch is created.
 */
function extractPrefixedRuleLiteral(matcher: RegExp): string | undefined {
  // A custom `exec` or `Symbol.match` can accept text that the source does not describe.
  if (
    matcher.exec !== RegExp.prototype.exec
    || matcher[Symbol.match] !== RegExp.prototype[Symbol.match]
  ) {
    return undefined
  }
  const start = tryFastLiteralStart(matcher)
  return start
    ? start.prefix ?? String.fromCharCode(start.charCode)
    : undefined
}

const EMPTY_BUCKETS: (CompiledDynamicRule<any>[] | undefined)[] = []
const EMPTY_WILDCARD: CompiledDynamicRule<any>[] = []

export function createDynamicRuleDispatch<Theme extends object>(
  rules: readonly DynamicRule<Theme>[],
): DynamicRuleDispatch<Theme> {
  const len = rules.length

  // Small rule-set fast path: avoids allocating two 128-element bucket arrays
  if (len <= 4) {
    const smallRules: SmallDynamicRule<Theme>[] = Array.from({ length: len })
    for (let i = 0; i < len; i++) {
      const rule = rules[i]
      const [matcher, , meta] = rule
      if (meta?.prefix) {
        smallRules[i] = {
          rule,
          charCode: -1,
          requiredSub: extractPrefixedRuleLiteral(matcher),
          requiresDash: false,
        }
        continue
      }
      const fast = tryFastLiteralStart(matcher)
      if (fast) {
        smallRules[i] = {
          rule,
          charCode: fast.charCode,
          prefix: fast.prefix,
          requiresDash: fast.prefix
            ? fast.prefix.includes('-')
            : false,
        }
        continue
      }
      const chars = extractStartChars(matcher)
      const { requiredSub, requiresDash } = extractRequiredLiteral(matcher)
      const singleChar = chars && chars.size === 1
        ? chars.values().next().value!
        : -1
      const prefix = chars
        ? extractLiteralPrefix(matcher)
        : undefined
      smallRules[i] = {
        rule,
        charCode: singleChar,
        prefix,
        requiredSub: prefix && requiredSub && prefix.includes(requiredSub)
          ? undefined
          : requiredSub,
        requiresDash: requiresDash || (prefix != null && prefix.includes('-')),
      }
    }
    return {
      smallRules,
      asciiBuckets: EMPTY_BUCKETS,
      noDashAsciiBuckets: EMPTY_BUCKETS,
      otherBuckets: null,
      wildcard: EMPTY_WILDCARD,
      noDashWildcard: EMPTY_WILDCARD,
    }
  }

  // eslint-disable-next-line unicorn/no-new-array
  const asciiBuckets: (CompiledDynamicRule<Theme>[] | undefined)[] = new Array(128)
  // eslint-disable-next-line unicorn/no-new-array
  const noDashAsciiBuckets: (CompiledDynamicRule<Theme>[] | undefined)[] = new Array(128)
  let otherBuckets: Map<number, CompiledDynamicRule<Theme>[]> | null = null
  const wildcard: CompiledDynamicRule<Theme>[] = []
  const noDashWildcard: CompiledDynamicRule<Theme>[] = []

  // eslint-disable-next-line unicorn/no-new-array
  const indexed: { compiled: CompiledDynamicRule<Theme>, singleChar: number, chars: Set<number> | null, requiresDash: boolean }[] = new Array(len)
  const usedAscii: number[] = []
  const usedOther = new Set<number>()

  for (let i = 0; i < len; i++) {
    const rule = rules[i]
    const [matcher, , meta] = rule
    if (meta?.prefix) {
      const requiredSub = extractPrefixedRuleLiteral(matcher)
      const requiresDash = requiredSub?.includes('-') ?? false
      const compiled: CompiledDynamicRule<Theme> = { rule, requiredSub }
      indexed[i] = {
        compiled,
        singleChar: -1,
        chars: null,
        requiresDash,
      }
      wildcard.push(compiled)
      if (!requiresDash)
        noDashWildcard.push(compiled)
      continue
    }

    const fast = tryFastLiteralStart(matcher)
    if (fast) {
      const requiresDash = fast.prefix
        ? fast.prefix.includes('-')
        : false
      const compiled: CompiledDynamicRule<Theme> = { rule, prefix: fast.prefix }
      indexed[i] = {
        compiled,
        singleChar: fast.charCode,
        chars: null,
        requiresDash,
      }
      if (!asciiBuckets[fast.charCode]) {
        asciiBuckets[fast.charCode] = []
        noDashAsciiBuckets[fast.charCode] = []
        usedAscii.push(fast.charCode)
      }
      continue
    }

    const chars = extractStartChars(matcher)
    const { requiredSub, requiresDash } = extractRequiredLiteral(matcher)
    if (!chars) {
      const compiled: CompiledDynamicRule<Theme> = { rule, requiredSub }
      indexed[i] = {
        compiled,
        singleChar: -1,
        chars: null,
        requiresDash,
      }
      wildcard.push(compiled)
      if (!requiresDash)
        noDashWildcard.push(compiled)
    }
    else {
      const prefix = extractLiteralPrefix(matcher)
      const finalReqSub = prefix && requiredSub && prefix.includes(requiredSub)
        ? undefined
        : requiredSub
      const finalReqDash = requiresDash || (prefix != null && prefix.includes('-'))
      const compiled: CompiledDynamicRule<Theme> = { rule, prefix, requiredSub: finalReqSub }
      indexed[i] = {
        compiled,
        singleChar: -1,
        chars,
        requiresDash: finalReqDash,
      }
      for (const code of chars) {
        if (code < 128) {
          if (!asciiBuckets[code]) {
            asciiBuckets[code] = []
            noDashAsciiBuckets[code] = []
            usedAscii.push(code)
          }
        }
        else {
          if (!otherBuckets)
            otherBuckets = new Map()
          if (!otherBuckets.has(code)) {
            otherBuckets.set(code, [])
            usedOther.add(code)
          }
        }
      }
    }
  }

  for (let i = 0; i < len; i++) {
    const { compiled, singleChar, chars, requiresDash } = indexed[i]
    if (singleChar !== -1) {
      asciiBuckets[singleChar]!.push(compiled)
      if (!requiresDash)
        noDashAsciiBuckets[singleChar]!.push(compiled)
    }
    else if (!chars) {
      for (let j = 0; j < usedAscii.length; j++) {
        const c = usedAscii[j]
        asciiBuckets[c]!.push(compiled)
        if (!requiresDash)
          noDashAsciiBuckets[c]!.push(compiled)
      }
      if (otherBuckets) {
        for (const code of usedOther)
          otherBuckets.get(code)!.push(compiled)
      }
    }
    else {
      for (const code of chars) {
        if (code < 128) {
          asciiBuckets[code]!.push(compiled)
          if (!requiresDash)
            noDashAsciiBuckets[code]!.push(compiled)
        }
        else {
          otherBuckets!.get(code)!.push(compiled)
        }
      }
    }
  }

  return {
    asciiBuckets,
    noDashAsciiBuckets,
    otherBuckets,
    wildcard,
    noDashWildcard,
  }
}
