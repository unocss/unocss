import type { Variant } from '@unocss/core'
import type { Theme } from '../theme'
import { getBracket, hasThemeFn, PseudoClasses, PseudoClassesKeys, transformThemeFn, variantGetBracket, variantGetParameter, variantMatcher } from '@unocss/rule-utils'
import { h } from '../utils'

export const variantSelector: Variant<Theme> = {
  name: 'selector',
  matchHint: { prefix: 'selector-[' },
  match(matcher, ctx) {
    const variant = variantGetBracket('selector-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const selector = h.bracket(match, ctx.theme)
      if (selector) {
        return {
          matcher: rest,
          selector: () => selector,
        }
      }
    }
  },
}

export const variantCssLayer: Variant<Theme> = {
  name: 'layer',
  matchHint: { prefix: 'layer-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('layer-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const layer = h.bracket(match, ctx.theme) ?? match
      if (layer) {
        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}@layer ${layer}`,
          }),
        }
      }
    }
  },
}

export const variantInternalLayer: Variant<Theme> = {
  name: 'uno-layer',
  matchHint: { prefix: 'uno-layer-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('uno-layer-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const layer = h.bracket(match, ctx.theme) ?? match
      if (layer) {
        return {
          matcher: rest,
          layer,
        }
      }
    }
  },
}

export const variantScope: Variant<Theme> = {
  name: 'scope',
  matchHint: { prefix: 'scope-[' },
  match(matcher, ctx) {
    const variant = variantGetBracket('scope-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      const scope = h.bracket(match, ctx.theme)
      if (scope) {
        return {
          matcher: rest,
          selector: s => `${scope} $$ ${s}`,
        }
      }
    }
  },
}

export const variantVariables: Variant<Theme> = {
  name: 'variables',
  matchHint: { startChars: '[', requiresSeparator: true },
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

    const variant = h.bracket(match, ctx.theme) ?? ''
    const useParent = variant.startsWith('@')
    if (!(useParent || variant.includes('&')))
      return

    return {
      matcher: newMatcher,
      variantValue: { kind: 'arbitrary', value: variant },
      handle(input, next) {
        const updates = useParent
          ? {
              parent: `${input.parent
                ? `${input.parent} $$ `
                : ''}${variant}`,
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

export const variantTheme: Variant<Theme> = {
  name: 'theme-variables',
  matchHint: { includes: 'theme(' },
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

export const variantStickyHover: Variant<Theme>[] = [
  variantMatcher('@hover', input => ({
    parent: `${input.parent
      ? `${input.parent} $$ `
      : ''}@media (hover: hover) and (pointer: fine)`,
    selector: `${input.selector || ''}:hover`,
  })),
]

export const variantImplicitGroup: Variant<Theme> = {
  name: 'implicit-group',
  matchHint: { prefix: 'in-' },
  match(matcher, ctx) {
    const variant = variantGetParameter('in-', matcher, ctx.generator.config.separators)
    if (variant) {
      const [match, rest] = variant
      // `in-focus` means a focused ancestor, not a `<focus>` element; a bare `nth-*` has no index to fill in
      const pseudo = PseudoClassesKeys.includes(match) && !match.startsWith('nth')
        ? PseudoClasses[match]
        : undefined
      const group = h.bracket(match, ctx.theme) ?? (pseudo && !pseudo.startsWith('::')
        ? pseudo
        : match)
      if (group) {
        return {
          matcher: rest,
          handle: (input, next) => next({
            ...input,
            parent: `${input.parent
              ? `${input.parent} $$ `
              : ''}${input.selector}`,
            selector: `:where(*:is(${group})) &`,
          }),
        }
      }
    }
  },
}
