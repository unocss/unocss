import type { CSSValueInput, CSSValues, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { getStringComponents } from '@unocss/rule-utils'
import { CONTROL_NO_NEGATIVE, defineProperty, generateThemeVariable, h, makeGlobalStaticRules, numberResolver, positionMap, trackTheme, xyzArray, xyzMap } from '../utils'

const angleUnitRE = /(?:deg|rad|grad|turn)$/i

const transformValues = [
  'translate',
  'rotate',
  'scale',
]

const transformCpu = [
  'var(--un-rotate-x)',
  'var(--un-rotate-y)',
  'var(--un-rotate-z)',
  'var(--un-skew-x)',
  'var(--un-skew-y)',
].join(' ')

const transform = transformCpu

const transformGpu = [
  'translateZ(0)',
  transformCpu,
].join(' ')

const translateProperties = ['x', 'y', 'z'].map(d => defineProperty(`--un-translate-${d}`, { initialValue: 0 }))
const scaleProperties = ['x', 'y', 'z'].map(d => defineProperty(`--un-scale-${d}`, { initialValue: 1 }))

export const transformBase = {
  // transform
  '--un-rotate-x': 'rotateX(0)',
  '--un-rotate-y': 'rotateY(0)',
  '--un-rotate-z': 'rotateZ(0)',
  '--un-skew-x': 'skewX(0)',
  '--un-skew-y': 'skewY(0)',
  '--un-translate-x': 0,
  '--un-translate-y': 0,
  '--un-translate-z': 0,
}

export const transforms: Rule<Theme>[] = [
  [
    /^transform-(.+)$/,
    ([, v], { theme }) => {
      const value = h.bracket.cssvar(v, theme)
      if (value != null)
        return { transform: value }
    },
  ],

  // origins
  [
    /^(?:transform-)?origin-(.+)$/,
    ([, s], { theme }) => ({ 'transform-origin': positionMap[s] ?? h.bracket.cssvar(s, theme) }),
    {
      autocomplete: [`transform-origin-(${Object.keys(positionMap).join('|')})`, `origin-(${Object.keys(positionMap).join('|')})`],
    },
  ],

  // perspectives
  [
    /^(transform-)?perspect(?:ive)?-(.+)$/,
    ([, t, s], { theme }) => {
      let v
      if (theme.perspective?.[s]) {
        trackTheme(theme, `perspective`, s)
        v = generateThemeVariable('perspective', s)
      }
      else if (s === 'none') {
        v = 'none'
      }
      else {
        v = h.bracket.cssvar.px.numberWithUnit(s, theme)
      }

      if (v != null) {
        if (t) {
          return {
            '--un-perspective': `perspective(${v})`,
            'transform': `var(--un-perspective) ${transform}`,
          }
        }

        return {
          perspective: v,
        }
      }
    },
    {
      autocomplete: [`perspective-<num>`, `perspective-$perspective`],
    },
  ],

  // skip 1 & 2 letters shortcut
  [
    /^(?:transform-)?perspect(?:ive)?-origin-(.+)$/,
    ([, s], { theme }) => {
      const v = h.bracket.cssvar(s, theme) ?? (s.length >= 3
        ? positionMap[s]
        : undefined)
      if (v != null) {
        return {
          'perspective-origin': v,
        }
      }
    },
  ],

  // modifiers
  [/^(?:transform-)?translate-()(.+)$/, handleTranslate],
  [/^(?:transform-)?translate-([xyz])-(.+)$/, handleTranslate],
  [
    'translate-3d',
    [
      [
        ['translate', 'var(--un-translate-x) var(--un-translate-y) var(--un-translate-z)', CONTROL_NO_NEGATIVE],
      ],
      ...translateProperties,
    ],
  ],
  [/^(?:transform-)?rotate-()(.+)$/, handleRotate],
  [/^(?:transform-)?rotate-([xyz])-(.+)$/, handleRotate],
  [/^(?:transform-)?skew-()(.+)$/, handleSkew],
  [
    /^(?:transform-)?skew-([xy])-(.+)$/,
    handleSkew,
    {
      autocomplete: ['transform-skew-(x|y)-<percent>', 'skew-(x|y)-<percent>'],
    },
  ],
  [/^(?:transform-)?scale-()(.+)$/, handleScale],
  [
    /^(?:transform-)?scale-([xyz])-(.+)$/,
    handleScale,
    {
      autocomplete: [
        `transform-(${transformValues.join('|')})-<percent>`,
        `transform-(${transformValues.join('|')})-(x|y|z)-<percent>`,
        `(${transformValues.join('|')})-<percent>`,
        `(${transformValues.join('|')})-(x|y|z)-<percent>`,
      ],
    },
  ],
  [
    'scale-3d',
    [
      { scale: 'var(--un-scale-x) var(--un-scale-y) var(--un-scale-z)' },
      ...scaleProperties,
    ],
  ],

  // style
  [
    'transform-3d',
    { 'transform-style': 'preserve-3d' },
  ],
  [
    'transform-flat',
    { 'transform-style': 'flat' },
  ],

  // transform-box
  [
    /^transform-(border|content|fill|stroke|view)$/,
    ([,d]) => ({ 'transform-box': `${d}-box` }),
  ],

  // base
  [
    'transform',
    { transform },
  ],
  [
    'transform-cpu',
    { transform: transformCpu },
  ],
  [
    'transform-gpu',
    { transform: transformGpu },
  ],
  [
    'transform-none',
    { transform: 'none' },
  ],
  ...makeGlobalStaticRules('transform'),

  // zoom
  [
    /^zoom-(.+)$/,
    ([, v], { theme }) => ({
      zoom: h.bracket.percent.cssvar(v, theme),
    }),
    { autocomplete: 'zoom-<percent>' },
  ],
]

function handleTranslate([, d, b]: string[], { theme }: RuleContext<Theme>): CSSValues | (CSSValueInput | string)[] | undefined {
  const v = numberResolver(b) ?? h.bracket.cssvar.none.fraction.rem(b, theme)

  if (v != null) {
    if (v === 'none') {
      return {
        translate: 'none',
      }
    }

    trackTheme(theme, `spacing`)
    return [
      [
        ...transformXYZ(d, typeof v === 'number'
          ? `calc(var(--spacing) * ${v})`
          : v, 'translate'),
        ['translate', `var(--un-translate-x) var(--un-translate-y)${d === 'z'
          ? ' var(--un-translate-z)'
          : ''}`, CONTROL_NO_NEGATIVE],
      ],
      ...translateProperties,
    ]
  }
}

function handleScale([, d, b]: string[], { theme }: RuleContext<Theme>): CSSValues | (CSSValueInput | string)[] | undefined {
  const v = h.bracket.cssvar.none.fraction.percent(b, theme)

  if (v != null) {
    if (v === 'none') {
      return {
        scale: 'none',
      }
    }

    return [
      [
        ...transformXYZ(d, v, 'scale'),
        ['scale', `var(--un-scale-x) var(--un-scale-y)${d === 'z'
          ? ' var(--un-scale-z)'
          : ''}`],
      ],
      ...scaleProperties,
    ]
  }
}

function handleRotate([, d = '', b]: string[], { theme }: RuleContext<Theme>): CSSValues | (CSSValueInput | string)[] | undefined {
  const v = h.bracket.cssvar.none.degree(b, theme)
  if (v != null) {
    if (v === 'none') {
      return {
        rotate: 'none',
      }
    }

    if (d) {
      return [
        [
          ...transformXYZ(d, angleUnitRE.test(v)
            ? `rotate${d.toUpperCase()}(${v})`
            : v, 'rotate'),
          ['transform', transform],
        ],
        ...['x', 'y', 'z'].map(d => defineProperty(`--un-rotate-${d}`, { initialValue: `rotate${d.toUpperCase()}(0)` })),
        ...['x', 'y'].map(d => defineProperty(`--un-skew-${d}`, { initialValue: `skew${d.toUpperCase()}(0)` })),
      ]
    }
    else {
      return {
        rotate: h.bracket.cssvar.degree(b, theme),
      }
    }
  }
}

function handleSkew([, d, b]: string[], { theme }: RuleContext<Theme>): CSSValues | (CSSValueInput | string)[] | undefined {
  const v = h.bracket.cssvar.degree(b, theme)
  const ds = xyzMap[d]
  if (v != null && ds) {
    return [
      [
        ...ds.map(_d => [
          `--un-skew${_d}`,
          angleUnitRE.test(v)
            ? `skew${_d.slice(1).toUpperCase()}(${v})`
            : v,
        ]) as any,
        ['transform', transform],
      ],
      ...['x', 'y', 'z'].map(d => defineProperty(`--un-rotate-${d}`, { initialValue: `rotate${d.toUpperCase()}(0)` })),
      ...['x', 'y'].map(d => defineProperty(`--un-skew-${d}`, { initialValue: `skew${d.toUpperCase()}(0)` })),
    ]
  }
}

function transformXYZ(d: string, v: string, name: string): [string, string][] {
  const values = getStringComponents(v, ',', Infinity) ?? [v]
  if (d || values.length === 1)
    return xyzMap[d].map((i): [string, string] => [`--un-${name}${i}`, v])

  return values.slice(0, xyzArray.length).map((v, i) => [`--un-${name}-${xyzArray[i]}`, v])
}
