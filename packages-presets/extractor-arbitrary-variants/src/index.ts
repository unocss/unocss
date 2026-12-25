import type { Extractor } from '@unocss/core'
import { defaultSplitRE, isValidSelector } from '@unocss/core'
import { arbitraryPropertyRE, quotedArbitraryValuesRE } from '#integration/constants'
import { markPureExtract } from '#integration/pure-extract'
import { restoreSkipCode, transformSkipCode } from '#integration/utils'

import { removeSourceMap } from './source-map'

export { arbitraryPropertyRE, quotedArbitraryValuesRE }

const arbitraryPropertyCandidateRE
  = /^\[(?:\\\W|[\w-]){1,64}:['"]?\S{1,64}?['"]?\]$/

export function splitCodeWithArbitraryVariants(code: string): string[] {
  const result: string[] = []
  const hasBracket = code.includes('[')

  if (hasBracket) {
    for (const match of code.matchAll(arbitraryPropertyRE)) {
      if (match.index !== 0 && !/^[\s'"`]/.test(code[match.index! - 1] ?? ''))
        continue

      result.push(match[0])
    }

    for (const match of code.matchAll(quotedArbitraryValuesRE))
      result.push(match[0])
  }

  // Convert the information in [] in advance to prevent incorrect separation
  const skipFlag = '@unocss-skip-arbitrary-brackets'
  let skipMap: Map<string, string> | undefined
  if (hasBracket && code.includes('-[')) {
    skipMap = new Map<string, string>()
    code = transformSkipCode(code, skipMap, /-\[(?!&.+?;)[^\]]*\]/g, skipFlag)
  }

  if (!code)
    return result

  const hasSkipped = skipMap != null && skipMap.size > 0
  const parts = code.split(defaultSplitRE)
  for (let i = 0; i < parts.length; i++) {
    let match = parts[i]
    if (!match)
      continue
    if (hasSkipped && match.includes(skipFlag))
      match = restoreSkipCode(match, skipMap!)
    if (isValidSelector(match) && (match.charCodeAt(0) !== 91 || !arbitraryPropertyCandidateRE.test(match)))
      result.push(match)
  }

  return result
}

export function extractorArbitraryVariants(): Extractor {
  return {
    name: '@unocss/extractor-arbitrary-variants',
    order: 0,
    extract: markPureExtract(({ code }) => splitCodeWithArbitraryVariants(removeSourceMap(code))),
  }
}
