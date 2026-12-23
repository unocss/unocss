import type { Rollup } from 'vite'
import { Buffer } from 'node:buffer'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mergeConfigs } from '@unocss/core'
import presetWebFonts from '@unocss/preset-web-fonts'
import { createLocalFontProcessor } from '@unocss/preset-web-fonts/local'
import presetWind3 from '@unocss/preset-wind3'
import UnoCSS from '@unocss/vite'
import { build, createServer } from 'vite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('vite filesystem content', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'unocss-content-'))
    await writeFile(join(root, 'entry.js'), 'import "virtual:uno.css"')
    await writeFile(join(root, 'slides.md'), '<div class="flex justify-between text-red-500 p-8"></div>')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('extracts filesystem content after merging configs without pipeline filters', async () => {
    const result = await build({
      root,
      configFile: false,
      publicDir: false,
      logLevel: 'silent',
      plugins: [
        UnoCSS(mergeConfigs([
          {
            configFile: false,
            presets: [
              presetWind3(),
            ],
          },
          {
            content: {
              filesystem: ['slides.md'],
            },
          },
        ])),
      ],
      build: {
        write: false,
        minify: false,
        cssMinify: false,
        rollupOptions: {
          input: join(root, 'entry.js'),
        },
      },
    }) as Rollup.RollupOutput

    const css = result.output
      .filter((asset): asset is Rollup.OutputAsset => asset.type === 'asset' && asset.fileName.endsWith('.css'))
      .map(asset => Buffer.from(asset.source).toString())
      .join('\n')

    expect(css).toContain('.flex')
    expect(css).toContain('display:flex')
    expect(css).toContain('.justify-between')
    expect(css).toContain('justify-content:space-between')
    expect(css).toContain('.text-red-500')
    expect(css).toContain('.p-8')
  })

  it('ignores node_modules unless a filesystem glob explicitly includes it', async () => {
    await mkdir(join(root, 'node_modules/@foo/lib/src'), { recursive: true })
    await mkdir(join(root, 'node_modules/@bar/lib/src'), { recursive: true })
    await writeFile(
      join(root, 'node_modules/@foo/lib/src/Card.vue'),
      '<template><div class="bg-green-500">card</div></template>',
    )
    await writeFile(
      join(root, 'node_modules/@bar/lib/src/Button.vue'),
      '<template><button class="bg-blue-500">button</button></template>',
    )

    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root)

    async function buildCss(filesystem: string[]) {
      const result = await build({
        root,
        configFile: false,
        publicDir: false,
        logLevel: 'silent',
        plugins: [
          UnoCSS({
            configFile: false,
            presets: [
              presetWind3(),
            ],
            content: { filesystem },
          }),
        ],
        build: {
          write: false,
          minify: false,
          cssMinify: false,
          rollupOptions: {
            input: join(root, 'entry.js'),
          },
        },
      }) as Rollup.RollupOutput

      return result.output
        .filter((asset): asset is Rollup.OutputAsset => asset.type === 'asset' && asset.fileName.endsWith('.css'))
        .map(asset => Buffer.from(asset.source).toString())
        .join('\n')
    }

    try {
      const defaultCss = await buildCss(['**/*.vue'])
      expect(defaultCss).not.toContain('.bg-green-500')
      expect(defaultCss).not.toContain('.bg-blue-500')

      const explicitCss = await buildCss(['**/*.vue', 'node_modules/@foo/lib/**/*.vue'])
      expect(explicitCss).toContain('.bg-green-500')
      expect(explicitCss).not.toContain('.bg-blue-500')
    }
    finally {
      cwd.mockRestore()
    }
  })

  it('copies fonts downloaded during the build to the output directory', async () => {
    const publicDir = join(root, 'public')
    const outDir = join(root, 'dist')
    await mkdir(publicDir, { recursive: true })

    await build({
      root,
      configFile: false,
      publicDir,
      logLevel: 'silent',
      plugins: [
        UnoCSS(mergeConfigs([
          {
            configFile: false,
            presets: [
              presetWind3(),
              presetWebFonts({
                provider: 'bunny',
                fonts: { sans: 'Inter' },
                customFetch: async () => [
                  '@font-face{',
                  'font-family:Inter;',
                  'font-style:normal;',
                  'font-weight:400;',
                  'src:url(https://fonts.bunny.net/inter/files/inter-latin-400-normal.woff2) format("woff2");',
                  '}',
                ].join(''),
                processors: createLocalFontProcessor({
                  cwd: root,
                  fetch: (async () => ({
                    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
                  })) as any,
                }),
              }),
            ],
          },
          {
            content: {
              filesystem: ['slides.md'],
            },
          },
        ])),
      ],
      build: {
        rollupOptions: {
          input: join(root, 'entry.js'),
        },
        outDir,
      },
    })

    const fonts = await readdir(join(outDir, 'assets/fonts')).catch(() => [] as string[])
    expect(fonts.some(name => name.endsWith('.woff2'))).toBe(true)
  })

  it('closes the content watcher when the dev server closes', async () => {
    const countWatchers = () =>
      process.getActiveResourcesInfo().filter(name => name === 'FSWatcher' || name === 'FSEventWrap').length

    const server = await createServer({
      root,
      configFile: false,
      publicDir: false,
      logLevel: 'silent',
      plugins: [
        UnoCSS({
          configFile: false,
          presets: [
            presetWind3(),
          ],
          content: {
            filesystem: ['slides.md'],
          },
        }),
      ],
      server: { middlewareMode: true },
    })

    try {
      await server.transformRequest('/entry.js')
      await vi.waitFor(() => expect(countWatchers()).toBeGreaterThan(0))
    }
    finally {
      await server.close()
    }

    await vi.waitFor(() => expect(countWatchers()).toBe(0))
  })
})
