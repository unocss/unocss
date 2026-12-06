import type { ParsedUtil, RawUtil, StringifiedUtil, Variant, VariantObject } from '../types'

export const attributifyRE = /^\[(.+?)~?="(.*)"\]$/
export const cssIdRE = /\.(css|postcss|sass|scss|less|stylus|styl)($|\?)/
// eslint-disable-next-line regexp/no-obscure-range
export const validateFilterRE = /[\w\u00A0-\uFFFF%-?]/

export function isAttributifySelector(selector: string) {
  return selector.match(attributifyRE)
}

export function isValidSelector(selector = ''): selector is string {
  const len = selector.length
  if (len === 0)
    return false
  const c = selector.charCodeAt(0)
  if (
    (c >= 97 && c <= 122) // a-z
    || (c >= 65 && c <= 90) // A-Z
    || (c >= 48 && c <= 57) // 0-9
    || c === 95 // _
    || (c >= 37 && c <= 63) // %-?
    || c >= 160 // \u00A0-\uFFFF
  ) {
    return true
  }
  return validateFilterRE.test(selector)
}

const VARIANT_HINT_SYMBOL = Symbol.for('unocss.variant.hint')

export function normalizeVariant(variant: Variant<any>): VariantObject<any> {
  if (typeof variant === 'function') {
    const obj: VariantObject<any> = { match: variant }
    const hint = (variant as any)[VARIANT_HINT_SYMBOL]
    if (hint)
      (obj as any)[VARIANT_HINT_SYMBOL] = hint
    return obj
  }
  return variant
}

export function isRawUtil(util: ParsedUtil | RawUtil | StringifiedUtil): util is RawUtil {
  return util.length === 3
}

export function notNull<T>(value: T | null | undefined): value is T {
  return value != null
}

export function noop() {}
