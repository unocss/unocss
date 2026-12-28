import type { Compiler } from 'webpack'
import presetWind3 from '@unocss/preset-wind3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { unplugin } from '../src/unplugin'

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
    // Resolve the callback later so a test can close the watcher first.
    state.pending.push(() => onWatcher?.(watcher))
  },
}))

function createPlugin() {
  const options = unplugin({
    configFile: false,
    presets: [
      presetWind3(),
    ],
    content: {
      filesystem: ['slides.md'],
    },
    watch: true,
  }).raw({} as never, {} as never) as { webpack: (compiler: Compiler) => void }
  return options
}

function createCompiler() {
  const watchCloseCallbacks: (() => void)[] = []
  const compiler = {
    hooks: {
      beforeCompile: {
        tapPromise: vi.fn(),
      },
      compilation: {
        tap: vi.fn(),
      },
      watchClose: {
        tap: vi.fn((_name: string, callback: () => void) => {
          watchCloseCallbacks.push(callback)
        }),
      },
    },
  }
  return { compiler: compiler as unknown as Compiler, watchCloseCallbacks }
}

function resolveWatchers() {
  for (const fire of state.pending.splice(0))
    fire()
}

describe('webpack content watcher lifecycle', () => {
  beforeEach(() => {
    state.watchers.length = 0
    state.pending.length = 0
  })

  it('closes the content watcher when webpack stops watching', async () => {
    const plugin = createPlugin()
    const { compiler, watchCloseCallbacks } = createCompiler()

    plugin.webpack(compiler)
    resolveWatchers()
    expect(state.watchers).toHaveLength(1)

    for (const close of watchCloseCallbacks)
      close()

    expect(state.watchers[0].close).toHaveBeenCalledOnce()
  })

  it('closes a watcher that is created after webpack stopped watching', async () => {
    const plugin = createPlugin()
    const { compiler, watchCloseCallbacks } = createCompiler()

    plugin.webpack(compiler)
    for (const close of watchCloseCallbacks)
      close()

    // The async extractor setup only resolves now.
    resolveWatchers()

    expect(state.watchers).toHaveLength(1)
    expect(state.watchers[0].close).toHaveBeenCalledOnce()
  })
})
