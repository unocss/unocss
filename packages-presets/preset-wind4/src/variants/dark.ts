import type { Variant } from '@unocss/core'
import type { PresetWind4Options } from '..'
import type { Theme } from '../theme'
import { variantMatcher, variantParentMatcher, variantPrefix } from '@unocss/rule-utils'

// the colour scheme blocks come after the width breakpoints (3000 ± offset) and before `print`, which
// is where Tailwind puts them
const COLOR_SCHEME_PARENT_ORDER = 3050

export function variantColorsMediaOrClass(options: PresetWind4Options = {}): Variant<Theme>[] {
  if (options?.dark === 'class' || typeof options.dark === 'object') {
    const { dark = '.dark', light = '.light' } = typeof options.dark === 'string'
      ? {}
      : options.dark

    return [
      variantMatcher('dark', (input, ctx) => ({ prefix: variantPrefix(input, `${dark} $$ `, ctx) })),
      variantMatcher('light', (input, ctx) => ({ prefix: variantPrefix(input, `${light} $$ `, ctx) })),
    ] as Variant<Theme>[]
  }

  return [
    variantParentMatcher('dark', '@media (prefers-color-scheme: dark)', COLOR_SCHEME_PARENT_ORDER),
    variantParentMatcher('light', '@media (prefers-color-scheme: light)', COLOR_SCHEME_PARENT_ORDER),
  ] as Variant<Theme>[]
}

export const variantColorsScheme: Variant<Theme>[] = [
  variantMatcher('.dark', (input, ctx) => ({ prefix: variantPrefix(input, '.dark $$ ', ctx) })),
  variantMatcher('.light', (input, ctx) => ({ prefix: variantPrefix(input, '.light $$ ', ctx) })),
  variantParentMatcher('@dark', '@media (prefers-color-scheme: dark)', COLOR_SCHEME_PARENT_ORDER),
  variantParentMatcher('@light', '@media (prefers-color-scheme: light)', COLOR_SCHEME_PARENT_ORDER),
  variantParentMatcher('not-dark', '@media not (prefers-color-scheme: dark)', COLOR_SCHEME_PARENT_ORDER),
]
