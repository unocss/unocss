import type { VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { variantGetParameter } from '@unocss/rule-utils'
import { h } from '../utils'

export const variantSupports: VariantObject<Theme> = {
  name: 'supports',
  // `supports-*` starts with `s`, `not-supports-*` with `n`; the first
  // character keeps the dispatch table small while `includes` matches both.
  matchHint: { startChars: 'sn', includes: 'supports-' },
  match(matcher, ctx) {
    const negated = matcher.startsWith('not-supports-')
    const prefix = negated ? 'not-supports-' : 'supports-'
    const variant = variantGetParameter(
      prefix,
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

        // `not-supports-*` is Tailwind's negated feature query, e.g.
        // `not-supports-[display:grid]` -> `@supports not (display:grid)`.
        // `not` only binds the next term, so the operand always gets its own
        // pair of parentheses no matter what it contains; the normalization
        // below then leaves the result alone because it starts with `not`.
        if (negated)
          supports = `not (${supports})`

        supports = supports
          .replace(/\b(and|or|not)\b/gi, ' $1 ')
          .replace(/\s+/g, ' ')
          .trim()

        if (!(supports.startsWith('(') && supports.endsWith(')')) && !/^not\b/i.test(supports)) {
          supports = `(${supports})`
        }

        return {
          matcher: rest,
          variantValue: {
            kind: matcher.startsWith(`${prefix}[`)
              ? 'arbitrary'
              : 'named',
            value: match,
          },
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}@supports ${supports}`,
          }),
        }
      }
    }
  },
  multiPass: true,
}

/** the negated form sorts by the `not` variant's position, like Tailwind's compound `not-supports-*` */
export const variantNotSupports: VariantObject<Theme> = {
  name: 'not-supports',
  matchHint: { prefix: 'not-supports-' },
  match(matcher, ctx) {
    if (!matcher.startsWith('not-supports-'))
      return
    return variantSupports.match(matcher, ctx)
  },
  multiPass: true,
}
