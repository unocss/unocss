import type { Plugin } from 'vite'

// SvelteKit 2 adds this plugin in every mode, SvelteKit 3 only when building (`apply: 'build'`)
const SVELTEKIT_COMPILE_PLUGIN = 'vite-plugin-sveltekit-compile'
// SvelteKit adds this plugin in every mode, so it also marks a SvelteKit 3 app in dev
const SVELTEKIT_GUARD_PLUGIN = 'vite-plugin-sveltekit-guard'

/**
 * Storybook's SvelteKit preset keeps `vite-plugin-sveltekit-setup`, serves its own `iframe.html`
 * through `transformIndexHtml` and removes `vite-plugin-sveltekit-compile`. Older versions
 * keep `vite-plugin-sveltekit-guard`, so its plugins (which have `storybook` in their names, the same check
 * SvelteKit itself uses) rule out the guard plugin as a marker.
 */
function isSvelteKitApp(plugins: readonly Plugin[]) {
  const names = plugins.map(p => p.name ?? '')
  if (names.includes(SVELTEKIT_COMPILE_PLUGIN))
    return true
  return names.includes(SVELTEKIT_GUARD_PLUGIN) && !names.some(name => name.includes('storybook'))
}

/**
 * SvelteKit renders HTML from `src/app.html` itself, so Vite's `transformIndexHtml`
 * hook never runs there, and SvelteKit warns about every plugin that defines it.
 * Drop the hook from UnoCSS plugins when a SvelteKit app is built or served. This runs as a `pre`
 * `configResolved` hook so it happens before SvelteKit's own check.
 *
 * The hooks are restored for every config without SvelteKit, so plugin instances reused
 * across several `resolveConfig` calls keep them where they are needed.
 */
export function SvelteKitCompatPlugin(plugins: (Plugin | undefined)[]): Plugin {
  const hooks = new Map<Plugin, Plugin['transformIndexHtml']>()
  for (const plugin of plugins) {
    if (plugin?.transformIndexHtml)
      hooks.set(plugin, plugin.transformIndexHtml)
  }

  return {
    name: 'unocss:sveltekit-compat',
    configResolved: {
      order: 'pre',
      handler(config) {
        const isApp = isSvelteKitApp(config.plugins)
        for (const [plugin, hook] of hooks) {
          if (isApp)
            delete plugin.transformIndexHtml
          else
            plugin.transformIndexHtml = hook
        }
      },
    },
  }
}
