import type { UserConfigDefaults } from '@unocss/core'
import type { FSWatcher } from 'chokidar'
import type { Buffer } from 'node:buffer'
import type { ResolvedUnpluginOptions, UnpluginOptions } from 'unplugin'
import type { WebpackPluginOptions } from '.'
import { isAbsolute, normalize } from 'node:path'
import process from 'node:process'
import { createUnplugin } from 'unplugin'
import WebpackSources from 'webpack-sources'
import { LAYER_MARK_ALL } from '#integration/constants'
import { setupContentExtractor } from '#integration/content'
import { createContext } from '#integration/context'
import { getHash } from '#integration/hash'
import {
  getCssEscaperForJsContent,
  getHashPlaceholder,
  getLayerPlaceholder,
  HASH_PLACEHOLDER_RE,
  LAYER_PLACEHOLDER_RE,
  resolveId,
  resolveLayer,
} from '#integration/layers'
import { applyTransformers } from '#integration/transformers'
import { getPath, isCssId } from '#integration/utils'

const PLUGIN_NAME = 'unocss:webpack'
const UPDATE_DEBOUNCE = 10
// #5164 / unjs/unplugin#524: unplugin webpack loaders treat non-filtered modules as text
const BINARY_ASSET_RE = /\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|otf|avif)$/i

export function unplugin<Theme extends object>(configOrPath?: WebpackPluginOptions<Theme> | string, defaults?: UserConfigDefaults) {
  return createUnplugin(() => {
    const ctx = createContext<WebpackPluginOptions>(configOrPath as any, {
      envMode: process.env.NODE_ENV === 'development'
        ? 'dev'
        : 'build',
      ...defaults,
    })
    const { tokens, filter, extract, onInvalidate, tasks, flushTasks } = ctx

    let timer: ReturnType<typeof setTimeout>
    onInvalidate(() => {
      clearTimeout(timer)
      timer = setTimeout(updateModules, UPDATE_DEBOUNCE)
    })

    // TODO: detect webpack's watch mode and enable watcher
    const contentWatchers = new Set<FSWatcher>()
    let isClosed = false
    tasks.push(setupContentExtractor(ctx, typeof configOrPath === 'object' && configOrPath?.watch, (watcher) => {
      if (isClosed) {
        watcher.close()
        return
      }
      contentWatchers.add(watcher)
    }))

    const entries = new Set<string>()
    const hashes = new Map<string, string>()

    let RESOLVED_ID_RE: RegExp
    const virtualCssLoad = {
      filter: { id: /[/\\]__uno(?:_.*?)?\.css(\?.*)?$/ },
      async handler(id: string) {
        const layer = await getLayer(ctx, id)
        if (!layer)
          return

        const hash = hashes.get(id)
        return (hash
          ? getHashPlaceholder(hash)
          : '') + getLayerPlaceholder(layer)
      },
    }

    const plugin = {
      name: 'unocss:webpack',
      enforce: 'pre',
      async buildStart() {
        await applyVirtualCssFilter()
      },
      transform: {
        filter: {
          id: {
            exclude: [/\.html$/, BINARY_ASSET_RE],
          },
        },
        async handler(code, id) {
          if (!filter('', id))
            return

          const result = await applyTransformers(ctx, code, id, 'pre')
          if (isCssId(id))
            return result
          if (result == null)
            tasks.push(extract(code, id))
          else
            tasks.push(extract(result.code, id))
          return result
        },
      },
      async resolveId(id) {
        const entry = await resolveId(ctx, id)
        if (entry === id)
          return
        if (entry) {
          let query = ''
          const queryIndex = id.indexOf('?')
          if (queryIndex >= 0)
            query = id.slice(queryIndex)
          entries.add(entry)
          // preserve the input query
          return entry + query
        }
      },
      // serve the placeholders in virtual module
      // #5164: unfiltered load hook registers unplugin's global load loader on all modules,
      // corrupting binary assets (unjs/unplugin#524). Only match virtual CSS module ids
      // (`virtualModulePrefix`, default `__uno`).
      load: virtualCssLoad,
      webpack(compiler) {
        compiler.hooks.watchClose.tap(PLUGIN_NAME, () => {
          isClosed = true
          for (const watcher of contentWatchers)
            watcher.close()
          contentWatchers.clear()
        })
        compiler.hooks.beforeCompile.tapPromise(PLUGIN_NAME, async () => {
          await ctx.ready
          await applyVirtualCssFilter()

          const nonPreTransformers = ctx.uno.config.transformers?.filter(i => i.enforce !== 'pre')
          if (nonPreTransformers?.length) {
            console.warn(
              // eslint-disable-next-line prefer-template
              '[unocss] webpack integration only supports "pre" enforce transformers currently.'
              + 'the following transformers will be ignored\n'
              + nonPreTransformers.map(i => ` - ${i.name}`).join('\n'),
            )
          }
        })
        // replace the placeholders
        compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation) => {
          // #419
          if (compiler.options.cache) {
            compilation.hooks.finishModules.tapPromise(PLUGIN_NAME, async (modules) => {
              const promises: Promise<any>[] = []

              for (const module of modules) {
                const resource = (module as any).resource
                if (resource && isCssId(resource))
                  continue
                if (resource && !RESOLVED_ID_RE.test(resource) && filter('', resource)) {
                  // For Webpack 5 persistent cache, we need to manually read the file content
                  // if the module is restored from cache, as loaders might be skipped.
                  promises.push(
                    (async () => {
                      if (!compiler.inputFileSystem)
                        return

                      const content = await new Promise<string | Buffer | undefined>((resolve, reject) => {
                        compiler.inputFileSystem!.readFile(resource, (err, data) => {
                          if (err)
                            reject(err)
                          else
                            resolve(data)
                        })
                      }) // let it throw if error
                      if (content != null)
                        await ctx.extract(content.toString(), resource)
                    })(),
                  )
                }
              }

              await Promise.all(promises)
            })
          }

          const optimizeAssetsHook = compilation.hooks.processAssets /* webpack 5 & 6 */
            || compilation.hooks.optimizeAssets /* webpack 4 */

          optimizeAssetsHook.tapPromise(PLUGIN_NAME, async () => {
            await ctx.ready
            const files = Object.keys(compilation.assets)

            await flushTasks()

            const result = await ctx.uno.generate(tokens, { minify: true })
            const resolvedLayers = (await Promise.all(Array.from(entries)
              .map(i => resolveLayer(ctx, i))))
              .filter((i): i is string => !!i)

            for (const file of files) {
              // https://github.com/unocss/unocss/pull/1428
              if (file === '*')
                return

              let code = compilation.assets[file].source().toString()
              let escapeCss: ReturnType<typeof getCssEscaperForJsContent>
              let replaced = false
              code = code.replace(HASH_PLACEHOLDER_RE, '')
              code = code.replace(LAYER_PLACEHOLDER_RE, (_, layer, escapeView) => {
                replaced = true
                const css = layer.trim() === LAYER_MARK_ALL
                  ? result.getLayers(undefined, resolvedLayers)
                  : (result.getLayer(layer) || '')

                escapeCss = escapeCss ?? getCssEscaperForJsContent(escapeView.trim())

                return escapeCss(css)
              })
              if (replaced)
                compilation.assets[file] = new WebpackSources.SourceMapSource(code, file, compilation.assets[file].map() as any) as any
            }
          })
        })
      },
      get rspack() {
        return this.webpack
      },
    } as UnpluginOptions as Required<ResolvedUnpluginOptions>

    async function applyVirtualCssFilter() {
      const regexes = await ctx.getVMPRegexes()
      RESOLVED_ID_RE = regexes.RESOLVED_ID_RE
      // unplugin caches filters by hook identity. Replace the hook after config
      // resolves so a custom prefix invalidates the cached default filter.
      plugin.load = {
        ...virtualCssLoad,
        filter: { id: regexes.RESOLVED_ID_WITH_QUERY_RE },
      }
    }

    let lastTokenSize = tokens.size
    async function updateModules() {
      if (!plugin.__vfsModules)
        return

      await flushTasks()
      const result = await ctx.uno.generate(tokens)
      if (lastTokenSize === tokens.size)
        return

      lastTokenSize = tokens.size
      let virtualModules
      if (plugin.__vfsModules instanceof Map) {
        virtualModules = Array.from(plugin.__vfsModules.keys())
      }
      else {
        virtualModules = Array.from(plugin.__vfsModules)
      }

      const resolvedLayers = (await Promise.all(Array.from(entries)
        .map(i => resolveLayer(ctx, i))))
        .filter((i): i is string => !!i)

      for (const id of virtualModules) {
        let path = decodeURIComponent(id.startsWith(plugin.__virtualModulePrefix)
          ? id.slice(plugin.__virtualModulePrefix.length)
          : id)
        // unplugin changes the id in the `load` hook, follow it
        // https://github.com/unjs/unplugin/pull/145/files#diff-2b106437404a793ee5b8f3823344656ce880f698d3d8cb6a7cf785e36fb4bf5cR27
        path = normalizeAbsolutePath(path)
        const layer = await resolveLayer(ctx, path)
        if (!layer)
          continue
        const code = layer === LAYER_MARK_ALL
          ? result.getLayers(undefined, resolvedLayers)
          : (result.getLayer(layer) || '')

        const hash = getHash(code)
        hashes.set(path, hash)
        plugin.__vfs.writeModule(id, code)
      }
    }

    return plugin
  })
}

async function getLayer(ctx: any, id: string) {
  let layer = await resolveLayer(ctx, getPath(id))
  if (!layer) {
    const entry = await resolveId(ctx, id)
    if (entry)
      layer = await resolveLayer(ctx, entry)
  }
  return layer
}

// https://github.com/unjs/unplugin/pull/145/files#diff-39b2554fd18da165b59a6351b1aafff3714e2a80c1435f2de9706355b4d32351R13-R19
function normalizeAbsolutePath(path: string) {
  if (isAbsolute(path))
    return normalize(path)
  else
    return path
}
