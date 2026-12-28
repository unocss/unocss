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

const guard: Plugin = { name: 'vite-plugin-sveltekit-guard' }
const storybookPlugin: Plugin = { name: 'storybook:sveltekit-overrides' }

// SvelteKit 2 adds `vite-plugin-sveltekit-compile` in every mode, SvelteKit 3 only when building
function sveltekit2App(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
    guard,
    { name: 'vite-plugin-sveltekit-compile' },
  ]
}
function sveltekit3App(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
    guard,
    { name: 'vite-plugin-sveltekit-compile', apply: 'build' } as Plugin,
  ]
}
// Storybook's SvelteKit preset removes `vite-plugin-sveltekit-compile`, newer versions also remove `vite-plugin-sveltekit-guard`
function storybook(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
    storybookPlugin,
  ]
}
function legacyStorybook(report: string[]) {
  return [
    fakeHookCheck('vite-plugin-sveltekit-setup', report),
    guard,
    storybookPlugin,
  ]
}
function plainVite(report: string[]) {
  return [
    fakeHookCheck('some-other-plugin', report),
  ]
}

async function collectHtmlHookPlugins(unoPlugins: Plugin[], extraPlugins: (report: string[]) => Plugin[], command: 'serve' | 'build' = 'serve') {
  const report: string[] = []
  await resolveConfig({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      unoPlugins,
      extraPlugins(report),
    ],
  }, command)
  return report.filter(name => name.startsWith('unocss:'))
}

const createPlugins = () => UnoCSS({ configFile: false, presets: [] })
function keptHooks(command: 'serve' | 'build' = 'serve') {
  return expect.arrayContaining([
    command === 'serve'
      ? 'unocss:global'
      : 'unocss:global:build:scan',
    'unocss:transformers:default',
  ])
}

describe('vite plugin with SvelteKit', () => {
  describe.each(['serve', 'build'] as const)('%s', (command) => {
    it('drops transformIndexHtml hooks before SvelteKit 2 checks them', async () => {
      expect(await collectHtmlHookPlugins(createPlugins(), sveltekit2App, command)).toEqual([])
    })

    it('drops transformIndexHtml hooks before SvelteKit 3 checks them', async () => {
      expect(await collectHtmlHookPlugins(createPlugins(), sveltekit3App, command)).toEqual([])
    })

    it('keeps transformIndexHtml hooks for Storybook, which serves its iframe through them', async () => {
      expect(await collectHtmlHookPlugins(createPlugins(), storybook, command)).toEqual(keptHooks(command))
    })

    it('keeps transformIndexHtml hooks for Storybook versions that keep the guard plugin', async () => {
      expect(await collectHtmlHookPlugins(createPlugins(), legacyStorybook, command)).toEqual(keptHooks(command))
    })
  })

  it('keeps transformIndexHtml hooks without SvelteKit', async () => {
    expect(await collectHtmlHookPlugins(createPlugins(), plainVite)).toEqual(keptHooks())
  })

  it('restores transformIndexHtml hooks when the same plugins are reused without SvelteKit', async () => {
    const plugins = createPlugins()
    expect(await collectHtmlHookPlugins(plugins, sveltekit3App)).toEqual([])
    expect(await collectHtmlHookPlugins(plugins, plainVite)).toEqual(keptHooks())
  })
})
