import type { Extractor, UnocssPluginContext } from '@unocss/core'
import { extractorSplit } from '@unocss/core'
import { isPureExtract } from '#integration/pure-extract'
import { stripExtractIgnored } from '#integration/utils'

export interface FileMatcher {
  /** Get the tokens that match in a file. `code` is the code after all transformers. */
  match: (id: string, code: string) => Promise<ReadonlySet<string>>
  delete: (id: string) => void
}

const splitExtract = extractorSplit.extract

function isPure({ extract }: Extractor) {
  return !extract || extract === splitExtract || isPureExtract(extract)
}

/**
 * In watch mode, a file with unchanged code is not extracted and generated again, if the generator
 * still has the result of all its tokens. Then no rule, variant or shortcut handler has to run.
 */
export function createFileMatcher(ctx: UnocssPluginContext, watch: boolean): FileMatcher {
  let files = new Map<string, { code: string, tokens: ReadonlySet<string> }>()
  let extracts: Extractor['extract'][] = []

  /** Extractors can change with a new config or in place, so compare the functions. */
  function syncExtractors(current: Extractor[]) {
    if (current.length === extracts.length && current.every(({ extract }, i) => extract === extracts[i]))
      return
    extracts = current.map(i => i.extract)
    // A new map, because a pending extraction can still write to the old one.
    files = new Map()
  }

  function matchCached(tokens: ReadonlySet<string>, safelist: string[]) {
    const matched = new Set<string>()
    for (const list of [
      tokens,
      safelist.map(i => i.trim()).filter(Boolean),
    ]) {
      for (const token of list) {
        const utils = ctx.uno.peekToken(token)
        if (utils === undefined)
          return
        if (utils)
          matched.add(token)
      }
    }
    return matched
  }

  return {
    async match(id, code) {
      const { uno } = ctx
      const { safelist } = uno.config
      const options = { preflights: false, minify: true, id }

      // Custom extractors and safelist functions can return different tokens on each call.
      if (!watch || !uno.config.extractors.every(isPure) || !safelist.every(i => typeof i === 'string'))
        return (await uno.generate(stripExtractIgnored(code, id), options)).matched

      syncExtractors(uno.config.extractors)
      const current = files
      const cached = current.get(id)
      const reused = cached?.code === code && matchCached(cached.tokens, safelist)
      if (reused)
        return reused

      const tokens = await uno.applyExtractors(stripExtractIgnored(code, id), id, new Set<string>())
      // `generate` adds the safelist to its input.
      const { matched } = await uno.generate(new Set(tokens), options)
      current.set(id, { code, tokens })
      return matched
    },
    delete(id) {
      files.delete(id)
    },
  }
}
