import type { Extractor, UnocssPluginContext } from '@unocss/core'
import { defaultSortLayers, extractorSplit } from '@unocss/core'
import { getLiveOptions, isPureExtract } from '#integration/pure-extract'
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
  let inputs: unknown[] = []

  /** Extractors and their options can change with a new config or in place, so compare the values. */
  function syncFiles() {
    const current = ctx.uno.config.extractors.flatMap(({ extract }) => {
      const options = getLiveOptions(extract)
      return [extract, options.length, ...options]
    })
    if (current.length !== inputs.length || current.some((value, i) => value !== inputs[i])) {
      inputs = current
      files = new Map()
    }
    return files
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
      const { extractors, processors, safelist, sortLayers } = uno.config
      const options = { preflights: false, minify: true, id }

      // Custom extractors and safelist functions can return different tokens on each call.
      // `generate` calls custom `sortLayers` and processors, and their result can depend on earlier calls.
      if (
        !watch
        || !extractors.every(isPure)
        || !safelist.every(i => typeof i === 'string')
        || sortLayers !== defaultSortLayers
        || processors?.length
      ) {
        return (await uno.generate(stripExtractIgnored(code, id), options)).matched
      }

      const current = syncFiles()
      const cached = current.get(id)
      const reused = cached?.code === code && matchCached(cached.tokens, safelist)
      if (reused)
        return reused

      const tokens = await uno.applyExtractors(stripExtractIgnored(code, id), id, new Set<string>())
      // Do not keep tokens if the extractors changed during the extraction.
      if (syncFiles() === current)
        current.set(id, { code, tokens })
      // `generate` adds the safelist to its input.
      return (await uno.generate(new Set(tokens), options)).matched
    },
    delete(id) {
      files.delete(id)
    },
  }
}
