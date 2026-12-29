import type { Variant, VariantContext, VariantObject, VariantValue } from '@unocss/core'
import type { Theme } from '../theme'
import { quoteAttributeValue, variantGetParameter } from '@unocss/rule-utils'
import { h } from '../utils'

/**
 * Match `${prefix}data-*` and its negated form `${prefix}not-data-*`,
 * returning the attribute selector, e.g. `[data-foo]` or `:not([data-foo])`.
 */
function matchDataAttribute(prefix: string, matcher: string, ctx: Readonly<VariantContext<Theme>>): [selector: string, rest: string, label: string, value: VariantValue] | undefined {
  const negated = matcher.startsWith(`${prefix}not-data-`)
  const paramPrefix = `${prefix}${negated ? 'not-' : ''}data-`
  const variant = variantGetParameter(paramPrefix, matcher, ctx.generator.config.separators)
  if (variant) {
    const [match, rest, label] = variant
    // a bare name that is not in `theme.data` is a boolean attribute, like Tailwind v4's `data-active:`
    const dataAttribute = quoteAttributeValue(h.bracket(match, ctx.theme) ?? ctx.theme.data?.[match] ?? (/^[a-z][\w-]*$/i.test(match)
      ? match
      : ''))
    if (dataAttribute) {
      const selector = `[data-${dataAttribute}]`
      return [
        negated
          ? `:not(${selector})`
          : selector,
        rest,
        label,
        {
          kind: matcher.startsWith(`${paramPrefix}[`)
            ? 'arbitrary'
            : 'named',
          value: match,
        },
      ]
    }
  }
}

export const variantDataAttribute: VariantObject<Theme> = {
  name: 'data',
  matchHint: { startChars: 'dn', includes: 'data-' },
  match(matcher, ctx) {
    const variant = matchDataAttribute('', matcher, ctx)
    if (variant) {
      const [selector, rest, , value] = variant
      return {
        matcher: rest,
        variantValue: value,
        selector: s => `${s}${selector}`,
      }
    }
  },
  multiPass: true,
}

/** the negated form sorts by the `not` variant's position, like Tailwind's compound `not-data-*` */
export const variantNotDataAttribute: VariantObject<Theme> = {
  name: 'not-data',
  matchHint: { prefix: 'not-data-' },
  match(matcher, ctx) {
    if (!matcher.startsWith('not-data-'))
      return
    return variantDataAttribute.match(matcher, ctx)
  },
  multiPass: true,
}

function taggedData(tagName: string): Variant<Theme> {
  return {
    name: `${tagName}-data`,
    matchHint: { prefix: `${tagName}-`, includes: 'data-' },
    match(matcher, ctx) {
      const variant = matchDataAttribute(`${tagName}-`, matcher, ctx)
      if (variant) {
        const [selector, rest, label, value] = variant
        const tagSelectorMap: Record<string, string> = {
          group: `&:is(:where(.group${label
            ? `\\/${label}`
            : ''})${selector} *)`,
          peer: `&:is(:where(.peer${label
            ? `\\/${label}`
            : ''})${selector} ~ *)`,
          previous: `:where(*${selector} + &)`,
          parent: `:where(*${selector} > &)`,
          has: `&:has(*${selector})`,
          in: `:where(*${selector}) &`,
        }

        return {
          matcher: rest,
          variantValue: value,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}${input.selector}`,
            selector: tagSelectorMap[tagName],
          }),
        }
      }
    },
    multiPass: true,
  }
}

export const variantTaggedDataAttributes: Variant<Theme>[] = [
  taggedData('group'),
  taggedData('peer'),
  taggedData('parent'),
  taggedData('previous'),
  taggedData('in'),
  taggedData('has'),
]
