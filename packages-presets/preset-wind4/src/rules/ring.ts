import type { CSSValueInput, Rule, RuleContext } from '@unocss/core'
import type { Theme } from '../theme'
import { colorResolver, cssMathFnRE, h } from '../utils'
import { shadowProperties } from './shadow'

// leaves `ring-[calc(1px+2px)]` to the width rule
function ringColorResolver(property: string, varName: string) {
  const resolve = colorResolver(property, varName)
  return (match: string[], ctx: RuleContext<Theme>): (CSSValueInput | string)[] | undefined => {
    if (!cssMathFnRE.test(h.bracket(match[1]) ?? ''))
      return resolve(match, ctx)
  }
}

export const rings: Rule<Theme>[] = [
  // ring
  [
    /^ring(?:-(.+))?$/,
    ([, d], { theme }) => {
      const v = h.bracket.px(d || '1', theme)
      if (v != null) {
        return [
          {
            '--un-ring-shadow': `var(--un-ring-inset,) 0 0 0 calc(${v} + var(--un-ring-offset-width)) var(--un-ring-color, currentColor)`,
            'box-shadow': 'var(--un-inset-shadow), var(--un-inset-ring-shadow), var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow)',
          },
          ...Object.values(shadowProperties),
        ]
      }
    },
  ],
  [
    /^ring-(.+)$/,
    ringColorResolver(`--un-ring-color`, 'ring'),
    { autocomplete: 'ring-$colors' },
  ],
  [
    /^ring-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-ring-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'ring-(op|opacity)-<percent>' },
  ],

  // inset ring
  [
    /^inset-ring(?:-(.+))?$/,
    ([, d], { theme }) => {
      const v = h.bracket.px(d || '1', theme)
      if (v != null) {
        return [
          {
            '--un-inset-ring-shadow': `inset 0 0 0 ${v} var(--un-inset-ring-color, currentColor)`,
            'box-shadow': 'var(--un-inset-shadow), var(--un-inset-ring-shadow), var(--un-ring-offset-shadow), var(--un-ring-shadow), var(--un-shadow)',
          },
          ...Object.values(shadowProperties),
        ]
      }
    },
  ],
  [
    /^inset-ring-(.+)$/,
    ringColorResolver(`--un-inset-ring-color`, 'inset-ring'),
    { autocomplete: 'inset-ring-$colors' },
  ],
  [
    /^inset-ring-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-inset-ring-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'inset-ring-(op|opacity)-<percent>' },
  ],

  // offset
  [
    /^ring-offset(?:-(?:width-|size-)?(.+))?$/,
    ([, d], { theme }) => {
      const v = h.bracket.cssvar.px(d || '1', theme)
      if (v != null) {
        return {
          '--un-ring-offset-width': v,
          '--un-ring-offset-shadow': 'var(--un-ring-inset,) 0 0 0 var(--un-ring-offset-width) var(--un-ring-offset-color)',
        }
      }
    },
    { autocomplete: 'ring-offset-$colors' },
  ],
  [
    /^ring-offset-(.+)$/,
    ringColorResolver(`--un-ring-offset-color`, 'ring-offset'),
    { autocomplete: 'ring-offset-$colors' },
  ],
  [
    /^ring-offset-op(?:acity)?-?(.+)$/,
    ([, opacity], { theme }) => ({
      '--un-ring-offset-opacity': h.bracket.percent.cssvar(opacity, theme),
    }),
    { autocomplete: 'ring-offset-(op|opacity)-<percent>' },
  ],

  // style
  [
    'ring-inset',
    { '--un-ring-inset': 'inset' },
  ],
]
