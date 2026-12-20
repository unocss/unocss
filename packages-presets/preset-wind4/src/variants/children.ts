import type { Variant, VariantObject } from '@unocss/core'
import type { Theme } from '../theme'

/**
 * A child variant that may repeat itself: Tailwind lets `*:` select a grandchild (`*:*:`), while the
 * matcher drops a variant it has already applied unless the variant sets `multiPass`.
 */
function childrenVariant(name: string, child: string): VariantObject<Theme> {
  const nameLen = name.length
  return {
    name,
    multiPass: true,
    matchHint: { prefix: name, requiresSeparator: true },
    match(input, ctx) {
      if (!input.startsWith(name))
        return
      for (const separator of ctx.generator.config.separators) {
        if (input.startsWith(separator, nameLen)) {
          return {
            matcher: input.slice(nameLen + separator.length),
            // `:is()` keeps the whole complex selector one unit, as Tailwind writes it, so a variant
            // that follows attaches to the child rather than to the utility element
            selector: (selector: string) => `:is(${selector} ${child})`,
          }
        }
      }
    },
    autocomplete: `${name}:`,
  }
}

export const variantChildren: Variant<Theme>[] = [
  childrenVariant('*', '> *'),
  childrenVariant('**', '*'),
]
