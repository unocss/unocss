import type { VariantFunction } from '@unocss/core'
import type { Theme } from '../theme'
import { h, hasParseableColor } from '../utils'

export const placeholderModifier: VariantFunction<Theme> = Object.assign(
  (input: string, { theme }: { theme: Theme }) => {
    const m = input.match(/^(.*)\b(placeholder-)(.+)$/)
    if (m) {
      const [, pre = '', p, body] = m
      if (hasParseableColor(body, theme) || hasOpacityValue(body, theme)) {
        return {
          // Append `placeholder-$ ` (with space!) to the rule to be matched.
          // The `placeholder-` is added for placeholder variant processing, and
          // the `$ ` is added for rule matching after `placeholder-` is removed by the variant.
          // See rules/placeholder.
          matcher: `${pre}placeholder-$ ${p}${body}`,
        }
      }
    }
  },
  { [Symbol.for('unocss.variant.hint')]: { includes: 'placeholder-', requiresSeparator: true } },
)

function hasOpacityValue(body: string, theme?: Theme) {
  const match = body.match(/^op(?:acity)?-?(.+)$/)
  if (match && match[1] != null)
    return h.bracket.percent(match[1], theme) != null
  return false
}
