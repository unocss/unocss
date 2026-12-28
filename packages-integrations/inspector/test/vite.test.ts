import type { Plugin, ViteDevServer } from 'vite'
import presetWind3 from '@unocss/preset-wind3'
import { createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { createContext } from '#integration/context'
import UnocssInspector from '../src'

// Mimics plugins such as `vite-plugin-html`, which answer every HTML request
// from an `enforce: 'pre'` plugin.
function catchAll(): Plugin {
  return {
    name: 'test:catch-all',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((_req, res) => {
        res.end('catch-all')
      })
    },
  }
}

describe('inspector vite middlewares', () => {
  let server: ViteDevServer | undefined

  afterEach(async () => {
    await server?.close()
    server = undefined
  })

  // https://github.com/unocss/unocss/issues/3669
  it('are not shadowed by a catch-all middleware of another plugin', async () => {
    const ctx = createContext({
      presets: [
        presetWind3(),
      ],
    })
    server = await createServer({
      root: import.meta.dirname,
      configFile: false,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { host: '127.0.0.1', port: 0, watch: null },
      plugins: [
        catchAll(),
        UnocssInspector(ctx),
      ],
    })
    await server.listen()
    const { port } = server.httpServer!.address() as { port: number }
    const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`, {
      headers: { accept: 'text/html' },
      redirect: 'manual',
    })

    const redirect = await get('/__unocss')
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('location')).toBe('/__unocss/')

    // Client and RPC endpoints
    expect(await (await get('/__unocss/')).text()).not.toBe('catch-all')
    expect(await (await get('/__unocss/__connection.json')).text()).not.toBe('catch-all')

    // Everything else is still left to the other plugin
    expect(await (await get('/about')).text()).toBe('catch-all')
  })
})
