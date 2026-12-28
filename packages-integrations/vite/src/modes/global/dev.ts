import type { GenerateResult, UnocssPluginContext } from '@unocss/core'
import type { Environment, Plugin, Update, ViteDevServer } from 'vite'
import type { VitePluginConfig } from '../../types'
import process from 'node:process'
import MagicString from 'magic-string'
import { LAYER_MARK_ALL } from '#integration/constants'
import { getHash } from '#integration/hash'
import { resolveId, resolveLayer } from '#integration/layers'
import { getPath, splitEntryId } from '#integration/utils'
import { toViteClientPath, toViteVirtualId } from '../../virtual'
import { MESSAGE_UNOCSS_ENTRY_NOT_FOUND } from './shared'

const WARN_TIMEOUT = 20000
const WS_EVENT_PREFIX = 'unocss:hmr'
const HASH_LENGTH = 6

/**
 * Serve normal entries through a path id so prerendered `<link>` URLs round-trip (#5406),
 * but keep inline requests virtual so Vite skips filesystem checks (#5494).
 * Vite 5 checks the `?inline` request URL against `server.fs.allow` instead and
 * answers a `\0` id with the SPA fallback, so there the id lives in the root.
 *
 * Environments that evaluate modules in Node (SSR, Vitest) resolve them from disk:
 * `/__uno.css` turns into `file:///__uno.css`, a URL without a drive letter that
 * `createRequire` rejects on Windows (#5149), so there the id is anchored at the
 * project root instead. The decision is made per environment, so a browser
 * environment on the same server keeps the path id that round-trips (#5406).
 */
function toServeId(id: string, vite5Root?: string, nodeRoot?: string) {
  const { filename, query } = splitEntryId(id)
  const serveId = `/${filename}${query}`
  if (nodeRoot)
    return `${nodeRoot.replace(/\\/g, '/').replace(/\/$/, '')}${serveId}`
  if (!isInlineId(serveId))
    return serveId
  return vite5Root
    ? `${vite5Root.replace(/\/$/, '')}${serveId}`
    : toViteVirtualId(serveId)
}

/**
 * Whether an environment evaluates modules in Node instead of handing them to a browser.
 *
 * SSR environments (`consumer === 'server'`) run in Node, and Vitest runs `node` and
 * `jsdom` tests through the module runner as well. Its `client` environment only skips
 * the runner transform in browser mode, where the browser itself loads the modules.
 */
function isNodeEnvironment(environment: Environment) {
  return environment.config.consumer === 'server' || environment.config.dev.moduleRunnerTransform
}

function isInlineId(id: string) {
  return new URLSearchParams(splitEntryId(id).query).has('inline')
}

type TimeoutTimer = ReturnType<typeof setTimeout> | undefined

export function GlobalModeDevPlugin(ctx: UnocssPluginContext): Plugin[] {
  const { tokens, tasks, flushTasks, affectedModules, onInvalidate, extract, filter, getConfig } = ctx
  const servers: ViteDevServer[] = []
  const entries = new Set<string>()

  let invalidateTimer: TimeoutTimer
  const lastServedHash = new Map<string, string>()
  // `?inline` modules are JS strings that cannot accept HMR, so the browser
  // reports the hash it runs and the importers reload when the CSS moves on.
  const inlineClientHash = new Map<string, string>()
  let root = process.cwd()
  // Vitest injects its own `test` config into the resolved object
  let hasTestConfig = false
  let lastServedTime = Date.now()
  let resolved = false
  let resolvedWarnTimer: TimeoutTimer

  async function generateCSS(layer: string) {
    const { hash, css } = await renderLayer(layer)
    lastServedHash.set(layer, hash)
    lastServedTime = Date.now()
    return { hash, css }
  }

  async function renderLayer(layer: string) {
    await flushTasks()
    let result: GenerateResult
    let tokensSize = tokens.size
    do {
      result = await ctx.uno.generate(tokens)
      // to capture new tokens created during generation
      if (tokensSize === tokens.size)
        break
      tokensSize = tokens.size
    } while (true)

    const css = layer === LAYER_MARK_ALL
      ? result.getLayers(undefined, await Promise.all(Array.from(entries)
          .map(i => resolveLayer(ctx, i))).then(layers => layers.filter((i): i is string => !!i)))
      : result.getLayer(layer)
    return {
      hash: getHash(css || '', HASH_LENGTH),
      css,
    }
  }

  function logError(error: unknown) {
    const logger = servers[0]?.config.logger
    if (logger) {
      logger.error(`[unocss] ${error instanceof Error
        ? error.stack || error.message
        : String(error)}`)
    }
    else {
      console.error('[unocss]', error)
    }
  }

  async function reloadInline(ids: Iterable<string>) {
    for (const id of ids) {
      const clientHash = inlineClientHash.get(id)
      const layer = clientHash && await resolveLayer(ctx, getPath(id))
      if (!layer)
        continue
      // A failed generation reloads too, so the next `load` reports the error.
      const hash = await renderLayer(layer).then(r => r.hash, () => undefined)
      if (hash === clientHash)
        continue
      inlineClientHash.delete(id)
      for (const server of servers) {
        const mod = server.moduleGraph.getModuleById(id)
        if (mod)
          await server.reloadModule(mod)
      }
    }
  }

  function invalidate(timer = 10, ids: Set<string> = entries) {
    for (const server of servers) {
      for (const id of ids) {
        const mod = server.moduleGraph.getModuleById(id)
        if (!mod)
          continue
        server!.moduleGraph.invalidateModule(mod)
      }
    }
    clearTimeout(invalidateTimer)
    invalidateTimer = setTimeout(() => {
      lastServedHash.clear()
      sendUpdate(ids)
      reloadInline(ids).catch(logError)
    }, timer)
  }

  function sendUpdate(ids: Set<string>) {
    for (const server of servers) {
      server.ws.send({
        type: 'update',
        updates: Array.from(ids).flatMap((id) => {
          if (isInlineId(id))
            return []
          const mod = server.moduleGraph.getModuleById(id)
          if (!mod)
            return []
          // Vite < 8.3 keys the client module registry by the wrapped
          // `/@id/__x00__` form, >= 8.3 by the raw module URL (vitejs/vite#23172).
          // Send both; the client silently ignores paths it doesn't know.
          return [
            ...new Set([
              mod.url,
              toViteClientPath(mod.url),
            ]),
          ].map(path => ({
            acceptedPath: path,
            path,
            timestamp: lastServedTime,
            type: 'js-update',
          } as Update))
        }),
      })
    }
  }

  async function setWarnTimer() {
    if (
      !resolved
      && !resolvedWarnTimer
      && (await getConfig() as VitePluginConfig).checkImport
    ) {
      resolvedWarnTimer = setTimeout(() => {
        if (process.env.TEST || process.env.NODE_ENV === 'test')
          return
        if (!resolved) {
          console.warn(MESSAGE_UNOCSS_ENTRY_NOT_FOUND)
          servers.forEach(({ ws }) => ws.send({
            type: 'error',
            err: { message: MESSAGE_UNOCSS_ENTRY_NOT_FOUND, stack: '' },
          }))
        }
      }, WARN_TIMEOUT)
    }
  }

  function clearWarnTimer() {
    if (resolvedWarnTimer) {
      clearTimeout(resolvedWarnTimer)
      resolvedWarnTimer = undefined
    }
  }

  onInvalidate(() => {
    invalidate(10, new Set([
      ...entries,
      ...affectedModules,
    ]))
  })

  return [
    {
      name: 'unocss:global',
      apply: 'serve',
      enforce: 'pre',
      async configureServer(_server) {
        servers.push(_server)

        _server.ws.on(WS_EVENT_PREFIX, async ([layer, hash, id]: string[]) => {
          try {
            if (id) {
              if (!entries.has(id) || !isInlineId(id) || typeof hash !== 'string')
                return
              inlineClientHash.set(id, hash)
              await reloadInline([id])
              return
            }
            const preHash = lastServedHash.get(layer)
            await generateCSS(layer)
            if (lastServedHash.get(layer) !== preHash)
              sendUpdate(entries)
          }
          catch (error) {
            logError(error)
          }
        })
      },
      configResolved(config) {
        root = config.root
        hasTestConfig = 'test' in config
      },
      buildStart() {
        // warm up for preflights
        ctx.uno.generate([], { preflights: true })
      },
      transform(code, id) {
        if (filter(code, id))
          tasks.push(extract(code, id))
        return null
      },
      transformIndexHtml: {
        order: 'pre',
        handler(code, { filename }) {
          setWarnTimer()
          tasks.push(extract(code, filename))
        },
        // eslint-disable-next-line ts/ban-ts-comment
        // @ts-ignore Compatibility with Legacy Vite
        enforce: 'pre',
        // eslint-disable-next-line ts/ban-ts-comment
        // @ts-ignore Compatibility with Legacy Vite
        transform(code, { filename }) {
          setWarnTimer()
          tasks.push(extract(code, filename))
        },
      },
      async resolveId(id) {
        const entry = await resolveId(ctx, id)
        if (entry) {
          resolved = true
          clearWarnTimer()
          // Vite 5 has no per-environment context and no environments API: there the
          // single environment stays on the path id unless Vitest is the one loading.
          const environment = this.environment
          const nodeConsumer = environment
            ? isNodeEnvironment(environment)
            : hasTestConfig
          const serveId = toServeId(entry, environment ? undefined : root, nodeConsumer ? root : undefined)
          entries.add(serveId)
          return serveId
        }
      },
      async load(id) {
        const layer = await resolveLayer(ctx, getPath(id))
        if (!layer)
          return null

        // Integrations (e.g. `@unocss/astro`) may resolve the entry to a plain
        // path id instead of the virtual id returned from `resolveId`, so track
        // every id that is actually served for HMR invalidation.
        entries.add(id)

        const { hash, css } = await generateCSS(layer)
        return {
          // add hash to the chunk of CSS that it will send back to client to check if there is new CSS generated
          code: `${css}__uno_hash_${hash}{--:'';}`,
          map: { mappings: '' },
        }
      },
      closeBundle() {
        clearWarnTimer()
      },
    },
    {
      name: 'unocss:global:post',
      apply(config, env) {
        return env.command === 'serve' && !config.build?.ssr
      },
      enforce: 'post',
      async transform(code, id, options) {
        const layer = await resolveLayer(ctx, getPath(id))

        if (layer && isInlineId(id)) {
          const hash = /__uno_hash_(\w+)/.exec(code)?.[1]
          if (!hash || options?.ssr)
            return
          const s = new MagicString(code)
          s.append(`\nif (import.meta.hot) import.meta.hot.send('${WS_EVENT_PREFIX}', ${JSON.stringify([layer, hash, id])})`)
          return {
            code: s.toString(),
            map: s.generateMap() as any,
          }
        }

        // inject css modules to send callback on css load
        if (layer && code.includes('import.meta.hot')) {
          let hmr = `
try {
  let hash = __vite__css.match(/__uno_hash_(\\w{${HASH_LENGTH}})/)
  hash = hash && hash[1]
  if (!hash)
    console.warn('[unocss-hmr]', 'failed to get unocss hash, hmr might not work')
  else
    await import.meta.hot.send('${WS_EVENT_PREFIX}', ['${layer}']);
} catch (e) {
  console.warn('[unocss-hmr]', e)
}
if (!import.meta.url.includes('?'))
  await new Promise(resolve => setTimeout(resolve, 100))`

          const config = await getConfig() as VitePluginConfig

          if (config.hmrTopLevelAwait === false)
            hmr = `;(async function() {${hmr}\n})()`
          hmr = `\nif (import.meta.hot) {${hmr}}`

          const s = new MagicString(code)
          s.append(hmr)

          return {
            code: s.toString(),
            map: s.generateMap() as any,
          }
        }
      },
    },
  ]
}
