import type { ParsedUtil, RawUtil, StringifiedUtil, Variant, VariantCompilerHint, VariantObject } from '../types'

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

export function normalizeVariant(variant: Variant<any>): VariantObject<any> {
  if (typeof variant === 'function') {
    const compilerHint = (variant as { compilerHint?: VariantCompilerHint }).compilerHint
    return compilerHint
      ? { match: variant, compilerHint }
      : { match: variant }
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
