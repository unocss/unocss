import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import presetWind3 from '@unocss/preset-wind3'
import transformerDirectives from '@unocss/transformer-directives'
import UnoCSS from '@unocss/vite'
import Vue from '@vitejs/plugin-vue'
import { glob } from 'tinyglobby'
import * as vite from 'vite'
import { describe, expect, it } from 'vitest'

const execFileAsync = promisify(execFile)
const isWindows = process.platform === 'win32'
const isRolldownVite = 'rolldownVersion' in vite
const { build, createBuilder } = vite

async function getGlobContent(cwd: string, pattern: string) {
  return await glob([pattern], { cwd, absolute: true, expandDirectories: false })
    .then(r => Promise.all(r.map(f => readFile(f, 'utf8'))))
    .then(r => r.join('\n'))
}

async function getHtmlCss(root: string, file: string) {
  const html = await readFile(join(root, file), 'utf-8')
  const hrefs = [
    ...html.matchAll(/<link[^>]+href="\/([^"]+\.css)"[^>]*>/g),
  ]
    .map(match => match[1])
  const styles = [
    ...html.matchAll(/<style[^>]*>(.*?)<\/style>/gs),
  ]
    .map(match => match[1])
  const linkedCss = await Promise.all(hrefs.map(href => readFile(join(root, href), 'utf-8')))
  return [
    ...styles,
    ...linkedCss,
  ].join('\n')
}

describe.concurrent('fixtures', () => {
  it('vite client', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
      build: {
        sourcemap: true,
      },
    })

    const css = await getGlobContent(root, 'dist/**/*.css')
    const js = await getGlobContent(root, 'dist/**/*.js')

    // basic
    expect(css).contains('.text-red')
    // transformer-variant-group
    expect(css).contains('.text-sm')
    // transformer-compile-class
    expect(css).contains('.uno-tacwqa')
    // transformer-directives
    expect(css).not.contains('@apply')
    expect(css).contains('gap:.25rem')

    // transformer-variant-group
    expect(js).contains('text-sm')
    // transformer-compile-class
    expect(js).contains('uno-tacwqa')

    // @unocss-skip magic comment
    // test extract
    expect(css).not.contains('.text-yellow')
    // test transform
    expect(css).contains('--at-apply')
    expect(css).not.contains('gap:.5rem')
    expect(css).not.contains('.text-teal')
  })

  it('vite dist-chunk', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-dist-chunk')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({ root, logLevel: 'warn' })

    // Assumes base '/' and a single generated stylesheet link per entry.
    const cssHref = (html: string) => /href="\/([^"]+\.css)"/.exec(html)?.[1]
    const aHtml = await readFile(join(root, 'dist/a.html'), 'utf-8')
    const bHtml = await readFile(join(root, 'dist/b.html'), 'utf-8')
    const aCss = await readFile(join(root, 'dist', cssHref(aHtml)!), 'utf-8')
    const bCss = await readFile(join(root, 'dist', cssHref(bHtml)!), 'utf-8')

    expect(aCss).contains('.text-red')
    expect(aCss).not.contains('.c-red')
    expect(bCss).contains('.c-red')
    expect(bCss).not.contains('.text-red')

    // `import 'uno.css'` (needed in dev) resolves on build without emitting an extra stylesheet, #3986
    expect(aHtml.match(/rel="stylesheet"/g)).toHaveLength(1)
    // classes from the html are injected into <head>, not after </html>
    expect(aHtml).toMatch(/<head>[\s\S]*<style>[\s\S]*\.font-bold[\s\S]*<\/style>[\s\S]*<\/head>/)
    expect(aHtml.trimEnd()).toMatch(/<\/html>$/)
  })

  // this test relies on old Astro version which requires old Vite version
  // ecosystem-ci uses the latest Vite version and this test fails
  it.skipIf(isWindows || process.env.ECOSYSTEM_CI)('astro dist-chunk', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/astro-dist-chunk')
    await rm(join(root, 'dist'), { recursive: true, force: true })

    const require = createRequire(join(root, 'package.json'))
    const astroCli = resolve(dirname(require.resolve('astro')), '../../astro.js')
    await execFileAsync(process.execPath, [astroCli, 'build', '--root', root], {
      cwd: root,
      env: {
        ...process.env,
        ASTRO_TELEMETRY_DISABLED: '1',
      },
    })

    const aCss = await getHtmlCss(root, 'dist/a.html')
    const bCss = await getHtmlCss(root, 'dist/b.html')

    expect(aCss).contains('box-sizing:border-box')
    expect(aCss).contains('.text-xl')
    expect(aCss).not.contains('.c-red')
    expect(bCss).contains('box-sizing:border-box')
    expect(bCss).contains('.c-red')
    expect(bCss).not.contains('.text-xl')
  })

  it.skipIf(isWindows || isRolldownVite)('vite legacy', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-legacy')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
    })

    const svgs = await glob(['dist/assets/uno-*.svg'], {
      cwd: root,
      absolute: true,
      expandDirectories: false,
    })
    expect(svgs).toHaveLength(1)

    const css = await getGlobContent(root, 'dist/**/index*.css')
    expect(css).contains('.text-red')
  }, 15000)

  it.skipIf(isWindows || isRolldownVite)('vite legacy renderModernChunks false', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-legacy-chunks')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
    })
    const css = await getGlobContent(root, 'dist/**/index*.js')
    expect(css).contains('.mb-\\\\[50px\\\\]')
  })

  it('vite lib', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-lib')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
      build: {
        sourcemap: true,
      },
    })

    const files = await glob(['dist/**/*.{umd,iife}.?(c)js'], {
      cwd: root,
      absolute: true,
      expandDirectories: false,
    })

    expect(files).toHaveLength(2)

    for (const path of files) {
      const code = await readFile(path, 'utf-8')
      // basic
      expect(code).contains('.text-red')
      // transformer-variant-group
      expect(code).contains('.text-sm')
      // transformer-compile-class
      expect(code).contains('.uno-tacwqa')
      // transformer-directives
      expect(code).not.contains('@apply')
      expect(code).not.contains('--at-apply')
      expect(code).contains('gap:.25rem')
      expect(code).contains('gap:.5rem')

      // transformer-variant-group
      expect(code).contains('text-sm')
      // transformer-compile-class
      expect(code).contains('uno-tacwqa')
    }
  }, 15000)

  it.skipIf(isWindows)('vite lib rollupOptions', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-lib-rollupoptions')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
    })

    const files = await glob(['dist/**/index.js'], {
      cwd: root,
      absolute: true,
      expandDirectories: false,
    })
    expect(files).toHaveLength(2)

    for (const path of files) {
      const code = await readFile(path, 'utf-8')
      // basic
      expect(code).contains('.text-red')
      // transformer-variant-group
      expect(code).contains('.text-sm')
      // transformer-compile-class
      expect(code).contains('.uno-tacwqa')
      // transformer-directives
      expect(code).not.contains('@apply')
      expect(code).not.contains('--at-apply')
      expect(code).contains('gap:.25rem')
      expect(code).contains('gap:.5rem')

      // transformer-variant-group
      expect(code).contains('text-sm')
      // transformer-compile-class
      expect(code).contains('uno-tacwqa')
    }
  })

  // https://github.com/unocss/unocss/issues/4884
  it('vite client virtual:uno.css?inline', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-inline')
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({
      root,
      logLevel: 'warn',
    })

    const js = await getGlobContent(root, 'dist/**/*.js')
    expect(js).contains('.text-red')
  })

  // https://github.com/unocss/unocss/issues/5323
  it.skipIf(isWindows)('vite environments with shared config build', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-environments')
    await rm(join(root, 'dist-client'), { recursive: true, force: true })
    await rm(join(root, 'dist-ssr'), { recursive: true, force: true })

    const builder = await createBuilder({ root, logLevel: 'warn' })
    await builder.buildApp()

    const css = await getGlobContent(root, 'dist-client/**/*.css')
    expect(css).contains('.text-red')
  })

  it('does not warn about the same UnoCSS entry in parallel Vite environments', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-environments')
    const input = resolve(root, 'src/main.ts')
    const warnings: string[] = []
    const logger = vite.createLogger('warn')
    logger.warn = (message) => {
      warnings.push(message)
    }

    const builder = await createBuilder({
      root,
      configFile: false,
      customLogger: logger,
      environments: {
        client: {
          build: {
            write: false,
            outDir: 'dist-parallel-client',
            rollupOptions: { input },
          },
        },
        ssr: {
          build: {
            write: false,
            outDir: 'dist-parallel-ssr',
            rollupOptions: { input },
          },
        },
      },
      plugins: [
        UnoCSS({
          configFile: false,
          presets: [
            presetWind3(),
          ],
        }),
      ],
    })
    const [client] = await Promise.all([
      builder.build(builder.environments.client),
      builder.build(builder.environments.ssr),
    ])

    expect(warnings.join('\n')).not.toContain('is being imported multiple times in different files')
    expect(client).toMatchObject({
      output: expect.arrayContaining([
        expect.objectContaining({
          fileName: expect.stringMatching(/\.css$/),
          source: expect.stringContaining('.text-red'),
        }),
      ]),
    })
  })

  // https://github.com/unocss/unocss/issues/5329
  it.skipIf(isWindows)('vite environments with per-environment configs', async () => {
    const root = resolve(import.meta.dirname, 'fixtures/vite-environments-isolated')
    await rm(join(root, 'dist-client'), { recursive: true, force: true })
    await rm(join(root, 'dist-ssr'), { recursive: true, force: true })

    // inline config, as frameworks like Astro pass it: without
    // `sharedConfigBuild`, the same UnoCSS plugin instance sees one
    // configResolved per environment, each with its own vite:css-post instance
    const builder = await createBuilder({
      root,
      configFile: false,
      logLevel: 'warn',
      environments: {
        client: {
          build: {
            outDir: 'dist-client',
          },
        },
        ssr: {
          build: {
            outDir: 'dist-ssr',
            ssr: true,
            rollupOptions: {
              input: 'src/entry-server.ts',
            },
          },
        },
      },
      builder: {
        async buildApp(builder) {
          // client first: its outDir must not resolve to another environment's
          // css-post instance, whose build never ran (#5329)
          await builder.build(builder.environments.client)
          await builder.build(builder.environments.ssr)
        },
      },
      plugins: [
        UnoCSS({
          configFile: false,
          presets: [
            presetWind3(),
          ],
        }),
      ],
    })
    await builder.buildApp()

    const css = await getGlobContent(root, 'dist-client/**/*.css')
    expect(css).contains('.text-red')
  })

  // https://github.com/unocss/unocss/issues/5508
  it('does not emit global utilities for classes only used inside Vue SFC <style> @apply', async () => {
    const root = await mkdtemp(join(tmpdir(), 'unocss-5508-'))
    try {
      await writeFile(join(root, 'index.html'), '<script type="module" src="/main.ts"></script>\n')
      await writeFile(join(root, 'ext.css'), '.ext { color: blue; }\n')
      await writeFile(join(root, 'App.vue'), [
        '<style scoped src="./ext.css" />',
        '<template>',
        '  <div class="box text-red">hello</div>',
        '</template>',
        '<style scoped>',
        '.box {',
        '  @apply important:mt-4 ml-6;',
        '}',
        '</style>',
      ].join('\n'))
      await writeFile(join(root, 'main.ts'), `import 'virtual:uno.css'\nimport App from './App.vue'\nconsole.log(App)\n`)

      for (const enforce of [undefined, 'pre'] as const) {
        const result = await build({
          root,
          configFile: false,
          logLevel: 'warn',
          build: {
            write: false,
            minify: true,
            rollupOptions: {
              external: ['vue'],
            },
          },
          plugins: [
            Vue(),
            UnoCSS({
              configFile: false,
              presets: [
                presetWind3(),
              ],
              transformers: [
                transformerDirectives({ enforce }),
              ],
            }),
          ],
        })
        const outputs = Array.isArray(result)
          ? result
          : [result]
        const css = outputs
          .flatMap(o => 'output' in o
            ? o.output
            : [])
          .filter((a): a is Extract<typeof a, { type: 'asset' }> => a.type === 'asset' && a.fileName.endsWith('.css'))
          .map(a => typeof a.source === 'string'
            ? a.source
            : new TextDecoder().decode(a.source))
          .join('\n')

        expect(css).toContain('.text-red')
        expect(css).toMatch(/\.box\[data-v-[\w-]+\]\{margin-left:1\.5rem;margin-top:1rem!important\}/)
        expect(css).not.toContain('.important\\:mt-4')
        expect(css).not.toContain('.ml-6')
      }
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('keeps extracting an SFC whose script mentions <style> before the real block', async () => {
    const root = await mkdtemp(join(tmpdir(), 'unocss-style-mention-'))
    try {
      await writeFile(join(root, 'index.html'), '<script type="module" src="/main.ts"></script>\n')
      await writeFile(join(root, 'App.vue'), [
        '<script setup lang="ts">',
        '// the corners are drawn in the <style> block below',
        'const cls = \'text-red\'',
        '</script>',
        '<template>',
        '  <div :class="cls" class="rounded-l-full">hello</div>',
        '</template>',
        '<style scoped>',
        '.box {',
        '  @apply ml-6;',
        '}',
        '</style>',
      ].join('\n'))
      await writeFile(join(root, 'main.ts'), `import 'virtual:uno.css'\nimport App from './App.vue'\nconsole.log(App)\n`)

      const result = await build({
        root,
        configFile: false,
        logLevel: 'warn',
        build: {
          write: false,
          minify: true,
          rollupOptions: {
            external: ['vue'],
          },
        },
        plugins: [
          Vue(),
          UnoCSS({
            configFile: false,
            presets: [presetWind3()],
            transformers: [transformerDirectives()],
          }),
        ],
      })
      const outputs = Array.isArray(result) ? result : [result]
      const css = outputs
        .flatMap(o => 'output' in o ? o.output : [])
        .filter((a): a is Extract<typeof a, { type: 'asset' }> => a.type === 'asset' && a.fileName.endsWith('.css'))
        .map(a => typeof a.source === 'string' ? a.source : new TextDecoder().decode(a.source))
        .join('\n')

      expect(css).toContain('.text-red')
      expect(css).toContain('.rounded-l-full')
      expect(css).not.toContain('.ml-6')
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
