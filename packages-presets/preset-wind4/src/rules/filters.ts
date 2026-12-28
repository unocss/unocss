import type { CSSValueInput, CSSValues, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { getStringComponents } from '@unocss/rule-utils'
import {
  colorableShadows,
  colorResolver,
  defineProperty,
  globalKeywords,
  h,
  hasParseableColor,
} from '../utils'

const filterBaseKeys = [
  'blur',
  'brightness',
  'contrast',
  'grayscale',
  'hue-rotate',
  'invert',
  'saturate',
  'sepia',
  'drop-shadow',
]
const filterProperties = filterBaseKeys.map(i => defineProperty(`--un-${i}`))
const filterCSS = filterBaseKeys.map(i => `var(--un-${i},)`).join(' ')

const backdropBaseKeys = [
  'backdrop-blur',
  'backdrop-brightness',
  'backdrop-contrast',
  'backdrop-grayscale',
  'backdrop-hue-rotate',
  'backdrop-invert',
  'backdrop-opacity',
  'backdrop-saturate',
  'backdrop-sepia',
]
const backdropProperties = backdropBaseKeys.map(i => defineProperty(`--un-${i}`))
const backdropCSS = backdropBaseKeys.map(i => `var(--un-${i},)`).join(' ')

function percentWithDefault(str?: string, theme?: Theme) {
  const v = h.bracket.cssvar(str || '', theme)
  if (v != null)
    return v

  return str
    ? h.percent(str)
    : '100%'
}

function toFilter(varName: string, resolver: (str: string, theme: Theme) => string | undefined) {
  return ([, b, s]: string[], { theme }: RuleContext<Theme>): CSSValues | (CSSValueInput | string)[] | undefined => {
    const value = resolver(s, theme) ?? (s === 'none'
      ? '0'
      : '')
    if (value !== '') {
      if (b) {
        return [
          {
            [`--un-${b}${varName}`]: `${varName}(${value})`,
            '-webkit-backdrop-filter': backdropCSS,
            'backdrop-filter': backdropCSS,
          },
          ...backdropProperties,
        ]
      }
      else {
        return [
          {
            [`--un-${varName}`]: `${varName}(${value})`,
            filter: filterCSS,
          },
          ...filterProperties,
        ]
      }
    }
  }
}

function dropShadowResolver(match: string[], ctx: RuleContext<Theme>) {
  const [, s] = match
  const { theme } = ctx
  let res: string[] = []
  if (s) {
    res = getStringComponents(s, '/', 2) ?? []
    if (s.startsWith('/')) {
      res = [
        '',
        s.slice(1),
      ]
    }
  }
  let v = theme.dropShadow?.[res[0] || 'DEFAULT']
  const c = s
    ? h.bracket.cssvar(s, theme)
    : undefined

  if ((v != null || c != null) && !hasParseableColor(c, theme)) {
    const alpha = res[1]
      ? h.bracket.percent.cssvar(res[1], theme)
      : undefined
    return [
      {
        '--un-drop-shadow-opacity': alpha,
        '--un-drop-shadow': `drop-shadow(${colorableShadows((v || c)!, '--un-drop-shadow-color', alpha).join(') drop-shadow(')})`,
        'filter': filterCSS,
      },
      ...filterProperties,
    ]
  }

  if (hasParseableColor(s, theme)) {
    return colorResolver('--un-drop-shadow-color', 'drop-shadow')(match, ctx)
  }

  v = h.bracket.cssvar(s, theme) ?? (s === 'none'
    ? ''
    : undefined)
  if (v != null) {
    return [
      {
        '--un-drop-shadow': v
          ? `drop-shadow(${v})`
          : v,
        'filter': filterCSS,
      },
      ...filterProperties,
    ]
  }
}

export const filters: Rule<Theme>[] = [
  // filters
  [
    /^(?:(backdrop-)|filter-)?blur(?:-(.+))?$/,
    toFilter('blur', (s, theme) => theme.blur?.[s || 'DEFAULT'] || h.bracket.cssvar.px(s, theme)),
    {
      autocomplete: ['(backdrop|filter)-blur-$blur', 'blur-$blur', 'filter-blur'],
    },
  ],
  [
    /^(?:(backdrop-)|filter-)?brightness-(.+)$/,
    toFilter('brightness', (s, theme) => h.bracket.cssvar.percent(s, theme)),
    {
      autocomplete: ['(backdrop|filter)-brightness-<percent>', 'brightness-<percent>'],
    },
  ],
  [
    /^(?:(backdrop-)|filter-)?contrast-(.+)$/,
    toFilter('contrast', (s, theme) => h.bracket.cssvar.percent(s, theme)),
    {
      autocomplete: ['(backdrop|filter)-contrast-<percent>', 'contrast-<percent>'],
    },
  ],
  // drop-shadow only on filter
  [
    /^(?:filter-)?drop-shadow(?:-?(.+))?$/,
    dropShadowResolver,
    {
      autocomplete: [
        'filter-drop',
        'filter-drop-shadow',
        'filter-drop-shadow-color',
        'drop-shadow',
        'drop-shadow-color',
        'filter-drop-shadow-$dropShadow',
        'drop-shadow-$dropShadow',
        'filter-drop-shadow-$colors',
        'drop-shadow-$colors',
        'filter-drop-shadow-color-$colors',
        'drop-shadow-color-$colors',
        'filter-drop-shadow-color-(op|opacity)',
        'drop-shadow-color-(op|opacity)',
        'filter-drop-shadow-color-(op|opacity)-<percent>',
        'drop-shadow(-color)?-(op|opacity)-<percent>',
      ],
    },
  ],
  [
    /^(?:filter-)?drop-shadow-color-(.+)$/,
    colorResolver('--un-drop-shadow-color', 'drop-shadow'),
  ],
  [
    /^(?:filter-)?drop-shadow(?:-color)?-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-drop-shadow-opacity': h.bracket.percent(opacity, theme),
    }),
  ],
  [
    /^(?:(backdrop-)|filter-)?grayscale(?:-(.+))?$/,
    toFilter('grayscale', percentWithDefault),
    {
      autocomplete: ['(backdrop|filter)-grayscale', '(backdrop|filter)-grayscale-<percent>', 'grayscale-<percent>'],
    },
  ],
  [
    /^(?:(backdrop-)|filter-)?hue-rotate-(.+)$/,
    toFilter('hue-rotate', (s, theme) => h.bracket.cssvar.degree(s, theme)),
  ],
  [
    /^(?:(backdrop-)|filter-)?invert(?:-(.+))?$/,
    toFilter('invert', percentWithDefault),
    {
      autocomplete: ['(backdrop|filter)-invert', '(backdrop|filter)-invert-<percent>', 'invert-<percent>'],
    },
  ],
  // opacity only on backdrop-filter
  [
    /^(backdrop-)op(?:acity)?-(.+)$/,
    toFilter('opacity', (s, theme) => h.bracket.cssvar.percent(s, theme)),
    {
      autocomplete: ['backdrop-(op|opacity)', 'backdrop-(op|opacity)-<percent>'],
    },
  ],
  [
    /^(?:(backdrop-)|filter-)?saturate-(.+)$/,
    toFilter('saturate', (s, theme) => h.bracket.cssvar.percent(s, theme)),
    {
      autocomplete: ['(backdrop|filter)-saturate', '(backdrop|filter)-saturate-<percent>', 'saturate-<percent>'],
    },
  ],
  [
    /^(?:(backdrop-)|filter-)?sepia(?:-(.+))?$/,
    toFilter('sepia', percentWithDefault),
    {
      autocomplete: ['(backdrop|filter)-sepia', '(backdrop|filter)-sepia-<percent>', 'sepia-<percent>'],
    },
  ],

  // base
  [
    'filter',
    { filter: filterCSS },
  ],
  [
    'backdrop-filter',
    {
      '-webkit-backdrop-filter': backdropCSS,
      'backdrop-filter': backdropCSS,
    },
  ],

  // arbitrary values
  [
    /^filter-(.+)$/,
    ([, s], { theme }) => {
      const value = h.bracket.cssvar(s, theme)
      if (value != null)
        return { filter: value }
    },
  ],
  [
    /^backdrop-filter-(.+)$/,
    ([, s], { theme }) => {
      const value = h.bracket.cssvar(s, theme)
      if (value != null) {
        return {
          '-webkit-backdrop-filter': value,
          'backdrop-filter': value,
        }
      }
    },
  ],

  // nones
  [
    'filter-none',
    { filter: 'none' },
  ],
  [
    'backdrop-filter-none',
    {
      '-webkit-backdrop-filter': 'none',
      'backdrop-filter': 'none',
    },
  ],

  ...globalKeywords.map(keyword => [
    `filter-${keyword}`,
    { filter: keyword },
  ] as Rule<Theme>),
  ...globalKeywords.map(keyword => [
    `backdrop-filter-${keyword}`,
    {
      '-webkit-backdrop-filter': keyword,
      'backdrop-filter': keyword,
    },
  ] as Rule<Theme>),
]
