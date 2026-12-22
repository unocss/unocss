import type { CSSObject, CSSValueInput, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { colorResolver, detectThemeValue, h, hasParseableColor, isSize } from '../utils'

export const svgUtilities: Rule<Theme>[] = [
  // fills
  [
    /^fill-(.+)$/,
    handleFill,
    { autocomplete: 'fill-$colors' },
  ],
  [
    /^fill-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-fill-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'fill-(op|opacity)-<percent>' },
  ],
  [
    'fill-none',
    { fill: 'none' },
  ],

  // stroke size
  [/^stroke-(?:width-|size-)?(.+)$/, handleWidth],

  // stroke dash
  [
    /^stroke-dash-(.+)$/,
    ([, s], { theme }) => ({
      'stroke-dasharray': h.bracket.cssvar.number(s, theme),
    }),
    { autocomplete: 'stroke-dash-<num>' },
  ],
  [
    /^stroke-offset-(.+)$/,
    ([, s], { theme }) => ({
      'stroke-dashoffset': h.bracket.cssvar.px.numberWithUnit(s, theme),
    }),
  ],

  // stroke colors
  [
    /^stroke-(.+)$/,
    handleColorOrWidth,
    { autocomplete: 'stroke-$colors' },
  ],
  [
    /^stroke-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-stroke-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'stroke-(op|opacity)-<percent>' },
  ],

  // line cap
  [
    'stroke-cap-square',
    { 'stroke-linecap': 'square' },
  ],
  [
    'stroke-cap-round',
    { 'stroke-linecap': 'round' },
  ],
  [
    'stroke-cap-auto',
    { 'stroke-linecap': 'butt' },
  ],

  // line join
  [
    'stroke-join-arcs',
    { 'stroke-linejoin': 'arcs' },
  ],
  [
    'stroke-join-bevel',
    { 'stroke-linejoin': 'bevel' },
  ],
  [
    'stroke-join-clip',
    { 'stroke-linejoin': 'miter-clip' },
  ],
  [
    'stroke-join-round',
    { 'stroke-linejoin': 'round' },
  ],
  [
    'stroke-join-auto',
    { 'stroke-linejoin': 'miter' },
  ],

  // none
  [
    'stroke-none',
    { stroke: 'none' },
  ],
]

function handleWidth([, b]: string[], { theme }: RuleContext<Theme>): CSSObject {
  return {
    'stroke-width': h.bracket.cssvar.fraction.px.number(b, theme),
  }
}

function handleFill(match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | (CSSValueInput | string)[] | undefined {
  // Tailwind v4 assigns arbitrary `fill-*` values as they are, so a bracket
  // value that is not a color (`fill-[4px]`, `fill-(length:--fs)`,
  // `fill-[url(#grad)]`, `fill-[none]`) bypasses the color resolver instead of
  // being dropped or wrapped in color-mix().
  const value = h.bracket.cssvar(match[1], ctx.theme)
  if (value != null && !hasParseableColor(value, ctx.theme)) {
    if (ctx.theme)
      detectThemeValue(value, ctx.theme)
    return { fill: value }
  }

  return colorResolver('fill', 'fill')(match, ctx)
}

function handleColorOrWidth(match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | (CSSValueInput | string)[] | undefined {
  if (isSize(match[1]))
    return handleWidth(match, ctx)

  // Mirror `handleFill`: a bracket value that is not a color is a plain
  // `stroke` value in Tailwind v4 (`stroke-[none]`, `stroke-[url(#g)]`,
  // `stroke-(--paint)`), so it must not be wrapped in color-mix() by the color
  // resolver.
  const value = h.bracket.cssvar(match[1], ctx.theme)
  if (value != null && !hasParseableColor(value, ctx.theme)) {
    if (ctx.theme)
      detectThemeValue(value, ctx.theme)
    return { stroke: value }
  }

  return colorResolver('stroke', 'stroke')(match, ctx)
}
