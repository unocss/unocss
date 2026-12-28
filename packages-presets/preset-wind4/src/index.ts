import type { Arrayable, CSSEntry, PreflightContext, PresetOptions } from '@unocss/core'
import type { Theme } from './theme'
import { definePreset } from '@unocss/core'
import { extractorArbitraryVariants } from '@unocss/extractor-arbitrary-variants'
import { postprocessors } from './postprocess'
import { preflights } from './preflights'
import { propertyOrder } from './property-order'
import { rules } from './rules'
import { shortcuts } from './shortcuts'
import { shorthands } from './shorthands'
import { theme } from './theme'
import { PRESET_NAME, trackedProperties, trackedTheme } from './utils'
import { variants } from './variants'

export { postprocessors, preflights, propertyOrder, rules, shortcuts, shorthands, theme, variants }

export type { Theme }

export interface DarkModeSelectors {
  /**
   * Selector for light variant.
   *
   * @default '.light'
   */
  light?: string

  /**
   * Selector for dark variant.
   *
   * @default '.dark'
   */
  dark?: string
}

export interface PreflightsTheme {
  /**
   * Generate theme keys as CSS variables.
   *
   * - `true`: Generate theme keys fully.
   * - `false`: Disable theme keys. (Not recommended ⚠️)
   * - `'on-demand'`: Generate theme keys only when used.
   *
   * @default 'on-demand'
   */
  mode?: boolean | 'on-demand'

  /**
   * Process the theme keys.
   */
  process?: Arrayable<(entry: CSSEntry, ctx: PreflightContext<Theme>) => void>
}

export interface PresetWind4Options extends PresetOptions {
  /**
   * Dark mode options
   *
   * @default 'class'
   */
  dark?: 'class' | 'media' | DarkModeSelectors

  /**
   * Generate tagged pseudo selector as `[group=""]` instead of `.group`
   *
   * @default false
   */
  attributifyPseudo?: boolean

  /**
   * Prefix for CSS variables.
   *
   * @default 'un-'
   */
  variablePrefix?: string

  /**
   * Utils prefix. When using tagged pseudo selector, only the first truthy prefix will be used.
   *
   * @default undefined
   */
  prefix?: string | string[]

  /**
   * Enable arbitrary variants, for example `<div class="[&>*]:m-1 [&[open]]:p-2"></div>`.
   *
   * Disable this might slightly improve the performance.
   *
   * @default true
   */
  arbitraryVariants?: boolean

  /**
   * The important option lets you control whether UnoCSS’s utilities should be marked with `!important`.
   *
   * This can be really useful when using UnoCSS with existing CSS that has high specificity selectors.
   *
   * You can also set `important` to a selector like `#app` instead, which will generate `#app :is(.m-1) { ... }`
   *
   * Also check out the compatibility with [:is()](https://caniuse.com/?search=%3Ais())
   *
   * @default false
   */
  important?: boolean | string

  /**
   * Control the preflight styles.
   */
  preflights?: {
    /**
     * Reset the default preflight styles.
     *
     * @default true
     */
    reset?: boolean

    /**
     * Theme configuration for preflight styles.
     *
     * This can either be a specific mode from `PreflightsTheme['mode']` or a full `PreflightsTheme` object.
     *
     * The theme defines the base styles applied to elements and can be customized
     * to match the design system or requirements of your project.
     */
    theme?: PreflightsTheme['mode'] | PreflightsTheme

    /**
     * Configuration for property preflight generation.
     *
     * - `false`: Disable property preflight
     * - `true` or `undefined`: Enable with default configuration
     * - `object`: Enable with custom configuration
     */
    property?: boolean | {
      /**
       * Custom parent selector (e.g., @supports query or @layer).
       *
       * - `string`: Use custom parent selector
       * - `false`: No parent wrapper, apply properties directly to selector
       * - `undefined`: Use default @supports query
       *
       * @default '@supports ((-webkit-hyphens: none) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color:rgb(from red r g b))))'
       */
      parent?: string | false
      /**
       * Custom selector for applying properties.
       *
       * @default '*, ::before, ::after, ::backdrop'
       */
      selector?: string
    }
  }
}

export const presetWind4 = definePreset<PresetWind4Options, Theme>((options = {}) => {
  options.dark = options.dark ?? 'class'
  options.attributifyPseudo = options.attributifyPseudo ?? false
  options.variablePrefix = options.variablePrefix ?? 'un-'
  options.important = options.important ?? false

  // the order is written with the default `--un-` prefix, the emitted variables follow the option
  const order = options.variablePrefix === 'un-'
    ? propertyOrder
    : propertyOrder.map(property => property.startsWith('--un-')
        ? `--${options.variablePrefix}${property.slice('--un-'.length)}`
        : property)

  return {
    name: PRESET_NAME,
    docs: 'https://unocss.dev/presets/wind4',
    rules,
    shortcuts,
    theme,
    layers: {
      properties: -200,
      theme: -150,
      base: -100,
    },
    preflights: preflights(options),
    variants: variants(options),
    variantApplyOrder: 'left-to-right',
    propertyOrder: order,
    variantOrder: true,
    cssVarShorthand: true,
    prefix: options.prefix,
    postprocess: postprocessors(options),
    extractorDefault: options.arbitraryVariants === false
      ? undefined
      : extractorArbitraryVariants(),
    autocomplete: {
      shorthands,
    },
    options,
    configResolved() {
      // Only the process-wide compatibility view; preflights read the
      // per-generator state and are unaffected.
      trackedTheme.clear()
      trackedProperties.clear()
    },
    meta: {
      themeDeps: trackedTheme,
      propertyDeps: trackedProperties,
    },
  }
})

export default presetWind4
