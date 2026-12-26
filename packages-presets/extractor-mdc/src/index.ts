import type { Extractor } from '@unocss/core'
import { markPureExtract } from '#integration/pure-extract'

export default function extractorMdc(): Extractor {
  return {
    name: '@unocss/extractor-mdc',
    extract: markPureExtract(async (ctx) => {
      if (!/\.(?:md|mdc|markdown)$/i.test(ctx.id ?? ''))
        return

      ctx.code.match(/\.[\w:/\-]+/g)?.forEach((c) => {
        ctx.extracted.add(c.slice(1))
      })
    }),
  }
}
