import type { Extractor } from '@unocss/core'

type Extract = NonNullable<Extractor['extract']>

// A global symbol, because each package bundles its own copy of this file.
const PURE_EXTRACT = Symbol.for('@unocss/pure-extract')

/**
 * Mark an `extract` function whose result depends only on the code and the file id.
 *
 * The mark is on the function, so `{ ...extractor, extract: custom }` does not keep it.
 */
export function markPureExtract<T extends Extract>(extract: T): T {
  return Object.assign(extract, { [PURE_EXTRACT]: true })
}

export function isPureExtract(extract: Extract): boolean {
  return PURE_EXTRACT in extract
}
