import type { Variant } from '@unocss/core'
import type { Theme } from '../theme'
import { variantMatcher, variantPrefix } from '@unocss/rule-utils'

export const variantLanguageDirections = [
  variantMatcher('ltr', (input, ctx) => ({
    prefix: variantPrefix(input, '[dir="ltr"] $$ ', ctx),
  })),
  variantMatcher('rtl', (input, ctx) => ({
    prefix: variantPrefix(input, '[dir="rtl"] $$ ', ctx),
  })),
] as Variant<Theme>[]
