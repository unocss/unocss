import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import presetWind3 from '@unocss/preset-wind3'
import presetWind4 from '@unocss/preset-wind4'
import transformerDirectives from '@unocss/transformer-directives'
import UnoCSS from '@unocss/vite'
import Vue from '@vitejs/plugin-vue'
import { glob } from 'tinyglobby'
import { build } from 'vite'
import { describe, expect, it } from 'vitest'

async function getGlobContent(cwd: string, pattern: string) {
  return await glob([pattern], { cwd, absolute: true, expandDirectories: false })
    .then(r => Promise.all(r.map(f => readFile(f, 'utf8'))))
    .then(r => r.join('\n'))
}

describe('vue-scoped fixtures', () => {
  const root = resolve(import.meta.dirname, 'fixtures/vite-vue-scoped')

  // https://github.com/unocss/unocss/issues/4825
  it('vite vue-scoped', async () => {
    await rm(join(root, 'dist'), { recursive: true, force: true })
    await build({ root, logLevel: 'warn' })

    const css = await getGlobContent(root, 'dist/**/*.css')
    // utilities are scoped to the component
    expect(css).contains('.text-red[data-v-')
    expect(css).contains('.text-blue-500[data-v-')
    // preflight layers are global, so CSS variables can be resolved
    expect(css).contains('--colors-red-DEFAULT')
    expect(css).contains('--colors-blue-500')
    expect(css).contains(':root')
    expect(css).not.contains(':root[data-v-')
    expect(css).not.contains('*[data-v-')

    // by default the generated CSS is injected after the SFC's own styles
    const brandIndex = css.indexOf('.brand[data-v-')
    const blueIndex = css.indexOf('.text-blue-500[data-v-')
    expect(brandIndex).toBeGreaterThan(-1)
    expect(blueIndex).toBeGreaterThan(-1)
    expect(brandIndex).toBeLessThan(blueIndex)
  })

  // The vue-scoped mode shares `createPipelineFilter()` and resolves patterns
  // against the Vite root as well as `process.cwd()`.
  it('applies pipeline string patterns against the Vite root', async () => {
    await rm(join(root, 'dist-pipeline'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          presets: [
            presetWind4(),
          ],
          content: {
            pipeline: {
              include: ['src/**/*.vue'],
              exclude: ['src/Child.vue'],
            },
          },
        }),
      ],
      build: {
        outDir: 'dist-pipeline',
        emptyOutDir: true,
        minify: false,
      },
    })

    const css = await getGlobContent(root, 'dist-pipeline/**/*.css')
    // `src/**` only matches when resolved against the Vite root.
    expect(css).contains('.p-4[data-v-')
    // The explicit exclude filters the second SFC out.
    expect(css).not.contains('.text-blue-500[data-v-')
  })

  it('vite vue-scoped layer order', async () => {
    await rm(join(root, 'dist-layers'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          outputToCssLayers: true,
          presets: [
            presetWind4(),
          ],
        }),
      ],
      build: {
        outDir: 'dist-layers',
        emptyOutDir: true,
        minify: false,
      },
    })

    const css = await getGlobContent(root, 'dist-layers/**/*.css')
    const layerOrder = /@layer ([^;]+);/.exec(css)?.[1].split(/,\s*/) ?? []
    const order = (name: string) => layerOrder.indexOf(name)
    expect(order('properties')).toBeGreaterThan(-1)
    expect(order('theme')).toBeGreaterThan(-1)
    expect(order('base')).toBeGreaterThan(-1)
    expect(order('shortcuts')).toBeGreaterThan(-1)
    expect(order('default')).toBeGreaterThan(-1)
    expect(order('properties')).toBeLessThan(order('theme'))
    expect(order('theme')).toBeLessThan(order('base'))
    expect(order('base')).toBeLessThan(order('default'))
    expect(order('shortcuts')).toBeLessThan(order('default'))
  })

  // https://github.com/unocss/unocss/pull/4829#pullrequestreview-5603504498
  it('vite vue-scoped without preflights', async () => {
    await rm(join(root, 'dist-no-preflights'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          presets: [],
          rules: [
            [
              'text-red',
              { color: 'red' },
            ],
          ],
        }),
      ],
      build: {
        outDir: 'dist-no-preflights',
        emptyOutDir: true,
      },
    })

    const css = await getGlobContent(root, 'dist-no-preflights/**/*.css')
    expect(css).contains('.text-red[data-v-')
    expect(css).not.contains('@layer')
  })

  it('vite vue-scoped dedupes preflight layers', async () => {
    await rm(join(root, 'dist-duplicate-layers'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          outputToCssLayers: true,
          presets: [],
          rules: [
            [
              'text-red',
              { color: 'red' },
            ],
          ],
          preflights: [
            {
              layer: 'theme',
              getCSS: () => ':root{--duplicate-a:1}',
            },
            {
              layer: 'theme',
              getCSS: () => ':root{--duplicate-b:1}',
            },
          ],
        }),
      ],
      build: {
        outDir: 'dist-duplicate-layers',
        emptyOutDir: true,
        minify: false,
      },
    })

    const css = await getGlobContent(root, 'dist-duplicate-layers/**/*.css')
    expect(css).contains('@layer theme')
    expect(css).contains('--duplicate-a')
    expect(css).contains('--duplicate-b')
    expect((css.match(/--duplicate-a/g) || []).length).toBe(1)
    expect((css.match(/--duplicate-b/g) || []).length).toBe(1)
  })

  it('vite vue-scoped styleOrder before', async () => {
    await rm(join(root, 'dist-order'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          vueScoped: { styleOrder: 'before' },
          presets: [
            presetWind4(),
          ],
        }),
      ],
      build: {
        outDir: 'dist-order',
        emptyOutDir: true,
      },
    })

    const css = await getGlobContent(root, 'dist-order/**/*.css')
    const brandIndex = css.indexOf('.brand[data-v-')
    const blueIndex = css.indexOf('.text-blue-500[data-v-')
    expect(brandIndex).toBeGreaterThan(-1)
    expect(blueIndex).toBeGreaterThan(-1)
    expect(blueIndex).toBeLessThan(brandIndex)
  })

  it('vite vue-scoped lib', async () => {
    await rm(join(root, 'dist-lib'), { recursive: true, force: true })
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      plugins: [
        Vue(),
        UnoCSS({
          mode: 'vue-scoped',
          presets: [
            presetWind4(),
          ],
        }),
      ],
      build: {
        lib: {
          entry: resolve(root, 'src/main.ts'),
          formats: ['es'],
          fileName: 'lib',
        },
        outDir: 'dist-lib',
        emptyOutDir: true,
      },
    })

    const css = await getGlobContent(root, 'dist-lib/**/*.css')
    expect(css).contains('.text-red[data-v-')
    expect(css).contains(':root')
    expect(css).contains('--colors-red-DEFAULT')
    expect(css).contains('--spacing')
    expect(css).not.contains(':root[data-v-')
    expect(css).not.contains('*[data-v-')
  })

  it('inherits include from @vitejs/plugin-vue for non-.vue SFCs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-vue-scoped-md-'))
    try {
      await writeFile(join(dir, 'index.html'), '<script type="module" src="/main.ts"></script>')
      await writeFile(join(dir, 'main.ts'), `import { createApp } from 'vue'\nimport Doc from './Doc.md'\ncreateApp(Doc).mount('#app')\n`)
      await writeFile(join(dir, 'Doc.md'), '<template><div class="text-green-500">md</div></template>')

      await build({
        root: dir,
        configFile: false,
        logLevel: 'warn',
        plugins: [
          Vue({
            include: [/\.vue$/, /\.md$/],
          }),
          UnoCSS({
            configFile: false,
            mode: 'vue-scoped',
            presets: [
              presetWind4(),
            ],
          }),
        ],
        build: {
          outDir: 'dist',
          emptyOutDir: true,
          minify: false,
          rollupOptions: {
            external: ['vue'],
          },
        },
      })

      const css = await getGlobContent(dir, 'dist/**/*.css')
      expect(css).contains('.text-green-500[data-v-')
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('ignores Vue sub-requests and Vite asset queries when @vitejs/plugin-vue uses an unanchored include regex', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-vue-scoped-subrequest-'))
    try {
      await writeFile(join(dir, 'index.html'), '<script type="module" src="/main.ts"></script>')
      await writeFile(join(dir, 'main.ts'), `import { createApp } from 'vue'\nimport App from './App.vue'\ncreateApp(App).mount('#app')\n`)
      const childRaw = `<template><div class="text-red">hello from child</div></template>`
      await writeFile(join(dir, 'Child.vue'), childRaw)
      await writeFile(join(dir, 'App.vue'), [
        '<script setup lang="ts">',
        'import raw from "./Child.vue?raw"',
        'import url from "./Child.vue?url"',
        'const label: string = \'hello\'',
        '</script>',
        '<template><div class="text-purple-500">{{ label }}</div><div>{{ raw }} {{ url }}</div></template>',
      ].join('\n'))

      await build({
        root: dir,
        configFile: false,
        logLevel: 'warn',
        plugins: [
          Vue({ include: /\.vue/ }),
          UnoCSS({
            configFile: false,
            mode: 'vue-scoped',
            presets: [
              presetWind4(),
            ],
          }),
        ],
        build: {
          outDir: 'dist',
          emptyOutDir: true,
          minify: false,
          rollupOptions: {
            external: ['vue'],
          },
          assetsInlineLimit: 0, // to test ?url import
        },
      })

      const css = await getGlobContent(dir, 'dist/**/*.css')
      expect(css).contains('.text-purple-500[data-v-')
      expect(css).not.contains('.text-red')

      const js = await getGlobContent(dir, 'dist/**/*.js')
      expect(js).contains(JSON.stringify(childRaw))
      expect(js).contains('assets/Child-')
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  // https://github.com/unocss/unocss/issues/5508
  it('does not emit scoped utilities for classes only used inside <style> @apply', async () => {
    const tmpRoot = await mkdtemp(join(tmpdir(), 'unocss-5508-scoped-'))
    try {
      await writeFile(join(tmpRoot, 'App.vue'), [
        '<template>',
        '  <div class="box text-red">hello</div>',
        '</template>',
        '<style scoped>',
        '.box {',
        '  @apply important:mt-4 ml-6;',
        '}',
        '</style>',
      ].join('\n'))
      await writeFile(join(tmpRoot, 'main.ts'), `import App from './App.vue'\nconsole.log(App)\n`)

      const result = await build({
        root: tmpRoot,
        configFile: false,
        logLevel: 'warn',
        plugins: [
          Vue(),
          UnoCSS({
            configFile: false,
            mode: 'vue-scoped',
            presets: [
              presetWind3(),
            ],
            transformers: [
              transformerDirectives(),
            ],
          }),
        ],
        build: {
          write: false,
          minify: true,
          rollupOptions: {
            input: join(tmpRoot, 'main.ts'),
            external: ['vue'],
          },
        },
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

      expect(css).toContain('.text-red[data-v-')
      expect(css).toMatch(/\.box\[data-v-[\w-]+\]\{margin-left:1\.5rem;margin-top:1rem!important\}/)
      expect(css).not.toContain('.important\\:mt-4')
      expect(css).not.toContain('.ml-6')
    }
    finally {
      await rm(tmpRoot, { recursive: true, force: true })
    }
  })
})
