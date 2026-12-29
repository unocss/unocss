import type { VariantContext, VariantObject } from '@unocss/core'
import type { Theme } from '../theme'
import { resolveBreakpoints, variantBreakpoints as sharedVariantBreakpoints } from '@unocss/rule-utils'

/**
 * Tailwind v4 also accepts a plain breakpoint with an explicit `min-` prefix, where `min-sm:flex`
 * is the same as `sm:flex`. The shared breakpoint variant only knows `max-`, `lt-` and `at-`, so
 * the prefix is stripped here and the rest of the matcher is handed to it. `min-[...]` is skipped
 * and keeps going through the shared variant, which already handles arbitrary breakpoint sizes. A
 * breakpoint configured under an explicit `min-*` key keeps its own value, and only a plain
 * configured breakpoint is aliased, so `min-max-sm` is left alone instead of turning into a
 * max-width query.
 *
 * The alias resolves inside the breakpoint variant so the utility keeps the variant's registry
 * position and only its `parentOrder` differs: `min-md:` then sorts with `md:` by breakpoint size,
 * where a variant of its own would take a position ahead of every breakpoint.
 */
export function variantBreakpoints(): VariantObject<Theme> {
  const shared = sharedVariantBreakpoints('breakpoint') as VariantObject<Theme>

  return {
    ...shared,
    match(matcher, ctx) {
      return shared.match(resolveMinBreakpoint(matcher, ctx) ?? matcher, ctx)
    },
  }
}

/** the alias exported on its own; the preset registers `variantBreakpoints` for the ordering above */
export function variantMinBreakpoints(): VariantObject<Theme> {
  const shared = variantBreakpoints()

  return {
    name: 'min-breakpoints',
    match(matcher, ctx) {
      const resolved = resolveMinBreakpoint(matcher, ctx)
      return resolved === undefined
        ? undefined
        : shared.match(resolved, ctx)
    },
  }
}

/** the matcher to hand to the breakpoint variant: `rest` for `min-<named>`, `matcher` for an explicit key */
function resolveMinBreakpoint(matcher: string, ctx: VariantContext<Theme>): string | undefined {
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
    return matcher

  if (!points.has(name))
    return

  return rest
}
