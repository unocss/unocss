import type { Variant } from '@unocss/core'
import type { Theme } from '../theme'
import { variantMatcher } from '@unocss/rule-utils'

export const variantChildren: Variant<Theme>[] = [
  // `:is()` keeps the whole complex selector one unit, as Tailwind writes it, so a variant that
  // follows attaches to the child rather than to the utility element.
  variantMatcher('*', input => ({ selector: `:is(${input.selector} > *)` })),
  variantMatcher('**', input => ({ selector: `:is(${input.selector} *)` })),
]
