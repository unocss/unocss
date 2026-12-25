import type { CSSObject, CSSValueInput, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { colorResolver, detectThemeValue, globalKeywords, h, hasParseableColor, isSize } from '../utils'
import { sizeTypeHintRE } from '../utils/handlers/regex'

const decorationStyles = [
  'solid',
  'double',
  'dotted',
  'dashed',
  'wavy',
  ...globalKeywords,
]

export const textDecorations: Rule<Theme>[] = [
  [
    /^(?:decoration-)?(underline|overline|line-through)$/,
    ([, s]) => ({ 'text-decoration-line': s }),
    { autocomplete: 'decoration-(underline|overline|line-through)' },
  ],

  // size
  [
    /^(?:underline|decoration)-(?:size-)?(.+)$/,
    handleWidth,
    { autocomplete: '(underline|decoration)-<num>' },
  ],
  [
    /^(?:underline|decoration)-(auto|from-font)$/,
    ([, s]) => ({ 'text-decoration-thickness': s }),
    { autocomplete: '(underline|decoration)-(auto|from-font)' },
  ],

  // colors
  [
    /^(?:underline|decoration)-(.+)$/,
    handleColorOrWidth,
    { autocomplete: '(underline|decoration)-$colors' },
  ],
  [
    /^(?:underline|decoration)-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-line-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: '(underline|decoration)-(op|opacity)-<percent>' },
  ],

  // offset
  [
    /^(?:underline|decoration)-offset-(.+)$/,
    ([, s], { theme }) => ({
      'text-underline-offset': h.auto.bracket.cssvar.global.px(s, theme),
    }),
    { autocomplete: '(underline|decoration)-(offset)-<num>' },
  ],
  // style
  ...decorationStyles.map(v => [
    `underline-${v}`,
    { 'text-decoration-style': v },
  ] as Rule<Theme>),
  ...decorationStyles.map(v => [
    `decoration-${v}`,
    { 'text-decoration-style': v },
  ] as Rule<Theme>),
  [
    'no-underline',
    { 'text-decoration': 'none' },
  ],
  [
    'decoration-none',
    { 'text-decoration': 'none' },
  ],
]

function handleWidth([, b]: string[], { theme }: RuleContext<Theme>): CSSObject {
  return {
    'text-decoration-thickness': h.bracket.cssvar.global.px(b, theme),
  }
}

function handleColorOrWidth(match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | (CSSValueInput | string)[] | undefined {
  if (isSize(match[1]) || sizeTypeHintRE.test(match[1]))
    return handleWidth(match, ctx)

  // A bracket value that is not a color (`decoration-[none]`,
  // `decoration-[url(#g)]`) is assigned as is, like Tailwind v4, instead of
  // being wrapped in color-mix(). See the fill/stroke handling in svg.ts.
  const value = h.bracket.cssvar(match[1], ctx.theme)
  if (value != null && !hasParseableColor(value, ctx.theme)) {
    if (ctx.theme)
      detectThemeValue(value, ctx.theme)
    return {
      'text-decoration-color': value,
      '-webkit-text-decoration-color': value,
    }
  }

  const result = colorResolver('text-decoration-color', 'line')(match, ctx)
  if (result) {
    const css = result[0] as CSSObject
    css['-webkit-text-decoration-color'] = css['text-decoration-color']
    return result
  }
}
