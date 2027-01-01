import type { GenerateResult, UnocssPluginContext } from '@unocss/core'
import { resolve } from 'pathe'
import { LAYER_MARK_ALL, VIRTUAL_ENTRY_ALIAS } from './constants'
import { getPath } from './utils'

export async function resolveId(ctx: UnocssPluginContext, id: string, importer?: string) {
  const { RESOLVED_ID_WITH_QUERY_RE, prefix } = await ctx.getVMPRegexes()

  if (id.match(RESOLVED_ID_WITH_QUERY_RE)) {
    return id
  }

  for (const alias of VIRTUAL_ENTRY_ALIAS) {
    const match = id.match(alias)
    if (match) {
      let virtual = match[1]
        ? `${prefix}_${match[1]}.css`
        : `${prefix}.css`
      virtual += match[2] || ''
      if (importer)
        virtual = resolve(importer, '..', virtual)
      else
        virtual = `/${virtual}`
      return virtual
    }
  }
}

export async function resolveLayer(ctx: UnocssPluginContext, id: string) {
  const { RESOLVED_ID_RE } = await ctx.getVMPRegexes()
  // Query strings like `?inline` are not part of RESOLVED_ID_RE (#4884)
  const match = getPath(id).match(RESOLVED_ID_RE)
  if (match) {
    return match[1] || LAYER_MARK_ALL
  }
}

export function getDirectiveLayers(
  result: GenerateResult,
  params: string | undefined,
  emitted: string[],
): string {
  if (!params) {
    return result.getLayers(undefined, emitted)
  }

  const includes: string[] = []
  const excludes: string[] = []

  for (const raw of params.split(',')) {
    const name = raw.trim()
    if (!name)
      continue

    if (name.startsWith('!')) {
      if (name.length > 1) {
        excludes.push(name.slice(1))
      }
    }
    else {
      includes.push(name)
    }
  }

  if (!includes.length && !excludes.length) {
    // invalid syntax
    return ''
  }

  const selectsAll = !includes.length || includes.includes('all')
  const layers = (selectsAll
    ? result.layers
    : includes).filter(name => !excludes.includes(name))
  emitted.push(...layers)

  if (selectsAll)
    return result.getLayers(layers) // includes the `@layer a, b;` order statement

  return layers.map(name => result.getLayer(name)).filter(Boolean).join('\n')
}

/**
 * 1 - layer
 * 2 - escape-view
 *                                                                   111                             222
 */
// eslint-disable-next-line regexp/no-super-linear-backtracking
export const LAYER_PLACEHOLDER_RE = /#--unocss--\s*\{\s*layer\s*:\s*(.+?)\s*(?:;\s*escape-view\s*:\s*(.+?)\s*)?;?\s*\}/g
export function getLayerPlaceholder(layer: string) {
  // escape view is to determine how many backslashes will be prepended to special symbols in this scope.
  return `#--unocss--{layer:${layer};escape-view:\\"\\'\\\`\\\\}`
}

export function getCssEscaperForJsContent(view: string) {
  if (!view)
    return (css: string) => css

  const prefix: Record<string, string> = {}
  /**
   * 1 - backslashes before special char
   * 2 - special char
   */
  //                     111    2222222
  const escapeViewRe = /(\\*)\\(["'`\\])/g
  view.trim().replace(escapeViewRe, (_, bs, char) => {
    prefix[char] = bs.replace(/\\\\/g, '\\')
    return ''
  })
  const lineBreaks: Record<string, string> = {
    '\n': 'n',
    '\r': 'r',
    '\u2028': 'u2028',
    '\u2029': 'u2029',
  }
  return (css: string) => css.replace(/["'`\\\n\r\u2028\u2029]/g, (v) => {
    if (lineBreaks[v] && prefix['\\']) {
      // Each enclosing string doubles the backslashes in a line-break escape.
      return '\\'.repeat((prefix['\\'].length + 1) / 2) + lineBreaks[v]
    }
    return (prefix[v] || '') + v
  })
}
export const HASH_PLACEHOLDER_RE = /#--unocss-hash--\s*\{\s*content\s*:\s*\\*"([^\\"]+)\\*";?\s*\}/g
export function getHashPlaceholder(hash: string) {
  return `#--unocss-hash--{content:"${hash}"}`
}
