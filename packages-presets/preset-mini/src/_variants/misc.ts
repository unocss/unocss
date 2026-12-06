import type { Variant } from '@unocss/core'
import { getBracket, h, hasThemeFn, transformThemeFn, variantGetBracket, variantGetParameter } from '../utils'

export const variantSelector: Variant = {
  name: 'selector',
  [Symbol.for('unocss.variant.hint')]: { prefix: 'selector-[' },
  match(matcher, ctx) {
    const variant = variantGetBracket('selector-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const selector = h.bracket(match)
      if (selector) {
        return {
          matcher: rest,
          selector: () => selector,
        }
      }
    }
  },
}

export const variantCssLayer: Variant = {
  name: 'layer',
  [Symbol.for('unocss.variant.hint')]: { prefix: 'layer-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('layer-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const layer = h.bracket(match) ?? match
      if (layer) {
        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent ? `${input.parent} $$ ` : ''}@layer ${layer}`,
          }),
        }
      }
    }
  },
}

export const variantInternalLayer: Variant = {
  name: 'uno-layer',
  [Symbol.for('unocss.variant.hint')]: { prefix: 'uno-layer-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('uno-layer-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const layer = h.bracket(match) ?? match
      if (layer) {
        return {
          matcher: rest,
          layer,
        }
      }
    }
  },
}

export const variantScope: Variant = {
  name: 'scope',
  [Symbol.for('unocss.variant.hint')]: { prefix: 'scope-[' },
  match(matcher, ctx) {
    const variant = variantGetBracket('scope-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const scope = h.bracket(match)
      if (scope) {
        return {
          matcher: rest,
          selector: s => `${scope} $$ ${s}`,
        }
      }
    }
  },
}

export const variantVariables: Variant = {
  name: 'variables',
  [Symbol.for('unocss.variant.hint')]: { startChars: '[', requiresSeparator: true },
  match(matcher, ctx) {
    if (!matcher.startsWith('['))
      return

    const [match, rest] = getBracket(matcher, '[', ']') ?? []
    if (!(match && rest))
      return

    let newMatcher: string | undefined
    for (const separator of ctx.generator.config.separators) {
      if (rest.startsWith(separator)) {
        newMatcher = rest.slice(separator.length)
        break
      }
    }

    if (newMatcher == null)
      return

    const variant = h.bracket(match) ?? ''
    const useParent = variant.startsWith('@')
    if (!(useParent || variant.includes('&')))
      return

    return {
      matcher: newMatcher,
      handle(input, next) {
        const updates = useParent
          ? {
              parent: `${input.parent ? `${input.parent} $$ ` : ''}${variant}`,
            }
          : {
              // the selector may hold the `$$` scope placeholder, keep it out of the replacement patterns
              selector: variant.replace(/&/g, () => input.selector),
            }
        return next({
          ...input,
          ...updates,
        })
      },
    }
  },
  multiPass: true,
}

export const variantTheme: Variant = {
  name: 'theme-variables',
  [Symbol.for('unocss.variant.hint')]: { includes: 'theme(' },
  match(matcher, ctx) {
    if (!hasThemeFn(matcher))
      return

    return {
      matcher,
      // substitute `theme()` before the other body transforms (negative, `!important`)
      order: -2,
      handle(input, next) {
        return next({
          ...input,
          //  entries: [ [ '--css-spacing', '28px' ] ],
          entries: JSON.parse(transformThemeFn(JSON.stringify(input.entries), ctx.theme)),
        })
      },
    }
  },
}
