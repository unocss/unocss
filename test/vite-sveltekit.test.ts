import type { Plugin } from 'vite'
import UnoCSS from '@unocss/vite'
import { resolveConfig } from 'vite'
import { describe, expect, it } from 'vitest'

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
function storybook(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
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

const createPlugins = () => UnoCSS({ configFile: false, presets: [] })
const keptHooks = expect.arrayContaining(['unocss:global', 'unocss:transformers:default'])

describe('vite plugin with SvelteKit', () => {
  it('drops transformIndexHtml hooks before SvelteKit checks them', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), sveltekitApp)).toEqual([])
  })

  it('keeps transformIndexHtml hooks without SvelteKit', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), plainVite)).toEqual(keptHooks)
  })

  it('keeps transformIndexHtml hooks for Storybook, which serves its iframe through them', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), storybook)).toEqual(keptHooks)
  })

  it('restores transformIndexHtml hooks when the same plugins are reused without SvelteKit', async () => {
    const plugins = createPlugins()
    expect(await collectHtmlHookPlugins(plugins, sveltekitApp)).toEqual([])
    expect(await collectHtmlHookPlugins(plugins, plainVite)).toEqual(keptHooks)
  })
})
