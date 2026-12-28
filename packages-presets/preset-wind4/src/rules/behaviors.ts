import type { CSSValueInput, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { symbols } from '@unocss/core'
import { colorResolver, defineProperty, detectThemeValue, globalKeywords, h, hasParseableColor, isSize, makeGlobalStaticRules } from '../utils'

const NON_COLOR_HINT_RE = /^\[(?:color|length|percentage|number|url|image|position|family-name):/i

/**
 * Tailwind v4 assigns a bracketed color utility to the underlying color
 * property as-is when the value is not a color (`caret-[url(#g)]`,
 * `accent-[none]`), instead of wrapping it in `color-mix()`. Returns the plain
 * value for such cases, otherwise `undefined` so the caller falls back to the
 * color resolver. A type hint (`[length:...]`, `[color:...]`) is left to the
 * resolver, whose `parseColor` understands it.
 */
function nonColorValue(match: RegExpMatchArray, theme: Theme): string | undefined {
  if (NON_COLOR_HINT_RE.test(match[1]))
    return
  const value = h.bracket.cssvar(match[1], theme)
  if (value != null && !hasParseableColor(value, theme)) {
    detectThemeValue(value, theme)
    return value
  }
}

export const outline: Rule<Theme>[] = [
  // size
  [
    /^outline-(?:width-|size-)?(.+)$/,
    handleWidth,
    { autocomplete: 'outline-(width|size)-<num>' },
  ],

  // color
  [
    /^outline-(?:color-)?(.+)$/,
    handleColorOrWidth,
    { autocomplete: 'outline-$colors' },
  ],
  [
    /^outline-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-outline-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'outline-(op|opacity)-<percent>' },
  ],

  // offset
  [
    /^outline-offset-(.+)$/,
    ([, d], { theme }) => ({
      'outline-offset': h.bracket.cssvar.global.px(d, theme),
    }),
    { autocomplete: 'outline-(offset)-<num>' },
  ],
  [
    'outline-offset-none',
    { 'outline-offset': '0' },
  ],

  // style
  [
    'outline',
    [
      {
        'outline-style': 'var(--un-outline-style)',
        'outline-width': '1px',
      },
      defineProperty('--un-outline-style', { initialValue: 'solid' }),
    ],
  ],
  [
    'outline-hidden',
    [
      { 'outline-style': 'none' },
      {
        [symbols.parent]: `@media (forced-colors: active)`,
        'outline': `2px solid transparent`,
        'outline-offset': `2px`,
      },
    ],
  ],
  [
    'outline-none',
    { '--un-outline-style': 'none', 'outline-style': 'none' },
  ],
  ...[
    'auto',
    'dashed',
    'dotted',
    'double',
    'solid',
    'groove',
    'ridge',
    'inset',
    'outset',
    ...globalKeywords,
  ].map(v => [
    `outline-${v}`,
    { '--un-outline-style': v, 'outline-style': v },
  ] as Rule<Theme>),
]

function* handleWidth([, b]: string[], { theme }: RuleContext<Theme>): Generator<CSSValueInput | undefined> {
  const v = h.bracket.cssvar.global.px(b, theme)
  if (v != null) {
    yield {
      'outline-style': 'var(--un-outline-style)',
      'outline-width': v,
    }
    yield defineProperty('--un-outline-style', { initialValue: 'solid' })
  }
}

function* handleColorOrWidth(match: RegExpMatchArray, ctx: RuleContext<Theme>): Generator<CSSValueInput | string | undefined> {
  if (isSize(match[1])) {
    yield* handleWidth(match, ctx)
    return
  }

  // A bracket value that is not a color (`outline-[none]`, `outline-[url(#g)]`,
  // `outline-[dashed]`) is assigned to `outline-color` as is, like Tailwind v4,
  // instead of being wrapped in color-mix(). Sizes are handled above. See the
  // fill/stroke handling in svg.ts and the decoration handling in decoration.ts.
  const value = h.bracket.cssvar(match[1], ctx.theme)
  if (value != null && !hasParseableColor(value, ctx.theme)) {
    if (ctx.theme)
      detectThemeValue(value, ctx.theme)
    yield { 'outline-color': value }
    return
  }

  const result = colorResolver('outline-color', 'outline')(match, ctx)
  if (result) {
    for (const i of result) {
      yield i
    }
  }
}

export const appearance: Rule<Theme>[] = [
  [
    'appearance-auto',
    { '-webkit-appearance': 'auto', 'appearance': 'auto' },
  ],
  [
    'appearance-none',
    { '-webkit-appearance': 'none', 'appearance': 'none' },
  ],
]

function willChangeProperty(prop: string, theme?: Theme): string | undefined {
  const v = h.bracket(prop, theme)

  if (v && (h.properties(v) || v.startsWith('var('))) {
    return v
  }

  return h.properties.auto.cssvar.global(prop) ?? {
    contents: 'contents',
    scroll: 'scroll-position',
  }[prop]
}

export const willChange: Rule<Theme>[] = [
  [
    /^will-change-(.+)/,
    ([, p], { theme }) => ({
      'will-change': willChangeProperty(p, theme),
    }),
  ],
]

const listStyles: Record<string, string> = {
  'disc': 'disc',
  'circle': 'circle',
  'square': 'square',
  'decimal': 'decimal',
  'zero-decimal': 'decimal-leading-zero',
  'greek': 'lower-greek',
  'roman': 'lower-roman',
  'upper-roman': 'upper-roman',
  'alpha': 'lower-alpha',
  'upper-alpha': 'upper-alpha',
  'latin': 'lower-latin',
  'upper-latin': 'upper-latin',
}

export const listStyle: Rule<Theme>[] = [
  // base
  [
    /^list-(.+?)(?:-(outside|inside))?$/,
    ([, alias, position], { theme }) => {
      const style = listStyles[alias] ?? h.bracket.cssvar(alias, theme)
      if (style) {
        if (position) {
          return {
            'list-style-position': position,
            'list-style-type': style,
          }
        }
        return { 'list-style-type': style }
      }
    },
    {
      autocomplete: [`list-(${Object.keys(listStyles).join('|')})`, `list-(${Object.keys(listStyles).join('|')})-(outside|inside)`],
    },
  ],
  // styles
  [
    'list-outside',
    { 'list-style-position': 'outside' },
  ],
  [
    'list-inside',
    { 'list-style-position': 'inside' },
  ],
  [
    'list-none',
    { 'list-style-type': 'none' },
  ],
  // image
  [
    /^list-image-(.+)$/,
    ([, d], { theme }) => {
      if (/^\[url\(.+\)\]$/.test(d)) {
        return {
          'list-style-image': h.bracket(d, theme),
        }
      }
    },
  ],
  [
    'list-image-none',
    { 'list-style-image': 'none' },
  ],
  ...makeGlobalStaticRules('list', 'list-style-type'),
]

export const accents: Rule<Theme>[] = [
  [
    'accent-auto',
    { 'accent-color': 'auto' },
  ],
  [
    /^accent-(.+)$/,
    (match, ctx) => {
      const value = nonColorValue(match, ctx.theme)
      if (value != null)
        return { 'accent-color': value }
      return colorResolver('accent-color', 'accent')(match, ctx)
    },
    { autocomplete: 'accent-$colors' },
  ],
  [
    /^accent-op(?:acity)?-?(.+)$/,
    ([, d], { theme }) => ({
      '--un-accent-opacity': h.bracket.percent(d, theme),
    }),
    {
      autocomplete: ['accent-(op|opacity)', 'accent-(op|opacity)-<percent>'],
    },
  ],
]

export const carets: Rule<Theme>[] = [
  [
    /^caret-(.+)$/,
    (match, ctx) => {
      const value = nonColorValue(match, ctx.theme)
      if (value != null)
        return { 'caret-color': value }
      return colorResolver('caret-color', 'caret')(match, ctx)
    },
    { autocomplete: 'caret-$colors' },
  ],
  [
    /^caret-op(?:acity)?-?(.+)$/,
    ([, d], { theme }) => ({
      '--un-caret-opacity': h.bracket.percent(d, theme),
    }),
    {
      autocomplete: ['caret-(op|opacity)', 'caret-(op|opacity)-<percent>'],
    },
  ],
]

export const imageRenderings: Rule<Theme>[] = [
  [
    'image-render-auto',
    { 'image-rendering': 'auto' },
  ],
  [
    'image-render-edge',
    { 'image-rendering': 'crisp-edges' },
  ],
  [
    'image-render-pixel',
    [
      ['-ms-interpolation-mode', 'nearest-neighbor'],
      ['image-rendering', '-webkit-optimize-contrast'],
      ['image-rendering', '-moz-crisp-edges'],
      ['image-rendering', '-o-pixelated'],
      ['image-rendering', 'pixelated'],
    ],
  ],
]

export const overscrolls: Rule<Theme>[] = [
  [
    'overscroll-auto',
    { 'overscroll-behavior': 'auto' },
  ],
  [
    'overscroll-contain',
    { 'overscroll-behavior': 'contain' },
  ],
  [
    'overscroll-none',
    { 'overscroll-behavior': 'none' },
  ],
  ...makeGlobalStaticRules('overscroll', 'overscroll-behavior'),
  [
    'overscroll-x-auto',
    { 'overscroll-behavior-x': 'auto' },
  ],
  [
    'overscroll-x-contain',
    { 'overscroll-behavior-x': 'contain' },
  ],
  [
    'overscroll-x-none',
    { 'overscroll-behavior-x': 'none' },
  ],
  ...makeGlobalStaticRules('overscroll-x', 'overscroll-behavior-x'),
  [
    'overscroll-y-auto',
    { 'overscroll-behavior-y': 'auto' },
  ],
  [
    'overscroll-y-contain',
    { 'overscroll-behavior-y': 'contain' },
  ],
  [
    'overscroll-y-none',
    { 'overscroll-behavior-y': 'none' },
  ],
  ...makeGlobalStaticRules('overscroll-y', 'overscroll-behavior-y'),
]

export const scrollBehaviors: Rule<Theme>[] = [
  [
    'scroll-auto',
    { 'scroll-behavior': 'auto' },
  ],
  [
    'scroll-smooth',
    { 'scroll-behavior': 'smooth' },
  ],
  ...makeGlobalStaticRules('scroll', 'scroll-behavior'),
]
