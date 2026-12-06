import type { VariantObject } from '@unocss/core'
import type { Theme } from '../theme'

export function variantImportant(): VariantObject<Theme> {
  let re: RegExp
  return {
    name: 'important',
    [Symbol.for('unocss.variant.hint')]: { includesAny: ['!', 'important'] },
    match(matcher, ctx) {
      if (!re)
        re = new RegExp(`^(important(?:${ctx.generator.config.separators.join('|')})|!)`)

      let base: string | undefined
      const match = matcher.match(re)
      if (match)
        base = matcher.slice(match[0].length)
      else if (matcher.endsWith('!'))
        base = matcher.slice(0, -1)

      if (base) {
        return {
          matcher: base,
          body: (body) => {
            body.forEach((v) => {
              if (typeof v[0] !== 'symbol' && v[1] != null)
                v[1] += ' !important'
            })
            return body
          },
        }
      }
    },
  }
}
