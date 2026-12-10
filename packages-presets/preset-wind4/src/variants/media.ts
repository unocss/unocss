import type { Variant, VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { variantGetParameter, variantParentMatcher } from '@unocss/rule-utils'
import { h } from '../utils'
import { variantParentOrder } from './parent-order'

export const variantNoscript: VariantObject = variantParentMatcher('noscript', '@media (scripting: none)', variantParentOrder.noscript)

export const variantScripting: VariantObject<Theme> = {
  name: 'scripting',
  matchHint: { prefix: 'script' },
  match(matcher, ctx) {
    const variant = variantGetParameter(['script-', 'scripting-'], matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const scriptingValues = ['none', 'initial-only', 'enabled']

      if (scriptingValues.includes(match)) {
        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent ? `${input.parent} $$ ` : ''}@media (scripting: ${match})`,
          }),
        }
      }
    }
  },
  multiPass: true,
  autocomplete: ['(scripting|script)-(none|initial-only|enabled)'],
}

export const variantPrint = variantParentMatcher('print', '@media print', variantParentOrder.print) as VariantObject<Theme>

export const variantCustomMedia: VariantObject<Theme> = {
  name: 'media',
  matchHint: { prefix: 'media-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('media-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant

      let media = h.bracket(match, ctx.theme) ?? ''
      if (media === '')
        media = ctx.theme.media?.[match] ?? ''

      if (media) {
        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent ? `${input.parent} $$ ` : ''}@media ${media}`,
          }),
        }
      }
    }
  },
  multiPass: true,
  autocomplete: 'media-$media',
}

export const variantContrasts: Variant<Theme>[] = [
  variantParentMatcher('contrast-more', '@media (prefers-contrast: more)'),
  variantParentMatcher('contrast-less', '@media (prefers-contrast: less)'),
]

export const variantMotions: Variant<Theme>[] = [
  variantParentMatcher('motion-safe', '@media (prefers-reduced-motion: no-preference)'),
  variantParentMatcher('motion-reduce', '@media (prefers-reduced-motion: reduce)'),
]

export const variantOrientations: Variant<Theme>[] = [
  variantParentMatcher('portrait', '@media (orientation: portrait)', variantParentOrder.portrait),
  variantParentMatcher('landscape', '@media (orientation: landscape)', variantParentOrder.landscape),
]

export const variantForcedColors: Variant<Theme>[] = [
  variantParentMatcher('forced-colors', '@media (forced-colors: active)', variantParentOrder.forcedColors),
]

export const variantInvertedColors: Variant<Theme>[] = [
  variantParentMatcher('inverted-colors', '@media (inverted-colors: inverted)', variantParentOrder.invertedColors),
]

export const variantPointers: Variant<Theme>[] = [
  variantParentMatcher('pointer-none', '@media (pointer: none)', variantParentOrder.pointerNone),
  variantParentMatcher('pointer-coarse', '@media (pointer: coarse)', variantParentOrder.pointerCoarse),
  variantParentMatcher('pointer-fine', '@media (pointer: fine)', variantParentOrder.pointerFine),
  variantParentMatcher('any-pointer-none', '@media (any-pointer: none)', variantParentOrder.anyPointerNone),
  variantParentMatcher('any-pointer-coarse', '@media (any-pointer: coarse)', variantParentOrder.anyPointerCoarse),
  variantParentMatcher('any-pointer-fine', '@media (any-pointer: fine)', variantParentOrder.anyPointerFine),
]
