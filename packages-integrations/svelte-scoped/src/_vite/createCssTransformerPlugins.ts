import type { PluginOptions, UnocssPluginContext } from '@unocss/core'
import type { Plugin } from 'vite'
import { cssIdRE } from '@unocss/core'
import { applyTransformers } from '#integration/transformers'

const svelteIdRE = /[&?]svelte/

export function createCssTransformerPlugins(context: UnocssPluginContext, cssTransformers: PluginOptions['transformers']): Plugin[] {
  const enforces = ['default', 'pre', 'post'] as const
  return enforces.map((enforce): Plugin => ({
    name: `unocss:svelte-scoped-transformers:${enforce}`,
    enforce: enforce === 'default'
      ? undefined
      : enforce,

    async transform(code, id) {
      if (!cssIdRE.test(id) || svelteIdRE.test(id))
        return
      context.uno.config.transformers = cssTransformers ?? []
      return applyTransformers({
        ...context,
        affectedModules: new Set<string>(),
      } as UnocssPluginContext, code, id, enforce)
    },
  }))
}
