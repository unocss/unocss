import type { VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { resolveBreakpoints, variantBreakpoints as sharedVariantBreakpoints } from '@unocss/rule-utils'

export function variantBreakpoints(): VariantObject<Theme> {
  return sharedVariantBreakpoints('breakpoint') as VariantObject<Theme>
}

/**
 * Tailwind v4 also accepts a plain breakpoint with an explicit `min-` prefix,
 * where `min-sm:flex` is the same as `sm:flex`. The shared breakpoint variant
 * only knows `max-`, `lt-` and `at-`, so `min-<breakpoint>` is resolved here by
 * handing the rest of the matcher to it. `min-[...]` is skipped and keeps going
 * through the shared variant, which already handles arbitrary breakpoint sizes.
 * A breakpoint configured under an explicit `min-*` key keeps its own value,
 * and only a plain configured breakpoint is aliased, so `min-max-sm` is left
 * alone instead of turning into a max-width query.
 */
export function variantMinBreakpoints(): VariantObject<Theme> {
  const shared = variantBreakpoints()

  return {
    name: 'min-breakpoints',
    match(matcher, ctx) {
      if (!matcher.startsWith('min-') || matcher.startsWith('min-['))
        return

      const rest = matcher.slice('min-'.length)
      const points = new Set((resolveBreakpoints(ctx, 'breakpoint') ?? []).map(({ point }) => point))

      let name = rest
      for (const separator of ctx.generator.config.separators) {
        const index = rest.indexOf(separator)
        if (index !== -1 && index < name.length)
          name = rest.slice(0, index)
      }

      if (points.has(`min-${name}`))
        return shared.match(matcher, ctx)

      if (!points.has(name))
        return

      return shared.match(rest, ctx)
    },
  }
}
