import type { Plugin } from 'vite'
import { resolveConfig } from 'vite'
import { describe, expect, it } from 'vitest'
import UnocssSvelteScopedVite from '../src/vite'

// Mirrors SvelteKit's `transform_index_html_unsupported` check, which runs in the `configResolved` hook
// of `vite-plugin-sveltekit-setup`
function fakeHookCheck(name: string, report: string[]): Plugin {
  return {
    name,
    configResolved(config) {
      report.push(...config.plugins.filter(p => p.transformIndexHtml).map(p => p.name))
    },
  }
}

// A SvelteKit app has both plugins, Storybook's SvelteKit preset removes `vite-plugin-sveltekit-compile`
function sveltekitApp(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
    { name: 'vite-plugin-sveltekit-compile' },
  ]
}
function plainVite(report: string[]) {
  return [
    fakeHookCheck('some-other-plugin', report),
  ]
}

async function collectHtmlHookPlugins(unoPlugins: Plugin[], extraPlugins: (report: string[]) => Plugin[]) {
  const report: string[] = []
  await resolveConfig({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      unoPlugins,
      extraPlugins(report),
    ],
  }, 'serve')
  return report.filter(name => name.startsWith('unocss:'))
}

function createPlugins() {
  return UnocssSvelteScopedVite({
    onlyGlobal: true,
    configOrPath: { presets: [] },
  })
}
const keptHooks = expect.arrayContaining(['unocss:svelte-scoped:global-styles:dev', 'unocss:svelte-scoped:global-styles:outdated'])

describe('svelte-scoped vite plugin with SvelteKit', () => {
  it('drops transformIndexHtml before SvelteKit checks for it', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), sveltekitApp)).toEqual([])
  })

  it('keeps transformIndexHtml without SvelteKit', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), plainVite)).toEqual(keptHooks)
  })

  it('restores transformIndexHtml when the same plugins are reused without SvelteKit', async () => {
    const plugins = createPlugins()
    expect(await collectHtmlHookPlugins(plugins, sveltekitApp)).toEqual([])
    expect(await collectHtmlHookPlugins(plugins, plainVite)).toEqual(keptHooks)
  })
})
