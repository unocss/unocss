import type { Plugin, ResolvedConfig } from 'vite'
import presetWind3 from '@unocss/preset-wind3'
import UnoCSS from '@unocss/vite'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  watchers: [] as { close: ReturnType<typeof vi.fn> }[],
  pending: [] as (() => void)[],
}))

vi.mock('#integration/content', () => ({
  async setupContentExtractor(_ctx: unknown, _shouldWatch: boolean, onWatcher?: (watcher: unknown) => void) {
    const watcher = {
      close: vi.fn(),
    }
    state.watchers.push(watcher)
    // Resolve the callback later so a test can close the server first.
    state.pending.push(() => onWatcher?.(watcher))
  },
}))

function contentPlugin(): Plugin {
  const plugins = UnoCSS({
    configFile: false,
    presets: [
      presetWind3(),
    ],
    content: {
      filesystem: ['slides.md'],
    },
  }).flat() as Plugin[]
  const plugin = plugins.find(plugin => plugin.name === 'unocss:global:content')
  if (!plugin) {
    throw new Error('unocss:global:content plugin not found')
  }
  ;(plugin.configResolved as (config: ResolvedConfig) => void)({
    mode: 'development',
    command: 'serve',
    root: process.cwd(),
  } as ResolvedConfig)
  return plugin
}

async function start(plugin: Plugin) {
  await (plugin.buildStart as () => void).call({})
}

async function close(plugin: Plugin) {
  await (plugin.closeBundle as () => Promise<void>).call({})
}

function resolveWatchers() {
  for (const fire of state.pending.splice(0))
    fire()
}

describe('unocss:global:content watcher lifecycle', () => {
  beforeEach(() => {
    state.watchers.length = 0
    state.pending.length = 0
  })

  it('closes a watcher that is created after the server has closed', async () => {
    const plugin = contentPlugin()

    await start(plugin)
    await close(plugin)

    // The async extractor setup only resolves now.
    resolveWatchers()

    expect(state.watchers).toHaveLength(1)
    expect(state.watchers[0].close).toHaveBeenCalledOnce()
  })

  it('closes every watcher when buildStart runs more than once', async () => {
    const plugin = contentPlugin()

    await start(plugin)
    resolveWatchers()
    await start(plugin)
    resolveWatchers()

    await close(plugin)

    expect(state.watchers).toHaveLength(2)
    for (const watcher of state.watchers)
      expect(watcher.close).toHaveBeenCalledOnce()
  })
})
