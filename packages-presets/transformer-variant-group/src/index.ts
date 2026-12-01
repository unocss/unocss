import type { SourceCodeTransformer } from '@unocss/core'
import { parseVariantGroup } from '@unocss/core'

export interface TransformerVariantGroupOptions {
  /**
   * Separators to expand.
   *
   * ```
   * foo-(bar baz) -> foo-bar foo-baz
   *    ^
   *    separator
   * ```
   *
   * You may set it to `[':']` for strictness.
   *
   * @default [':', '-']
   * @see https://github.com/unocss/unocss/pull/1231
   */
  separators?: (':' | '-')[]

  /**
   * Keep the Tailwind v4 CSS variable shorthand `bg-(--primary)` intact
   * instead of expanding it to `bg---primary`.
   *
   * Enabled automatically when `presetWind4` is used.
   *
   * @default true with `presetWind4`, false otherwise
   */
  cssVarShorthand?: boolean
}

const PRESET_WIND4 = '@unocss/preset-wind4'

export default function transformerVariantGroup(
  options: TransformerVariantGroupOptions = {},
): SourceCodeTransformer {
  const separators = options.separators || [':', '-']

  return {
    name: '@unocss/transformer-variant-group',
    docs: 'https://unocss.dev/transformers/variant-group',
    enforce: 'pre',
    codeFilter: code => separators.some(separator => code.includes(`${separator}(`)),
    transform(s, _id, ctx) {
      const cssVarShorthand = options.cssVarShorthand
        ?? !!ctx?.uno?.config.presets.some(preset => preset.name === PRESET_WIND4)
      const result = parseVariantGroup(s, separators, undefined, { cssVarShorthand })
      return {
        get highlightAnnotations() {
          return [...result.groupsByOffset.values()].flatMap(group => group.items)
        },
      }
    },
  }
}
