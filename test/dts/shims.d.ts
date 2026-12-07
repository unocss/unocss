import type { AttributifyAttributesWithNumericValues } from '@unocss/preset-attributify'

declare module 'react' {
  interface HTMLAttributes<T> extends AttributifyAttributesWithNumericValues {}
}
