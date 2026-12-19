import type { VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { variantGetParameter } from '@unocss/rule-utils'
import { h } from '../utils'

/**
 * Tells whether a feature query is a single parenthesized group, so that
 * prefixing it with `not` needs no extra parentheses. Conditions with a
 * top-level combinator and conditions that are already negated do.
 */
function isSingleCondition(condition: string): boolean {
  if (/^not\b/i.test(condition))
    return false
  if (!condition.startsWith('(') || !condition.endsWith(')'))
    return false
  let depth = 0
  for (let i = 0; i < condition.length; i++) {
    if (condition[i] === '(') {
      depth++
    }
    else if (condition[i] === ')') {
      depth--
      if (depth === 0)
        return i === condition.length - 1
    }
  }
  return false
}

export const variantSupports: VariantObject<Theme> = {
  name: 'supports',
  // `not-supports-*` also starts with the `supports-` substring, so the hint
  // has to accept both forms instead of requiring the literal prefix.
  matchHint: { includes: 'supports-' },
  match(matcher, ctx) {
    const negated = matcher.startsWith('not-supports-')
    const variant = variantGetParameter(
      negated ? 'not-supports-' : 'supports-',
      matcher,
      ctx.generator.config.separators,
    )
    if (variant) {
      const [match, rest] = variant

      let supports = h.bracket(match, ctx.theme) ?? ''
      if (supports === '')
        supports = ctx.theme.supports?.[match] ?? ''

      if (supports) {
        if (/^[\w-]+$/.test(supports))
          supports = `(${supports}: var(--un))`

        supports = supports
          .replace(/\b(and|or|not)\b/gi, ' $1 ')
          .replace(/\s+/g, ' ')
          .trim()

        if (!(supports.startsWith('(') && supports.endsWith(')')) && !/^not\b/i.test(supports)) {
          supports = `(${supports})`
        }

        // `not-supports-*` is Tailwind's negated feature query, e.g.
        // `not-supports-[display:grid]` -> `@supports not (display:grid)`.
        // `not` only binds the next term, so a compound or already negated
        // condition has to be wrapped in its own pair of parentheses.
        if (negated)
          supports = `not ${isSingleCondition(supports) ? supports : `(${supports})`}`

        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent ? `${input.parent} $$ ` : ''}@supports ${supports}`,
          }),
        }
      }
    }
  },
  multiPass: true,
}
