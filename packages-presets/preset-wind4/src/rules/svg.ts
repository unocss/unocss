import type { CSSObject, CSSValueInput, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { colorResolver, detectThemeValue, h, hasParseableColor, isSize, parseColor, parseCssColor } from '../utils'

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

// Tailwind v4 assigns arbitrary `fill-*`/`stroke-*` values as they are, so a
// bracket value that is not a color (`fill-[4px]`, `stroke-[none]`,
// `stroke-[url(#g)]`) bypasses the color resolver instead of being dropped or
// wrapped in color-mix(). Color functions and variable modifiers stay on the
// color resolver path so `fill-op-*`/`stroke-op-*` keep working.
const nonColorPaintRE = /^(?:none|url\(.*\)|context-(?:fill|stroke))$/i
const colorFunctionRE = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|device-cmyk)\(/i
const lengthHintRE = /^[[(]length:/i

function isColorValue(raw: string, value: string, theme: Theme) {
  if (nonColorPaintRE.test(value))
    return false
  if (colorFunctionRE.test(value) || /^#[\da-f]+$/i.test(value) || hasParseableColor(value, theme))
    return true

  const parsed = parseColor(raw, theme)
  if (!parsed)
    return false

  return !!parsed.keys?.length
    || (!!parsed.color && (parsed.color.startsWith('var(') || !!parseCssColor(parsed.color)))
}

function assignNonColorValue(prop: 'fill' | 'stroke', match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | undefined {
  const value = h.bracket.cssvar(match[1], ctx.theme)
  if (value != null && !isColorValue(match[1], value, ctx.theme)) {
    if (ctx.theme)
      detectThemeValue(value, ctx.theme)
    return { [prop]: value }
  }
}

function handleFill(match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | (CSSValueInput | string)[] | undefined {
  return assignNonColorValue('fill', match, ctx) ?? colorResolver('fill', 'fill')(match, ctx)
}

function handleColorOrWidth(match: RegExpMatchArray, ctx: RuleContext<Theme>): CSSObject | (CSSValueInput | string)[] | undefined {
  // Explicit `[length:...]`/`(length:...)` hints are widths too, even though
  // isSize() only inspects the unwrapped value.
  if (isSize(match[1]) || lengthHintRE.test(match[1]))
    return handleWidth(match, ctx)

  return assignNonColorValue('stroke', match, ctx) ?? colorResolver('stroke', 'stroke')(match, ctx)
}
