import type { VariantHandler, VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { variantBreakpoints, variantMinBreakpoints } from './breakpoints'
import { variantContainerQuery } from './container'
import { variantContrasts, variantForcedColors, variantInvertedColors, variantMotions, variantNoscript, variantOrientations, variantPointers, variantPrint, variantScripting } from './media'

const conditionRE = /^(@media |@container (?:[^\s(]+ )?)(.+)$/

function negateCondition(parent: string) {
  return parent.replace(conditionRE, (_, rule: string, query: string) =>
    // `not` only binds the next term, so a compound query needs its own parentheses.
    `${rule}not ${query.includes(') and (')
      ? `(${query})`
      : query}`)
}

/**
 * Tailwind v4 negates media and container queries with `not-`, e.g. `not-print:flex`
 * -> `@media not print` and `not-sm:flex` -> `@media not (min-width: 40rem)`. The rest
 * of the matcher is handed to the variant that owns the query and its parent is negated.
 */
export function variantNotQueries(): VariantObject<Theme> {
  const variants = [
    variantNoscript,
    variantScripting,
    variantPrint,
    ...variantContrasts,
    ...variantMotions,
    ...variantOrientations,
    ...variantForcedColors,
    ...variantInvertedColors,
    ...variantPointers,
    variantContainerQuery,
    variantMinBreakpoints(),
    variantBreakpoints(),
  ] as VariantObject<Theme>[]

  return {
    name: 'not-queries',
    matchHint: { prefix: 'not-' },
    match(matcher, ctx) {
      if (!matcher.startsWith('not-'))
        return

      const rest = matcher.slice('not-'.length)
      for (const variant of variants) {
        const matched = variant.match(rest, ctx) as VariantHandler | undefined
        // `min-[...]` and `max-[...]` are also found behind other variants, as in
        // `not-hover:min-[300px]:flex`, where `not-` does not belong to them.
        if (!matched?.handle || !matched.matcher || !rest.endsWith(matched.matcher))
          continue

        return {
          matcher: matched.matcher,
          handle: (input, next) => matched.handle!(
            { ...input, parent: undefined, parentOrder: undefined },
            output => next({
              ...output,
              parent: `${input.parent
                ? `${input.parent} $$ `
                : ''}${negateCondition(output.parent!)}`,
              // Like Tailwind, keep the order of the queries among each other, but put
              // all negated ones before `@sm`, `max-sm`, `sm`, ... which start at ~1000.
              parentOrder: output.parentOrder == null
                ? input.parentOrder
                : output.parentOrder / 10,
            }),
          ),
        }
      }
    },
    multiPass: true,
  }
}
