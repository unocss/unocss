import type { Rule } from '@unocss/core'
import type { Theme } from '../theme'
import { defineProperty, generateThemeVariable, globalKeywords, h, makeGlobalStaticRules, trackTheme } from '../utils'

function resolveTransitionProperty(prop: string, theme: Theme): string | undefined {
  let p: string | undefined

  const bracket = h.bracket(prop, theme)
  if (bracket?.startsWith('var(')) {
    p = bracket
  }
  else if (h.cssvar(prop) != null) {
    p = h.cssvar(prop)
  }
  else {
    if ((prop.startsWith('[') && prop.endsWith(']'))) {
      prop = prop.slice(1, -1)
    }
    const props = prop.split(',').map(p => theme.property?.[p] ?? h.properties(p))
    if (props.every(Boolean)) {
      p = props.join(',')
    }
  }

  return p
}

export const transitions: Rule<Theme>[] = [
  // transition
  [
    /^transition(?:-(\D+?))?(?:-(\d+))?$/,
    ([, prop, d], { theme }) => {
      trackTheme(theme, 'default', ['transition', 'timingFunction'])
      trackTheme(theme, 'default', ['transition', 'duration'])

      const property = prop
        ? resolveTransitionProperty(prop, theme)
        : theme.property?.DEFAULT
      if (prop && !property)
        return

      return [
        {
          '--un-duration': d && h.time(d),
          'transition-property': property,
          'transition-timing-function': `var(--un-ease, ${generateThemeVariable('default', ['transition', 'timingFunction'])})`,
          'transition-duration': `var(--un-duration, ${generateThemeVariable('default', ['transition', 'duration'])})`,
        },
        defineProperty('--un-duration'),
      ]
    },
  ],

  // timings
  [
    /^(?:transition-)?duration-(.+)$/,
    ([, d], { theme }) => ({
      '--un-duration': h.bracket.cssvar.time.global(d, theme),
      'transition-duration': h.bracket.cssvar.time.global(d, theme),
    }),
  ],

  [
    /^(?:transition-)?delay-(.+)$/,
    ([, d], { theme }) => ({
      'transition-delay': h.bracket.cssvar.time(d, theme),
    }),
  ],

  [
    /^(?:transition-)?ease(?:-(.+))?$/,
    ([, d = 'DEFAULT'], { theme }) => {
      let v
      if (theme.ease?.[d]) {
        trackTheme(theme, 'ease', d)
        v = generateThemeVariable('ease', d)
      }
      else {
        v = h.bracket.cssvar.global(d, theme)
      }

      return [
        {
          '--un-ease': v,
          'transition-timing-function': v,
        },
        defineProperty('--un-ease'),
      ]
    },
    {
      autocomplete: ['transition-ease-(linear|in|out|in-out)', 'ease-(linear|in|out|in-out)'],
    },
  ],

  // props
  [
    /^(?:transition-)?property-(.+)$/,
    ([, v], { theme }) => {
      const p = h.global(v) || resolveTransitionProperty(v, theme)
      if (p)
        return { 'transition-property': p }
    },
    {
      autocomplete: [
        `transition-property-(${[...globalKeywords].join('|')})`,
      ],
    },
  ],

  // none
  [
    'transition-none',
    { transition: 'none' },
  ],
  ...makeGlobalStaticRules('transition'),

  // behavior
  [
    'transition-discrete',
    { 'transition-behavior': 'allow-discrete' },
  ],
  [
    'transition-normal',
    { 'transition-behavior': 'normal' },
  ],
]
