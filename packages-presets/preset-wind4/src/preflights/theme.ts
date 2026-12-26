import type { CSSEntry, Preflight } from '@unocss/core'
import type { PreflightsTheme, PresetWind4Options } from '..'
import type { Theme } from '../theme/types'
import { escapeSelector, toArray, uniq } from '@unocss/core'
import { alphaPlaceholdersRE } from '@unocss/rule-utils'
import { compressCSS, detectThemeValue, getThemeByKey, getTrackedTheme, trackTheme } from '../utils'

/** Exclude output for CSS Variables */
const ExcludeCssVarKeys = [
  'spacing',
  'breakpoint',
  'verticalBreakpoint',
  'shadow',
  'insetShadow',
  'dropShadow',
  'textShadow',
  'animation',
  'property',
  'aria',
  'media',
  'supports',
  'containers',
]

function getThemeVarsMap(theme: Theme, keys: string[]): Map<string, string> {
  const { DEFAULT, ...spacing } = theme.spacing!
  const themeMap = new Map<string, string>([
    ['--spacing', DEFAULT],
  ])

  const normalizeValue = (value: string) => value.replace(alphaPlaceholdersRE, '1')

  function process(obj: any, prefix: string) {
    for (const key in obj) {
      if (Array.isArray(obj[key])) {
        themeMap.set(`--${prefix}-${key}`, normalizeValue(obj[key].join(',')))
      }
      else if (typeof obj[key] === 'object') {
        process(obj[key], `${prefix}-${key}`)
      }
      else {
        themeMap.set(`--${prefix}-${key}`, normalizeValue(obj[key]))
      }
    }
  }

  process(spacing, 'spacing')
  for (const key in theme) {
    if (!keys.includes(key))
      continue
    process((theme as any)[key], key)
  }

  return themeMap
}

export function theme(options: PresetWind4Options): Preflight<Theme> {
  const preflightsTheme: PreflightsTheme = (typeof options.preflights?.theme === 'boolean' || typeof options.preflights?.theme === 'string')
    ? { mode: options.preflights.theme ?? 'on-demand' }
    : { mode: options.preflights?.theme?.mode ?? 'on-demand', ...options.preflights?.theme }

  return {
    layer: 'theme',
    getCSS(ctx) {
      const { theme, generator } = ctx
      const safelist = uniq(generator.config.safelist.flatMap(s => typeof s === 'function'
        ? s(ctx)
        : s))
      const { mode, process } = preflightsTheme
      if (mode === false) {
        return undefined
      }

      if (safelist.length > 0) {
        for (const s of safelist) {
          const [key, ...prop] = s.trim().split(':')
          if (key in theme && prop.length <= 1) {
            const props = prop.length === 0
              ? ['DEFAULT']
              : prop[0].split('-')
            const v = getThemeByKey(theme, key as keyof Theme, props)

            if (typeof v === 'string') {
              trackTheme(theme, key, props)
              detectThemeValue(v, theme)
            }
          }
        }
      }

      let deps: CSSEntry[]
      const generateCSS = (deps: CSSEntry[]) => {
        if (process) {
          for (const utility of deps) {
            for (const p of toArray(process)) {
              p(utility, ctx)
            }
          }
        }

        const resolvedDeps = deps.map(([key, value]) => (key && value)
          ? `${escapeSelector(key)}: ${value};`
          : undefined).filter(Boolean)
        if (resolvedDeps.length === 0) {
          return undefined
        }
        const depCSS = resolvedDeps.join('\n')

        return compressCSS(`
:root, :host {
${depCSS}
}`, generator.config.envMode === 'dev')
      }

      if (mode === 'on-demand') {
        const trackedTheme = getTrackedTheme(theme)
        if (trackedTheme.size === 0)
          return undefined

        // Keep the theme block stable regardless of token resolve order.
        deps = Array.from(trackedTheme).sort().map((k) => {
          const separator = k.indexOf(':')
          const key = k.slice(0, separator) as keyof Theme
          const prop = k.slice(separator + 1)
          const v = getThemeByKey(theme, key, prop.split('-'))

          if (typeof v === 'string') {
            return [`--${key}${`${key === 'spacing' && prop === 'DEFAULT'
              ? ''
              : `-${prop}`}`}`, v]
          }

          return undefined
        }).filter(Boolean) as CSSEntry[]
      }
      else {
        const keys = Object.keys(theme).filter(k => !ExcludeCssVarKeys.includes(k))
        deps = Array.from(getThemeVarsMap(theme, keys))
      }

      return generateCSS(deps)
    },
  }
}
