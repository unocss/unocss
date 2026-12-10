import type { Rule, RuleContext, VariantHandler } from '@unocss/core'
import type { Theme } from '../theme'
import { defineProperty, directionMap, directionSize, h, numberResolver, trackTheme } from '../utils'

export const paddings: Rule<Theme>[] = [
  [/^pa?()-?(.+)$/, directionSize('padding'), { autocomplete: ['(m|p)<num>', '(m|p)-<num>'] }],
  [/^p-?xy()()$/, directionSize('padding'), { autocomplete: '(m|p)-(xy)' }],
  [/^p-?([xy])(?:-?(.+))?$/, directionSize('padding')],
  [/^p-?([rltbse])(?:-?(.+))?$/, directionSize('padding'), { autocomplete: '(m|p)<directions>-<num>' }],
  [/^p-(block|inline)(?:-(.+))?$/, directionSize('padding'), { autocomplete: '(m|p)-(block|inline)-<num>' }],
  [/^p-?([bi][se])(?:-?(.+))?$/, directionSize('padding'), { autocomplete: '(m|p)-(bs|be|is|ie)-<num>' }],
]

export const margins: Rule<Theme>[] = [
  [/^ma?()-?(.+)$/, directionSize('margin')],
  [/^m-?xy()()$/, directionSize('margin')],
  [/^m-?([xy])(?:-?(.+))?$/, directionSize('margin')],
  [/^m-?([rltbse])(?:-?(.+))?$/, directionSize('margin')],
  [/^m-(block|inline)(?:-(.+))?$/, directionSize('margin')],
  [/^m-?([bi][se])(?:-?(.+))?$/, directionSize('margin')],
]

export const spaces: Rule<Theme>[] = [
  [/^space-([xy])-(.+)$/, handlerSpace, { autocomplete: ['space-(x|y)', 'space-(x|y)-reverse', 'space-(x|y)-$spacing'] }],
  [/^space-([xy])-reverse$/, function* ([m, d]: string[], { symbols }: RuleContext<Theme>) {
    yield {
      [symbols.variants]: [notLastChildSelectorVariant(m)],
      [`--un-space-${d}-reverse`]: '1',
    }
    yield defineProperty(`--un-space-${d}-reverse`, { initialValue: 0 })
  }],
]

export function notLastChildSelectorVariant(s: string): VariantHandler {
  return {
    matcher: s,
    order: 1,
    handle: (input, next) => {
      // Ancestor prefixes, such as `dark:` or `rtl:`, are separated from the
      // element by a scope placeholder. They stay outside the `:where()` so
      // their specificity still beats a later rule on the same element.
      const scopeIndex = input.prefix.lastIndexOf(' $$ ')
      const ancestorPrefix = scopeIndex === -1 ? '' : input.prefix.slice(0, scopeIndex + 4)
      const elementPrefix = scopeIndex === -1 ? input.prefix : input.prefix.slice(scopeIndex + 4)

      return next({
        ...input,
        // Prefixes added by variants such as `peer-*` and `group-*` apply to
        // the utility element itself, so they belong inside the `:where()`
        // together with the selector: the child combinator has to apply to the
        // utility element, not to the prefix.
        parent: `${input.parent ? `${input.parent} $$ ` : ''}${elementPrefix}${input.selector}`,
        prefix: ancestorPrefix,
        selector: ':where(&>:not(:last-child))',
      })
    },
  }
}

function* handlerSpace([m, d, s]: string[], { theme, symbols }: RuleContext<Theme>) {
  let v: string | undefined
  const num = numberResolver(s)
  if (num != null) {
    trackTheme(theme, `spacing`)
    v = `calc(var(--spacing) * ${num})`
  }
  else {
    v = theme.spacing?.[s] ?? h.bracket.cssvar.auto.fraction.rem(s || '1', theme)
  }

  if (v != null) {
    const results = directionMap[d === 'x' ? 'inline' : 'block'].map((item, index): [string, string] => {
      const key = `margin${item}`
      const value = `calc(${v} * ${index === 0 ? `var(--un-space-${d}-reverse)` : `calc(1 - var(--un-space-${d}-reverse))`})`
      return [key, value]
    })

    if (results) {
      yield {
        [symbols.variants]: [notLastChildSelectorVariant(m)],
        [`--un-space-${d}-reverse`]: '0',
        ...Object.fromEntries(results),
      }
      yield defineProperty(`--un-space-${d}-reverse`, { initialValue: 0 })
    }
  }
}
