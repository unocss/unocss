import type { VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { variantBreakpoints as sharedVariantBreakpoints } from '@unocss/rule-utils'

export function variantBreakpoints(): VariantObject<Theme> {
  return sharedVariantBreakpoints('breakpoint') as VariantObject<Theme>
}

/**
 * Tailwind v4 also accepts a plain breakpoint with an explicit `min-` prefix,
 * where `min-sm:flex` is the same as `sm:flex`. The shared breakpoint variant
 * only knows `max-`, `lt-` and `at-`, so `min-<breakpoint>` is resolved here by
 * handing the rest of the matcher to it. `min-[...]` is skipped and keeps going
 * through the shared variant, which already handles arbitrary breakpoint sizes.
 */
export function variantMinBreakpoints(): VariantObject<Theme> {
  const shared = variantBreakpoints()

  return {
    name: 'min-breakpoints',
    match(matcher, ctx) {
      if (!matcher.startsWith('min-') || matcher.startsWith('min-['))
        return
      return shared.match(matcher.slice('min-'.length), ctx)
    },
  }
}
