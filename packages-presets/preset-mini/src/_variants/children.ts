import type { Variant } from '@unocss/core'
import { toEscapedSelector } from '@unocss/core'

const classSelectorRE = /^\.(?:\\[0-9a-f]{1,6} ?|\\[^0-9a-f]|[^\s:[\]>+~\\])+/i
const attributifySelectorRE = /^\[(?:\\.|[^\]])+\]/

function splitChildSuffix(selector: string, escapedRaw: string): [base: string, suffix: string] | undefined {
  if (selector.startsWith(escapedRaw)) {
    return [
      escapedRaw,
      selector.slice(escapedRaw.length),
    ]
  }

  // Shortcuts or custom override selectors may not match `ctx.rawSelector`.
  const match = selector.startsWith('.')
    ? selector.match(classSelectorRE)
    : selector.startsWith('[')
      ? selector.match(attributifySelectorRE)
      : undefined

  if (!match)
    return undefined

  const base = match[0]
  const suffix = selector.slice(base.length)
  if (suffix.startsWith(' $$ '))
    return undefined

  return [base, suffix]
}

export const variantChildren: Variant[] = [
  {
    name: '*',
    match(matcher, ctx) {
      let rest: string | undefined
      for (const separator of ctx.generator.config.separators) {
        if (matcher.startsWith(`*${separator}`)) {
          rest = matcher.slice(separator.length + 1)
          break
        }
      }
      if (rest == null)
        return

      return {
        matcher: rest,
        handle: (input, next) => {
          if (ctx.generator.config.variantApplyOrder === 'left-to-right') {
            return next({
              ...input,
              selector: `${input.selector} > *`,
            })
          }

          // In right-to-left mode, selector modifiers to the right of `*` have
          // already been applied to `input.selector`. Temporarily strip them so
          // variants to the left of `*` target the parent selector, then reattach
          // the child modifiers after `> *`.
          const escapedRaw = toEscapedSelector(ctx.rawSelector)
          const split = splitChildSuffix(input.selector, escapedRaw)
          if (!split) {
            const res = next(input)
            return {
              ...res,
              selector: `${res.selector} > *`,
            }
          }

          const [base, suffix] = split
          const res = next({
            ...input,
            selector: base,
          })
          return {
            ...res,
            selector: `${res.selector} > *${suffix}`,
          }
        },
      }
    },
    multiPass: true,
    autocomplete: '*:',
  },
]
