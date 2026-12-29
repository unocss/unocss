import type { VariantHandlerContext, VariantObject } from '@unocss/core'
import type { getBracket } from './utilities'
import type { variantGetBracket } from './variants'
import { escapeRegExp, escapeSelector } from '@unocss/core'

const PseudoPlaceholder = '__pseudo_placeholder__'

/**
 * The last simple segment (`.group:hover `) appended to the prefix of a utility in `left-to-right`
 * mode and the prefix it produced, keyed by the application of the variants to that utility. The
 * next tagged pseudo class variant of the same tag merges with it (`group-hover:group-focus:` gives
 * `.group:hover:focus `) as long as the prefix is untouched, also across a shortcut expansion,
 * while an arbitrary selector such as `group-[&_.group:focus]` is never merged.
 */
const lastAppendedSegments = new WeakMap<object, { prefix: string, segment: string }>()

/**
 * Note: the order of following pseudo classes will affect the order of generated css.
 *
 * Reference: https://github.com/tailwindlabs/tailwindcss/blob/v4.3.3/packages/tailwindcss/src/variants.ts#L673-L773
 */
export const PseudoClasses: Record<string, string> = Object.fromEntries([
  // pseudo elements, which Tailwind registers before the pseudo classes; `marker` and `selection`
  // are matched by `pseudo:multi` and only borrow their position here, for the sort
  ['first-letter', '::first-letter'],
  ['first-line', '::first-line'],
  ['marker', '::marker'],
  ['selection', '::selection'],
  ['file', '::file-selector-button'],
  ['placeholder', '::placeholder'],
  ['details-content', '::details-content'],
  ['before', '::before'],
  ['after', '::after'],

  // A pseudo class is sorted by its position in this list, so the list follows the order Tailwind
  // emits them in: the tree-structural classes first, then the location/form ones, then the
  // interactions, then the ones taking an `an+b` argument.
  // tree-structural
  ['first', ':first-child'],
  ['last', ':last-child'],
  ['only', ':only-child'],
  'only-child',
  ['odd', ':nth-child(odd)'],
  ['even', ':nth-child(even)'],
  'first-of-type',
  'last-of-type',
  'only-of-type',

  // location
  'any-link',
  'link',
  'visited',
  'target',
  ['open', ':is([open],:popover-open,:open)'],
  ['inert', ':is([inert],[inert] *)'],

  // forms
  'default',
  'checked',
  'indeterminate',
  'placeholder-shown',
  'autofill',
  'optional',
  'required',
  'valid',
  'invalid',
  'user-valid',
  'user-invalid',
  'in-range',
  'out-of-range',
  'read-only',
  'read-write',

  // content
  'empty',

  // interactions
  'focus-within',
  'hover',
  'focus',
  'focus-visible',
  'active',
  'enabled',
  'disabled',
  'popover-open',

  // functional tree-structural
  ['nth', `:nth-child(${PseudoPlaceholder})`],
  ['nth-last', `:nth-last-child(${PseudoPlaceholder})`],
  ['even-of-type', ':nth-of-type(even)'],
  ['odd-of-type', ':nth-of-type(odd)'],
  ['nth-of-type', `:nth-of-type(${PseudoPlaceholder})`],
  ['nth-last-of-type', `:nth-last-of-type(${PseudoPlaceholder})`],

  'root',

  // pseudo elements without a counterpart in Tailwind's registry
  ['backdrop-element', '::backdrop'],
].map(key => Array.isArray(key)
  ? key
  : [key, `:${key}`]))

export const PseudoClassesKeys = Object.keys(PseudoClasses)

export const PseudoClassesColon: Record<string, string> = Object.fromEntries([
  ['backdrop', '::backdrop'],
].map(key => Array.isArray(key)
  ? key
  : [key, `:${key}`]))

export const PseudoClassesColonKeys = Object.keys(PseudoClassesColon)

// `indexOf` returns -1 for unknown names, which would otherwise be passed on as a real sort value
// and hoist the rule above utilities that carry no sort at all.
function getPseudoSortIndex(name: string): number | undefined {
  let index = PseudoClassesKeys.indexOf(name)
  if (index === -1) {
    if (name in PseudoClassesColon) {
      // only `backdrop` reaches this: the colon table keeps a `-` separator from turning
      // `backdrop-blur` into a variant, and Tailwind sorts it right after `placeholder`
      return PseudoClassesKeys.indexOf('placeholder') + 0.5
    }
    index = PseudoClassesColonKeys.indexOf(name)
  }
  return index === -1
    ? undefined
    : index
}

export const PseudoClassFunctions = [
  'not',
  'is',
  'where',
  'has',
]

// Tailwind emits these four as one block ahead of the other pseudo elements, so they share a
// variant that is registered before `pseudo` and are ordered by their position in the list above.
// `marker` and `selection` also apply to descendants, which is why every entry is a list.
export const PseudoClassesMulti: Record<string, string[]> = Object.fromEntries([
  [
    'first-letter',
    ['::first-letter'],
  ],
  [
    'first-line',
    ['::first-line'],
  ],
  [
    'marker',
    ['::marker', ' *::marker'],
  ],
  [
    'selection',
    ['::selection', ' *::selection'],
  ],
])

export const PseudoClassesStr = Object.entries(PseudoClasses)
  .filter(([, pseudo]) => !pseudo.startsWith('::'))
  .map(([key]) => key)
  .sort((a, b) => b.length - a.length)
  .join('|')
export const PseudoClassesColonStr = Object.entries(PseudoClassesColon)
  .filter(([, pseudo]) => !pseudo.startsWith('::'))
  .map(([key]) => key)
  .sort((a, b) => b.length - a.length)
  .join('|')
export const PseudoClassFunctionsStr = PseudoClassFunctions.join('|')
export const PseudoClassesMultiStr = Object.keys(PseudoClassesMulti).sort((a, b) => b.length - a.length).join('|')

export const excludedPseudo = [
  '::-webkit-resizer',
  '::-webkit-scrollbar',
  '::-webkit-scrollbar-button',
  '::-webkit-scrollbar-corner',
  '::-webkit-scrollbar-thumb',
  '::-webkit-scrollbar-track',
  '::-webkit-scrollbar-track-piece',
  '::file-selector-button',
]

export const PseudoClassesAndElementsStr = Object.entries(PseudoClasses)
  .filter(([key]) => !(key in PseudoClassesMulti))
  .map(([key]) => key)
  .sort((a, b) => b.length - a.length)
  .join('|')
export const PseudoClassesAndElementsColonStr = Object.entries(PseudoClassesColon)
  .map(([key]) => key)
  .sort((a, b) => b.length - a.length)
  .join('|')

export interface PseudoVariantOptions {
  /**
   * Generate tagged pseudo selector as `[group=""]` instead of `.group`
   *
   * @default false
   */
  attributifyPseudo?: boolean
  /**
   * Utils prefix
   */
  prefix?: string | string[]
}

export interface PseudoVariantUtilities<Theme extends object = object> {
  getBracket: typeof getBracket
  h: {
    bracket: (s: string, theme?: Theme) => string | undefined
  }
  variantGetBracket: typeof variantGetBracket
}

export function createTaggedPseudoClassMatcher<T extends object = object>(
  tag: string,
  parent: string,
  combinator: string,
  utils: PseudoVariantUtilities,
): VariantObject<T> {
  const { h, variantGetBracket } = utils
  // merge stacked variants of the same tag: `group-hover:group-focus:` -> `.group:hover:focus`
  // `right-to-left`: the segment of the current variant is prepended, merge it with the one that follows
  const rawRE = new RegExp(`^(${escapeRegExp(parent)}:)(\\S+)${escapeRegExp(combinator)}\\1`)
  // `left-to-right`: the segment is appended, merge it with the previous one when both are simple
  // `${parent}:<pseudo>` segments of the same utility and the prefix has not changed in between
  const simpleSegmentRE = new RegExp(`^${escapeRegExp(parent)}:\\S+$`)
  const appendSegment = (input: VariantHandlerContext, prefix: string) => {
    const simple = simpleSegmentRE.test(prefix)
    const previous = input.application
      ? lastAppendedSegments.get(input.application)
      : undefined
    let accumulated = input.prefix
    let segment = `${prefix}${combinator}`
    if (simple && previous && previous.prefix === accumulated && previous.segment.startsWith(`${parent}:`)) {
      accumulated = accumulated.slice(0, -previous.segment.length)
      segment = `${previous.segment.slice(0, -combinator.length)}${prefix.slice(parent.length)}${combinator}`
    }
    const result = `${accumulated}${segment}`
    // rules may probe the handlers with an empty context
    if (input.application) {
      if (simple)
        lastAppendedSegments.set(input.application, { prefix: result, segment })
      else
        lastAppendedSegments.delete(input.application)
    }
    return result
  }
  let splitRE: RegExp
  let pseudoRE: RegExp
  let pseudoColonRE: RegExp
  let pseudoVarRE: RegExp

  const matchBracket = (input: string): [label: string, rest: string, prefix: string] | undefined => {
    const body = variantGetBracket(`${tag}-`, input, [])
    if (!body)
      return

    const [match, rest] = body
    const bracketValue = h.bracket(match)
    if (bracketValue == null)
      return

    const label = rest.split(splitRE, 1)?.[0] ?? ''
    const prefix = `${parent}${escapeSelector(label)}`
    return [
      label,
      input.slice(input.length - (rest.length - label.length - 1)),
      bracketValue.includes('&')
        ? bracketValue.replace(/&/g, () => prefix)
        : `${prefix}${bracketValue}`,
    ]
  }

  const matchPseudo = (input: string): [label: string, rest: string, prefix: string, pseudoKey: string] | undefined => {
    const match = input.match(pseudoRE) || input.match(pseudoColonRE)
    if (!match)
      return

    const [original, fn, pseudoKey] = match
    const label = match[3] ?? ''
    let pseudo = PseudoClasses[pseudoKey] || PseudoClassesColon[pseudoKey] || `:${pseudoKey}`
    if (fn)
      pseudo = `:${fn}(${pseudo})`

    return [
      label,
      input.slice(original.length),
      `${parent}${escapeSelector(label)}${pseudo}`,
      pseudoKey,
    ]
  }

  const matchPseudoVar = (input: string): [label: string, rest: string, prefix: string] | undefined => {
    const match = input.match(pseudoVarRE)
    if (!match)
      return
    const [original, fn, pseudoValue] = match
    const label = match[3] ?? ''
    const pseudo = `:${fn}(${pseudoValue})`

    return [
      label,
      input.slice(original.length),
      `${parent}${escapeSelector(label)}${pseudo}`,
    ]
  }

  return {
    name: `pseudo:${tag}`,
    matchHint: { prefix: `${tag}-` },
    match(input, ctx) {
      if (!(splitRE && pseudoRE && pseudoColonRE)) {
        splitRE = new RegExp(`(?:${ctx.generator.config.separators.join('|')})`)
        pseudoRE = new RegExp(`^${tag}-(?:(?:(${PseudoClassFunctionsStr})-)?(${PseudoClassesStr}))(?:(/[\\w-]+))?(?:${ctx.generator.config.separators.join('|')})`)
        pseudoColonRE = new RegExp(`^${tag}-(?:(?:(${PseudoClassFunctionsStr})-)?(${PseudoClassesColonStr}))(?:(/[\\w-]+))?(?:${ctx.generator.config.separators.filter(x => x !== '-').join('|')})`)
        pseudoVarRE = new RegExp(`^${tag}-(?:(${PseudoClassFunctionsStr})-)?\\[(.+)\\](?:(/[\\w-]+))?(?:${ctx.generator.config.separators.filter(x => x !== '-').join('|')})`)
      }

      if (!input.startsWith(tag))
        return

      const result = matchBracket(input) || matchPseudo(input) || matchPseudoVar(input)
      if (!result)
        return

      const [label, matcher, prefix, pseudoName = ''] = result
      const pseudoSort = getPseudoSortIndex(pseudoName)
      // a labelled variant (`group-hover/menu:`) sorts behind its unlabelled form, as tailwind emits it
      const sort = pseudoSort === undefined
        ? undefined
        : pseudoSort + (label ? 0.5 : 0)

      return {
        matcher,
        sort,
        handle: (input, next) => next({
          ...input,
          prefix: ctx.generator.config.variantApplyOrder === 'left-to-right'
            ? appendSegment(input, prefix)
            : `${prefix}${combinator}${input.prefix}`.replace(rawRE, '$1$2:'),
          sort,
        }),
      }
    },
    multiPass: true,
  }
}

/**
 * Creates the `pseudo:multi` and `pseudo` variants; `only` restricts both to the entries it returns
 * `true` for, so a preset can register part of the table at a position of its own.
 */
export function createPseudoClassesAndElements<T extends object = object>(
  utils: PseudoVariantUtilities,
  only?: (pseudo: string) => boolean,
): VariantObject<T>[] {
  const { h } = utils
  const keeps = (pseudo: string) => !only || only(pseudo)
  const byLength = (a: string, b: string) => b.length - a.length
  const multiStr = Object.keys(PseudoClassesMulti).filter(keeps).sort(byLength).join('|')
  const elementStr = Object.entries(PseudoClasses)
    .filter(([key]) => !(key in PseudoClassesMulti) && keeps(key))
    .map(([key]) => key)
    .sort(byLength)
    .join('|')
  const colonStr = Object.entries(PseudoClassesColon).filter(([key]) => keeps(key)).map(([key]) => key).sort(byLength).join('|')
  const nameStr = colonStr
    ? `${elementStr}|${colonStr}`
    : elementStr
  let PseudoClassesAndElementsRE: RegExp
  let PseudoClassesAndElementsColonRE: RegExp | undefined
  let PseudoClassesMultiRE: RegExp

  const variants: VariantObject<T>[] = []

  if (multiStr) {
    variants.push({
      name: 'pseudo:multi',
      matchHint: { requiresSeparator: true },
      match(input, ctx) {
        if (!PseudoClassesMultiRE) {
          PseudoClassesMultiRE = new RegExp(`^(${multiStr})(?:${ctx.generator.config.separators.join('|')})`)
        }

        const match = input.match(PseudoClassesMultiRE)
        if (match) {
          const pseudos = PseudoClassesMulti[match[1]]
          const sort = getPseudoSortIndex(match[1])
          return pseudos.map((pseudo) => {
            return {
              matcher: input.slice(match[0].length),
              sort,
              handle: (input, next) => next({
                ...input,
                pseudo: `${input.pseudo}${pseudo}`,
                sort,
              }),
            }
          })
        }
      },
      multiPass: false,
      autocomplete: `(${multiStr}):`,
    })
  }

  if (elementStr) {
    variants.push({
      name: 'pseudo',
      matchHint: { requiresSeparator: true },
      match(input, ctx) {
        if (!PseudoClassesAndElementsRE) {
          PseudoClassesAndElementsRE = new RegExp(`^(${elementStr})(?:-(\\d+|\\[(\\w|[+-.])+\\]))?(?:${ctx.generator.config.separators.join('|')})`)
          // an empty part of the table would make the regex match everything
          PseudoClassesAndElementsColonRE = colonStr
            ? new RegExp(`^(${colonStr})(?:${ctx.generator.config.separators.filter(x => x !== '-').join('|')})`)
            : undefined
        }

        const match = input.match(PseudoClassesAndElementsRE) || (PseudoClassesAndElementsColonRE && input.match(PseudoClassesAndElementsColonRE))
        if (match) {
          let pseudo = PseudoClasses[match[1]] || PseudoClassesColon[match[1]] || `:${match[1]}`
          if (match[2]) {
            let anPlusB: string | undefined
            if (match[2].startsWith('[') && match[2].endsWith(']')) {
              // Handle bracket notation like [2n+1] or [odd]
              anPlusB = h.bracket(match[2])
            }
            else {
              // Handle simple numeric notation like 2, 3, etc.
              anPlusB = match[2]
            }
            if (anPlusB) {
              pseudo = pseudo.replace(PseudoPlaceholder, anPlusB)
            }
          }

          // order of pseudo classes
          const index = getPseudoSortIndex(match[1])

          return {
            matcher: input.slice(match[0].length),
            sort: index,
            handle: (input, next) => {
              const selectors = (pseudo.includes('::') && !excludedPseudo.includes(pseudo))
                ? {
                    pseudo: `${input.pseudo}${pseudo}`,
                  }
                : {
                    selector: `${input.selector}${pseudo}`,
                  }

              return next({
                ...input,
                ...selectors,
                sort: index,
                noMerge: true,
              })
            },
          }
        }
      },
      multiPass: true,
      autocomplete: `(${nameStr}):`,
    })
  }

  return variants
}

export function createPseudoClassFunctions<T extends object = object>(
  utils: PseudoVariantUtilities,
  functions: readonly string[] = PseudoClassFunctions,
): VariantObject<T> {
  const { getBracket, h } = utils
  // Registered together they take one position in the registration order; a preset that needs
  // `not` and `has` at the positions tailwind gives them passes them one at a time.
  const functionsStr = functions.join('|')
  let PseudoClassFunctionsRE: RegExp
  let PseudoClassColonFunctionsRE: RegExp
  let PseudoClassVarFunctionRE: RegExp
  return {
    matchHint: { requiresSeparator: true, includes: '-' },
    match(input, ctx) {
      if (!(PseudoClassFunctionsRE && PseudoClassColonFunctionsRE)) {
        PseudoClassFunctionsRE = new RegExp(`^(${functionsStr})-(${PseudoClassesStr})(?:${ctx.generator.config.separators.join('|')})`)
        PseudoClassColonFunctionsRE = new RegExp(`^(${functionsStr})-(${PseudoClassesColonStr})(?:${ctx.generator.config.separators.filter(x => x !== '-').join('|')})`)
        PseudoClassVarFunctionRE = new RegExp(`^(${functionsStr})-(\\[.+\\])(?:${ctx.generator.config.separators.filter(x => x !== '-').join('|')})`)
      }

      const match = input.match(PseudoClassFunctionsRE) || input.match(PseudoClassColonFunctionsRE) || input.match(PseudoClassVarFunctionRE)
      if (match) {
        const fn = match[1]
        const fnVal = getBracket(match[2], '[', ']')
        const pseudo = fnVal
          ? h.bracket(match[2])
          : (PseudoClasses[match[2]] || PseudoClassesColon[match[2]] || `:${match[2]}`)
        return {
          matcher: input.slice(match[0].length),
          selector: s => `${s}:${fn}(${pseudo})`,
        }
      }
    },
    multiPass: true,
    autocomplete: `(${functionsStr})-(${PseudoClassesStr}|${PseudoClassesColonStr}):`,
  }
}

export function createTaggedPseudoClasses<T extends object = object>(
  options: PseudoVariantOptions,
  utils: PseudoVariantUtilities,
): VariantObject<T>[] {
  const attributify = !!options?.attributifyPseudo
  let firstPrefix = options?.prefix ?? ''
  firstPrefix = escapeSelector((Array.isArray(firstPrefix)
    ? firstPrefix
    : [firstPrefix]).filter(Boolean)[0] ?? '')
  const tagWithPrefix = (tag: string, combinator: string) => createTaggedPseudoClassMatcher<T>(tag, attributify
    ? `[${firstPrefix}${tag}=""]`
    : `.${firstPrefix}${tag}`, combinator, utils)

  return [
    tagWithPrefix('group', ' '),
    tagWithPrefix('peer', '~'),
    tagWithPrefix('parent', '>'),
    tagWithPrefix('previous', '+'),
  ]
}

// Must stay anchored: the matcher below slices from index 0, so a mid-string match would corrupt it.
const PartClassesRE = /^(part-\[(.+)\]:)(.+)/

export function createPartClasses<T extends object = object>(): VariantObject<T> {
  return {
    matchHint: { prefix: 'part-[' },
    match(input) {
      const match = input.match(PartClassesRE)
      if (match) {
        const part = `part(${match[2]})`
        return {
          matcher: input.slice(match[1].length),
          selector: s => `${s}::${part}`,
        }
      }
    },
    multiPass: true,
  }
}
