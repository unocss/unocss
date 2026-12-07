import type { Plugin } from 'vite'

// SvelteKit always adds this plugin to an app, while Storybook's SvelteKit preset removes it
// and keeps `vite-plugin-sveltekit-setup`, then serves its own `iframe.html` through `transformIndexHtml`
const SVELTEKIT_COMPILE_PLUGIN = 'vite-plugin-sveltekit-compile'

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
        const isSvelteKitApp = config.plugins.some(p => p.name === SVELTEKIT_COMPILE_PLUGIN)
        for (const [plugin, hook] of hooks) {
          if (isSvelteKitApp)
            delete plugin.transformIndexHtml
          else
            plugin.transformIndexHtml = hook
        }
      },
    },
  }
}
