import type { Extractor } from '@unocss/core'

type Extract = NonNullable<Extractor['extract']>

// A global symbol, because each package bundles its own copy of this file.
const PURE_EXTRACT = Symbol.for('@unocss/pure-extract')

/**
 * Mark an `extract` function whose result depends only on the code, the file id and the values
 * from `liveOptions`. These are all options that the function reads on each call, because
 * user code can change them in place.
 *
 * The mark is on the function, so `{ ...extractor, extract: custom }` does not keep it.
 */
export function markPureExtract<T extends Extract>(extract: T, liveOptions: () => readonly unknown[] = () => []): T {
  return Object.assign(extract, { [PURE_EXTRACT]: liveOptions })
}

export function getLiveOptions(extract?: Extract): readonly unknown[] {
  return (extract as { [PURE_EXTRACT]?: () => readonly unknown[] } | undefined)?.[PURE_EXTRACT]?.() ?? []
}

export function isPureExtract(extract: Extract): boolean {
  return PURE_EXTRACT in extract
}
