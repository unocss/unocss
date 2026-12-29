import type { Arrayable, VariantContext, VariantHandlerContext, VariantObject } from '@unocss/core'
import { toArray } from '@unocss/core'
import { generateBreakpointMediaQuery, getBracket, resolveBreakpoints } from './utilities'

const sizePseudo = /(max|min)-\[([^\]]*)\]:/
const reLengthSize = /^(\d+(?:\.\d+)?|\.\d+)(px|r?em)$/

function sizeToPx(size: string) {
  const match = size.match(reLengthSize)
  if (match) {
    return Number(match[1]) * (match[2] === 'px'
      ? 1
      : 16)
  }
}

function arbitraryBreakpointOrder(type: string, size: string, breakpoints: { size: string }[]) {
  const px = sizeToPx(size)
  if (px == null)
    return
  const fraction = 0.1 + 0.8 * px / (px + 1000)
  let offset = breakpoints.length + fraction
  for (let index = 0; index < breakpoints.length; index++) {
    const breakpointPx = sizeToPx(breakpoints[index].size)
    if (breakpointPx == null || breakpointPx < px)
      continue
    if (breakpointPx === px && type === 'max')
      continue
    offset = breakpointPx === px
      ? index + 1
      : index + fraction
    break
  }
  return type === 'min'
    ? 3000 + offset
    : 3000 - offset
}

export function variantBreakpoints(themeKey: 'breakpoint' | 'breakpoints' = 'breakpoints'): VariantObject {
  const regexCache: Record<string, RegExp> = {}
  let cachedTheme: any
  let cachedBreakpoints: { point: string, size: string }[] | undefined
  let cachedStartChars: Set<number> | undefined

  return {
    name: 'breakpoints',
    match(matcher, context) {
      if (cachedTheme !== context.theme) {
        cachedTheme = context.theme
        cachedBreakpoints = resolveBreakpoints(context, themeKey) ?? []
        cachedStartChars = new Set<number>([
          97, // 'a' (at-)
          108, // 'l' (lt-)
          109, // 'm' (max-)
          60, // '<'
          126, // '~'
        ])
        for (let i = 0; i < cachedBreakpoints.length; i++) {
          const pt = cachedBreakpoints[i].point
          if (pt.length > 0)
            cachedStartChars.add(pt.charCodeAt(0))
        }
      }

      if (matcher.includes('-[') && sizePseudo.test(matcher)) {
        const match = matcher.match(sizePseudo)!
        const remainingMatcher = matcher.replace(match[0], '')
        const parentOrder = arbitraryBreakpointOrder(match[1], match[2], cachedBreakpoints!)
        return {
          matcher: remainingMatcher,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}@media (${match[1]}-width: ${match[2]})`,
            ...(parentOrder == null
              ? {}
              : { parentOrder }),
          }),
        }
      }

      if (!cachedBreakpoints!.length || !cachedStartChars!.has(matcher.charCodeAt(0)))
        return

      const separators = context.generator.config.separators
      let hasSep = false
      for (let i = 0; i < separators.length; i++) {
        if (matcher.includes(separators[i])) {
          hasSep = true
          break
        }
      }
      if (!hasSep)
        return

      const breakpoints = cachedBreakpoints!
      for (let index = 0; index < breakpoints.length; index++) {
        const { point, size } = breakpoints[index]
        let re = regexCache[point]
        if (!re)
          re = regexCache[point] = new RegExp(`^((?:([al]t-|[<~]|max-))?${point}(?:${separators.join('|')}))`)

        const match = matcher.match(re)
        if (!match)
          continue

        const [matchedPrefix] = match
        const remainingMatcher = matcher.slice(matchedPrefix.length)
        // Container rules handle their own responsive breakpoints.
        if (remainingMatcher === 'container')
          continue

        const isLtPrefix = matchedPrefix.startsWith('lt-') || matchedPrefix.startsWith('<') || matchedPrefix.startsWith('max-')
        const isAtPrefix = matchedPrefix.startsWith('at-') || matchedPrefix.startsWith('~')
        const prefix = isLtPrefix
          ? 'lt'
          : isAtPrefix ? 'at' : undefined
        const mediaQuery = generateBreakpointMediaQuery(size, prefix, breakpoints[index + 1]?.size)
        const parentOrder = 3000 + (isLtPrefix
          ? -(index + 1)
          : index + 1)

        return {
          matcher: remainingMatcher,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}@media ${mediaQuery}`,
            parentOrder,
          }),
        }
      }
    },
    multiPass: true,
    autocomplete: `(at-|lt-|max-|)$${themeKey}:`,
  }
}

export function variantMatcher<T extends object = object>(name: string, handler: Arrayable<(input: VariantHandlerContext, ctx: VariantContext<T>) => Record<string, any>>, options: Omit<VariantObject<T>, 'match'> = {}): VariantObject<T> {
  const firstCode = name.charCodeAt(0)
  const nameLen = name.length
  const handlerList = toArray(handler)
  const isSingle = handlerList.length === 1
  const singleHandler = handlerList[0]
  return {
    name,
    matchHint: { prefix: name, requiresSeparator: true },
    match(input, ctx) {
      if (input.length <= nameLen || input.charCodeAt(0) !== firstCode || !input.startsWith(name))
        return

      const separators = ctx.generator.config.separators
      for (let i = 0; i < separators.length; i++) {
        const sep = separators[i]
        if (input.startsWith(sep, nameLen)) {
          const matcher = input.slice(nameLen + sep.length)
          if (isSingle) {
            return {
              matcher,
              handle: (input, next) => next({
                ...input,
                ...singleHandler(input, ctx),
              }),
              ...options,
            }
          }
          return handlerList.map(h => ({
            matcher,
            handle: (input, next) => next({
              ...input,
              ...h(input, ctx),
            }),
            ...options,
          }))
        }
      }
    },
    autocomplete: `${name}:`,
  }
}

/**
 * Join the prefix of a variant (e.g. `.dark $$ `) with the prefix accumulated by the
 * variants applied before it, so that the leftmost variant in the utility ends up
 * leftmost in the generated selector regardless of the `variantApplyOrder` of the generator.
 */
export function variantPrefix<T extends object = object>(input: VariantHandlerContext, prefix: string, ctx: VariantContext<T>): string {
  return ctx.generator.config.variantApplyOrder === 'left-to-right'
    ? `${input.prefix}${prefix}`
    : `${prefix}${input.prefix}`
}

export function variantParentMatcher<T extends object = object>(name: string, parent: string, parentOrder?: number): VariantObject<T> {
  const firstCode = name.charCodeAt(0)
  const nameLen = name.length
  return {
    name,
    matchHint: { prefix: name, requiresSeparator: true },
    match(input, ctx) {
      if (input.length <= nameLen || input.charCodeAt(0) !== firstCode || !input.startsWith(name))
        return

      const separators = ctx.generator.config.separators
      for (let i = 0; i < separators.length; i++) {
        const sep = separators[i]
        if (input.startsWith(sep, nameLen)) {
          return {
            matcher: input.slice(nameLen + sep.length),
            handle: (input, next) => next({
              ...input,
              parent: `${input.parent
                ? `${input.parent} $$ `
                : ''}${parent}`,
              ...(parentOrder === undefined
                ? {}
                : { parentOrder }),
            }),
          }
        }
      }
    },
    autocomplete: `${name}:`,
  }
}

export function variantGetBracket(prefix: string, matcher: string, separators: string[]): string[] | undefined {
  const pLen = prefix.length
  if (matcher.charCodeAt(pLen) === 91 && (pLen === 0 || matcher.startsWith(prefix))) {
    const [match, rest] = getBracket(matcher.slice(pLen), '[', ']') ?? []
    if (match && rest) {
      for (let i = 0; i < separators.length; i++) {
        const separator = separators[i]
        if (rest.startsWith(separator)) {
          return [
            match,
            rest.slice(separator.length),
            separator,
          ]
        }
      }
      return [match, rest, '']
    }
  }
}

function matchParameterPrefix(p: string, matcher: string, separators: string[]): string[] | undefined {
  if (p.length > 0 && (matcher.charCodeAt(0) !== p.charCodeAt(0) || !matcher.startsWith(p)))
    return undefined
  const body = variantGetBracket(p, matcher, separators)
  if (body) {
    const [label = '', rest = body[1]] = variantGetParameter('/', body[1], separators) ?? []
    return [body[0], rest, label]
  }
  const pLen = p.length
  for (let i = 0; i < separators.length; i++) {
    const separator = separators[i]
    if (separator === '/')
      continue
    const pos = matcher.indexOf(separator, pLen)
    if (pos !== -1) {
      const labelPos = matcher.indexOf('/', pLen)
      const unlabelled = labelPos === -1 || pos <= labelPos
      return [
        matcher.slice(pLen, unlabelled ? pos : labelPos),
        matcher.slice(pos + separator.length),
        unlabelled
          ? ''
          : matcher.slice(labelPos + 1, pos),
      ]
    }
  }
  return undefined
}

export function variantGetParameter(prefix: Arrayable<string>, matcher: string, separators: string[]): string[] | undefined {
  if (typeof prefix === 'string')
    return matchParameterPrefix(prefix, matcher, separators)
  for (let i = 0; i < prefix.length; i++) {
    const res = matchParameterPrefix(prefix[i], matcher, separators)
    if (res)
      return res
  }
}

const cssIdentifierRE = /^(?:--|-?[a-z_\u00A0-\uFFFF])[\w\u00A0-\uFFFF-]*$/i

/**
 * Quote the value of an attribute selector body when it is not a valid CSS identifier,
 * so that `spacing=0` becomes `spacing="0"`. Bodies without a value, values that are
 * already quoted and plain identifiers such as `state=open` are returned unchanged.
 */
export function quoteAttributeValue(attribute: string): string {
  const eq = attribute.indexOf('=')
  if (eq === -1)
    return attribute
  let value = attribute.slice(eq + 1)
  let flag = ''
  if (/\s[is]$/i.test(value)) {
    flag = value.slice(-2)
    value = value.slice(0, -2)
  }
  if (!value || /^["']/.test(value) || cssIdentifierRE.test(value))
    return attribute
  return `${attribute.slice(0, eq + 1)}"${value.replace(/["\\]/g, '\\$&')}"${flag}`
}
