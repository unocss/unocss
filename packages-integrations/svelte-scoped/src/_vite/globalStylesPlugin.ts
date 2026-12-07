import type { UnocssPluginContext } from '@unocss/core'
import type { Plugin, ResolvedConfig } from 'vite'
import type { UnocssSvelteScopedViteOptions } from './types'
import { DEV_GLOBAL_STYLES_DATA_TITLE, GLOBAL_STYLES_CSS_FILE_NAME, PLACEHOLDER_USER_SETS_IN_INDEX_HTML } from './constants'
import { checkTransformPageChunkHook, generateGlobalCss } from './global'

export function GlobalStylesPlugin(ctx: UnocssPluginContext, injectReset?: UnocssSvelteScopedViteOptions['injectReset']): Plugin {
  let isSvelteKit: boolean
  let viteConfig: ResolvedConfig
  let unoCssFileReferenceId: string
  let unoCssGlobalFileName: string

  // serve and build
  const transformIndexHtml: Plugin['transformIndexHtml'] = async (html) => {
    // SvelteKit ignores this hook, so we use the `renderChunk` and `transform` hooks instead for SvelteKit, but if they ever support running this hook inside their hooks.server.js file we can simplify to just using this hook.
    if (!isSvelteKit) {
      if (viteConfig.command === 'build')
        return html.replace(PLACEHOLDER_USER_SETS_IN_INDEX_HTML, `<link href="${viteConfig.base ?? '/'}${unoCssGlobalFileName}" rel="stylesheet" />`)

      if (viteConfig.command === 'serve') {
        return html.replace(PLACEHOLDER_USER_SETS_IN_INDEX_HTML, `<link href="${viteConfig.base ?? '/'}${GLOBAL_STYLES_CSS_FILE_NAME}" rel="stylesheet" data-title="${DEV_GLOBAL_STYLES_DATA_TITLE}" />`)
      }
    }
  }

  const plugin: Plugin = {
    name: 'unocss:svelte-scoped:global-styles',

    configResolved: {
      // Runs before SvelteKit's own `configResolved`, which warns about any plugin that defines `transformIndexHtml`
      order: 'pre',
      async handler(_viteConfig) {
        viteConfig = _viteConfig
        isSvelteKit = viteConfig.plugins.some(p => p.name.includes('sveltekit'))
        // SvelteKit never runs `transformIndexHtml`, so drop it, and restore it for a config without SvelteKit
        // in case this plugin instance is reused. This has to happen before the `await`,
        // since Vite runs all `configResolved` hooks in parallel.
        if (isSvelteKit)
          delete plugin.transformIndexHtml
        else
          plugin.transformIndexHtml = transformIndexHtml
        await ctx.ready
      },
    },

    // serve and build
    transformIndexHtml,

    // serve
    configureServer: (server) => {
      checkTransformPageChunkHook(server, isSvelteKit)

      server.middlewares.use(`${viteConfig.base ?? '/'}${GLOBAL_STYLES_CSS_FILE_NAME}`, async (_req, res) => {
        res.appendHeader('Content-Type', 'text/css')
        res.end(await generateGlobalCss(ctx.uno, injectReset))
      })
    },

    // serve
    async transform(code, id) {
      await ctx.ready

      if (isSvelteKit) {
        // Check for outdated setup.
        if (id.includes('hooks') && id.includes('server') && code.includes('unocss_svelte_scoped_global_styles')) {
          this.warn(`[unocss] You are probably using an outdated setup for your sveltekit app. The server hook to handle an unocss styles placeholder is no longer needed.`)
        }

        if (viteConfig.command === 'serve' && code.includes(PLACEHOLDER_USER_SETS_IN_INDEX_HTML)) {
          // This replaces inside a file generated from the `app.html`. The placeholder is wrapped inside double quotes, thus the escaping.
          const tag = `<link href=\\"${viteConfig.base ?? '/'}${GLOBAL_STYLES_CSS_FILE_NAME}\\" rel=\\"stylesheet\\" data-title=\\"${DEV_GLOBAL_STYLES_DATA_TITLE}\\" />`

          return {
            code: code.replace(PLACEHOLDER_USER_SETS_IN_INDEX_HTML, tag),
          }
        }
      }
    },

    // build end - runs after all module transforms complete, so on-demand theme tokens are fully tracked
    async buildEnd() {
      if (viteConfig.command === 'build') {
        const css = await generateGlobalCss(ctx.uno, injectReset)
        unoCssFileReferenceId = this.emitFile({
          type: 'asset',
          name: GLOBAL_STYLES_CSS_FILE_NAME,
          source: css,
        })
      }
    },

    // build
    renderStart() {
      unoCssGlobalFileName = this.getFileName(unoCssFileReferenceId)
    },

    // build
    renderChunk(code) {
      if (isSvelteKit && code.includes(PLACEHOLDER_USER_SETS_IN_INDEX_HTML)) {
        // This replaces inside a file generated from the `app.html`. The placeholder is wrapped inside double quotes, thus the escaping. The href is concatenated with SvelteKit's `assets` template variable, as the vite base of the server build does not carry `kit.paths`.
        const tag = `<link href=\\"" + assets + "/${unoCssGlobalFileName}\\" rel=\\"stylesheet\\" />`

        return code.replace(PLACEHOLDER_USER_SETS_IN_INDEX_HTML, tag)
      }
    },

  }

  return plugin
}
