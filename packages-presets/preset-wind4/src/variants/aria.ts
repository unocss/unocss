import type { Variant, VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { quoteAttributeValue, variantGetParameter } from '@unocss/rule-utils'
import { h } from '../utils'

export const variantAria: VariantObject<Theme> = {
  name: 'aria',
  matchHint: { startChars: 'an', includes: 'aria-' },
  match(matcher, ctx) {
    const negated = matcher.startsWith('not-aria-')
    const prefix = `${negated ? 'not-' : ''}aria-`
    const variant = variantGetParameter(prefix, matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const aria = quoteAttributeValue(h.bracket(match, ctx.theme) ?? ctx.theme.aria?.[match] ?? '')
      if (aria) {
        const selector = `[aria-${aria}]`
        return {
          matcher: rest,
          variantValue: {
            kind: matcher.startsWith(`${prefix}[`)
              ? 'arbitrary'
              : 'named',
            value: match,
          },
          selector: s => `${s}${negated
            ? `:not(${selector})`
            : selector}`,
        }
      }
    }
  },
  multiPass: true,
  autocomplete: 'aria-$aria',
}

function taggedAria(tagName: string): Variant<Theme> {
  return {
    name: `${tagName}-aria`,
    matchHint: { prefix: `${tagName}-`, includes: 'aria-' },
    match(matcher, ctx) {
      const negated = matcher.startsWith(`${tagName}-not-aria-`)
      const prefix = `${tagName}-${negated ? 'not-' : ''}aria-`
      const variant = variantGetParameter(prefix, matcher, ctx.generator.config.separators)
      if (variant) {
        const [match, rest, label] = variant
        const ariaAttribute = quoteAttributeValue(h.bracket(match, ctx.theme) ?? ctx.theme.aria?.[match] ?? '')
        if (ariaAttribute) {
          const attribute = negated
            ? `:not([aria-${ariaAttribute}])`
            : `[aria-${ariaAttribute}]`
          const tagSelectorMap: Record<string, string> = {
            group: `&:is(:where(.group${label
              ? `\\/${label}`
              : ''})${attribute} *)`,
            peer: `&:is(:where(.peer${label
              ? `\\/${label}`
              : ''})${attribute} ~ *)`,
            previous: `:where(*${attribute} + &)`,
            parent: `:where(*${attribute} > &)`,
            has: `&:has(*${attribute})`,
            in: `:where(*${attribute}) &`,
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
                : ''}${input.selector}`,
              selector: tagSelectorMap[tagName],
            }),
          }
        }
      }
    },
    multiPass: true,
  }
}

export const variantTaggedAriaAttributes: Variant<Theme>[] = [
  taggedAria('group'),
  taggedAria('peer'),
  taggedAria('parent'),
  taggedAria('previous'),
  taggedAria('in'),
  taggedAria('has'),
]
