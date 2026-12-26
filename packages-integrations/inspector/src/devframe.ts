import type { UnocssPluginContext, UserConfig, UserConfigDefaults } from '@unocss/core'
import type { DevframeDefinition } from 'devframe'
import type { InspectorChanges, ModuleUpdate } from '../types'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineDevframe } from 'devframe'
import { glob } from 'tinyglobby'
import { createContext } from '#integration/context'
import { applyTransformers } from '#integration/transformers'
import { version } from '../package.json'
import { createRpcFunctions, INSPECTOR_RPC_SCOPE } from './rpc'

const _dirname = typeof __dirname !== 'undefined'
  ? __dirname
  : dirname(fileURLToPath(import.meta.url))

/**
 * Locate the built inspector SPA. Prefers the path relative to this module,
 * with a fallback through the consuming project's `node_modules` for
 * bundlers that rewrite `import.meta.url` (e.g. Next.js/Turbopack).
 */
function resolveClientDist(): string {
  const local = resolve(_dirname, '../dist/client')
  if (existsSync(local))
    return local
  try {
    const require = createRequire(join(process.cwd(), '_resolve.js'))
    return join(dirname(require.resolve('@unocss/inspector/package.json')), 'dist/client')
  }
  catch {
    return local
  }
}

/**
 * Resolve the shipped inspector favicon as an inline SVG data URL so the
 * DevTools dock icon never triggers external HTTP requests or leaks Referer
 * headers, and works under any mount base path.
 */
function resolveInspectorIcon(clientDist: string): string {
  for (const candidate of [
    join(clientDist, 'favicon.svg'),
    resolve(_dirname, '../public/favicon.svg'),
  ]) {
    if (existsSync(candidate)) {
      const svg = readFileSync(candidate, 'utf-8').trim()
      return `data:image/svg+xml,${encodeURIComponent(svg)}`
    }
  }
  return '/__unocss/favicon.svg'
}

export interface UnocssInspectorDevframe {
  /**
   * The devframe definition — mountable by any devframe host
   * (Vite, Vite DevTools, Next.js, standalone, static build).
   */
  definition: DevframeDefinition
  /**
   * Signal that a module hot-updated, so connected inspectors refresh.
   */
  notifyModuleUpdated: (update: ModuleUpdate) => void
  /**
   * Signal that the UnoCSS config reloaded.
   */
  notifyConfigChanged: () => void
  /**
   * Signal that generated CSS was invalidated (new tokens extracted).
   */
  notifyInvalidated: () => void
}

/**
 * Create the UnoCSS inspector as a devframe, bound to an existing UnoCSS
 * plugin context. The same definition can be mounted by multiple hosts at
 * once (e.g. a standalone mount and a Vite DevTools dock).
 *
 * Change signals ride a devframe shared state (`changes`) rather than custom
 * broadcasts: every host holds one, mutating it bumps a revision the client
 * watches, and a reconnecting client gets the latest snapshot for free.
 */
export function createInspectorDevframe(ctx: UnocssPluginContext): UnocssInspectorDevframe {
  // Structural view of the bits of devframe's `SharedState` we use (the type
  // isn't re-exported from the package root)
  const changeStates = new Set<{ mutate: (fn: (state: InspectorChanges) => void) => void }>()

  function bump(module: string) {
    for (const state of changeStates) {
      state.mutate((s) => {
        s.revision++
        s.module = module
      })
    }
  }

  const clientAssets = resolveClientDist()

  const definition = defineDevframe({
    id: 'unocss',
    name: 'UnoCSS',
    version,
    packageName: '@unocss/inspector',
    importMetaUrl: import.meta.url,
    homepage: 'https://unocss.dev',
    description: 'Inspect the generated CSS, matched utilities and modules of UnoCSS',
    icon: resolveInspectorIcon(clientAssets),
    basePath: '/__unocss/',
    clientAssets,
    async setup(host) {
      const scoped = host.scope(INSPECTOR_RPC_SCOPE)
      for (const fn of createRpcFunctions(ctx))
        scoped.rpc.register(fn as any)
      const state = await scoped.rpc.sharedState('changes', {
        initialValue: { revision: 0, module: '' } satisfies InspectorChanges,
      })
      changeStates.add(state)
    },
  })

  return {
    definition,
    notifyModuleUpdated: update => bump(update.path),
    notifyConfigChanged: () => bump(''),
    notifyInvalidated: () => bump(''),
  }
}

export interface StandaloneInspectorOptions {
  /**
   * Project root to scan.
   *
   * @default process.cwd()
   */
  root?: string
  /**
   * UnoCSS config or path to the config file. When omitted, the config is
   * auto-loaded from the root.
   */
  config?: UserConfig | string
  /**
   * Config defaults passed to the context.
   */
  defaults?: UserConfigDefaults
  /**
   * Glob patterns of files to extract utilities from, relative to the root.
   * Defaults to common source files, excluding `node_modules` and build
   * output.
   */
  patterns?: string[]
}

const DEFAULT_PATTERNS = [
  '**/*.{html,vue,svelte,astro,jsx,tsx,js,ts,mdx,md,marko,pug,elm,php,phtml}',
  '!**/node_modules/**',
  '!**/dist/**',
  '!**/.next/**',
  '!**/.nuxt/**',
  '!**/.output/**',
]

/**
 * Create the inspector devframe for hosts without a bundler-integrated
 * UnoCSS context (e.g. a Next.js app using `@unocss/postcss`): builds a
 * standalone context and populates it by scanning the project files once
 * at startup.
 */
export async function createStandaloneInspectorDevframe(options: StandaloneInspectorOptions = {}): Promise<UnocssInspectorDevframe> {
  const {
    root = process.cwd(),
    config,
    defaults = {},
    patterns = DEFAULT_PATTERNS,
  } = options

  const ctx = createContext(config, defaults)
  await ctx.updateRoot(root)
  await ctx.ready

  const files = await glob(patterns, { cwd: root, absolute: true })
  await Promise.all(files.map(async (file) => {
    try {
      const code = readFileSync(file, 'utf-8')
      // Same order as the bundler hosts: tokens are extracted after the `pre`
      // transformers (e.g. variant groups), the later ones run for their side
      // effects on the context
      const preTransform = await applyTransformers(ctx, code, file, 'pre')
      const defaultTransform = await applyTransformers(ctx, preTransform?.code || code, file)
      await applyTransformers(ctx, defaultTransform?.code || preTransform?.code || code, file, 'post')
      await ctx.extract(preTransform?.code || code, file)
    }
    catch {}
  }))
  await ctx.flushTasks()

  return createInspectorDevframe(ctx)
}
