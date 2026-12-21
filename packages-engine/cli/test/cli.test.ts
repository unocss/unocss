import { existsSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { resolve } from 'pathe'
import { x } from 'tinyexec'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getWatcher } from '../src/watcher'
import { cli, getTestDir, outputFile, readFile, runAsyncChildProcess, runCli, sleep, tempDir } from './utils'

beforeAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

afterAll(async () => {
  (await getWatcher()).close()
  await rm(tempDir, { recursive: true, force: true })
})

describe('cli', () => {
  it('builds uno.css', async () => {
    const { output } = await runCli({
      'views/index.html': '<div class="p-4 max-w-screen-md"></div>',
    })

    expect(output).toMatchSnapshot()
  })

  it('builds scan and transform *.css', async () => {
    const { output } = await runCli({
      'views/style.css': `body {
  color: white;
  @apply bg-red dark:bg-blue;
}`.trim(),
      'views/main.css': `
  .btn {
    @apply p-2 bg-red;
  }
`.trim(),
    })

    expect(output).toMatchSnapshot()
  })

  it('use default preset via cli option', async () => {
    const { output } = await runCli({
      'views/index.html': `<div class="bg-blue"></div>`,
      'views/index.css': `.btn { @apply p-2 bg-red; }`,
    }, {
      args: ['--preset', 'wind4'],
    })

    expect(output).toMatchSnapshot()
  })

  it('supports unocss.config.js', async () => {
    const { output } = await runCli({
      'views/index.html': '<div class="box"></div>',
      'unocss.config.js': `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    shortcuts: [{ box: 'max-w-7xl mx-auto bg-gray-100 rounded-md shadow-sm p-4' }]
  })
      `.trim(),
    })

    expect(output).toMatchSnapshot()
  })

  it('supports variantGroup transformer', async () => {
    const { output, transform } = await runCli({
      'views/index.html': '<div class="p-4 border-(~ solid red)"></div>',
      'unocss.config.js': `
  import { defineConfig, presetWind3, transformerVariantGroup } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    transformers: [transformerVariantGroup()]
  })
      `.trim(),
    }, {
      args: ['--rewrite'],
      transformFile: 'views/index.html',
    })
    expect(output).toMatchSnapshot()
    expect(transform).toMatchSnapshot()
  })

  it('supports directives transformer', async () => {
    const { output, transform } = await runCli({
      'views/index.css': '.btn-center{@apply text-center my-0 font-medium;}',
      'unocss.config.js': `
  import { defineConfig, presetWind3, transformerDirectives } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    transformers: [transformerDirectives()]
  })
      `.trim(),
    }, { transformFile: 'views/index.css' })
    expect(output).toMatchSnapshot()
    expect(transform).toMatchSnapshot()
  })

  it('applies pre, default, and post transformers', async () => {
    const { output, transform } = await runCli({
      'views/index.html': '<div></div>',
      'unocss.config.js': `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    transformers: [
      {
        name: 'pre',
        enforce: 'pre',
        transform(code) {
          code.prepend('<div class="bg-red"></div>')
        },
      },
      {
        name: 'default',
        transform(code) {
          code.append('<div class="bg-blue"></div>')
        },
      },
      {
        name: 'post',
        enforce: 'post',
        transform(code) {
          code.append('<div class="p-4"></div>')
        },
      },
    ],
  })
      `.trim(),
    }, {
      args: ['--rewrite'],
      transformFile: 'views/index.html',
    })

    expect(output).toContain('.bg-red')
    expect(output).toContain('.bg-blue')
    expect(output).toContain('.p-4')
    expect(transform).toBe('<div class="bg-red"></div><div></div><div class="bg-blue"></div><div class="p-4"></div>')
  })

  it('rejects the build when a transformer rejects', async () => {
    await expect(runCli({
      'views/index.html': '<div class="bg-red"></div>',
      'unocss.config.js': `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    transformers: [{
      name: 'rejecting-transformer',
      async transform() {
        throw new Error('intentional transformer failure')
      },
    }],
  })
      `.trim(),
    })).rejects.toThrow('intentional transformer failure')
  })

  it('supports unocss.config.js cli options', async () => {
    const testDir = getTestDir()
    const outFiles = ['./uno1.css', './test/uno2.css']
    const files = [
      {
        path: 'views/index1.html',
        content: '<div class="bg-blue"></div>',
      },
      {
        path: 'views/index2.html',
        content: '<div class="bg-red"></div>',
      },
      {
        path: 'unocss.config.js',
        content: `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    cli: {
      entry: [
        {
          patterns: ['views/index1.html'],
          outFile: '${outFiles[0]}',
        },
        {
          patterns: ['views/index2.html'],
          outFile: '${outFiles[1]}',
        },
      ],
    },
    presets: [presetWind3()],
  })
            `.trim(),
      },
    ]
    await Promise.all(files.map(({ path, content }) => outputFile(resolve(testDir, path), content)))
    await runAsyncChildProcess(testDir, '', '')

    while (true) {
      await sleep(50)
      const allExist = outFiles.every(file => existsSync(resolve(testDir, file)))
      if (allExist)
        break
    }

    const [output1, output2] = await Promise.all(outFiles.map(async file => readFile(testDir, resolve(testDir, file))))

    expect(output1).toContain('.bg-blue')
    expect(output2).toContain('.bg-red')
  })

  it('should correctly deduplicate files of different types containing @media', async () => {
    const { output, transform } = await runCli(
      {
        'views/index1.html': '<div class="lg:p-8"></div>',
        'views/index2.html': '<div class="md:p-4"></div>',
        'views/index3.html': '<div class="box"></div>',
        'views/index.css': '.box { @apply pd-6 sm:p-2; }',
        'unocss.config.js': `
            import { defineConfig, presetWind3, transformerDirectives } from 'unocss'
            export default defineConfig({
              presets: [presetWind3()],
              transformers: [transformerDirectives()]
            })
          `.trim(),
      },
      {
        transformFile: 'views/index.css',
        args: ['--rewrite'],
      },
    )

    expect(output).toMatchSnapshot()
    expect(transform).toMatchSnapshot()
  })

  it('@unocss-skip uno.css', async () => {
    const { output } = await runCli({
      'views/index.html': `
      <div class="p-4"></div>
    // @unocss-skip-start
      <div class="bg-red text-white"></div>
    // @unocss-skip-end
      <div className="w-10"></div>
  `,
    })

    expect(output).toContain('.p-4')
    expect(output).toContain('.w-10')
    expect(output).not.toContain('.bg-red')
    expect(output).not.toContain('.text-white')
  })

  it('keeps cli logs off stdout when writing generated css to stdout', async () => {
    const testDir = getTestDir()
    await outputFile(resolve(testDir, 'views/index.html'), '<div class="bg-black"></div>', 'utf8')

    const { stdout, stderr } = await x(
      'pnpm',
      [
        'exec',
        'tsx',
        cli,
        resolve(testDir, 'views/index.html'),
        '--stdout',
        '--preset',
        'wind4',
        '--preflights',
        'false',
      ],
      {
        throwOnError: true,
        nodeOptions: {
          env: {
            NODE_ENV: 'development',
            TEST: 'false',
            VITEST: 'false',
          },
        },
      },
    )

    expect(stdout).toContain('.bg-black')
    expect(stdout).not.toContain('UnoCSS v')
    expect(stdout).not.toContain('UnoCSS for production')
    expect(stderr).toContain('UnoCSS v')
    expect(stderr).toContain('UnoCSS for production')
  })
})

describe.skipIf(process.version.startsWith('v20'))('cli watch mode', () => {
  it('uno.css exclude initialized class after changing file', async () => {
    const { output, testDir } = await runCli({
      'views/index.html': '<div class="bg-blue"></div>',
    }, {
      args: ['-w'],
    })

    expect(output).toContain('.bg-blue')

    const changedContent = '<div class="bg-red"></div>'
    const absolutePathOfFile = resolve(testDir!, 'views/index.html')
    await outputFile(absolutePathOfFile, changedContent)

    // polling until update

    while (true) {
      await sleep(100)
      const output = await readFile(testDir!)
      if (output.includes('.bg-red')) {
        expect(output).toContain('.bg-red')
        break
      }
    }

    (await getWatcher()).close()
  })

  it('picks up files added after startup', async () => {
    const { output, testDir } = await runCli({
      'views/index.html': '<div class="bg-blue"></div>',
    }, {
      args: ['-w'],
    })

    expect(output).toContain('.bg-blue')

    await outputFile(resolve(testDir!, 'views/added.html'), '<div class="bg-green"></div>')

    while (true) {
      await sleep(100)
      const output = await readFile(testDir!)
      if (output.includes('.bg-green')) {
        expect(output).toContain('.bg-blue')
        break
      }
    }

    (await getWatcher()).close()
  })

  it('supports uno.config.ts changed rebuild', async () => {
    const { output, testDir } = await runCli({
      'views/index.html': '<div class="bg-foo"></div>',
      'uno.config.ts': `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    theme: {
      colors: {
        foo: "red",
      }
    }
  })`.trim(),
    }, {
      args: ['-w'],
    })

    expect(output).toContain('red')

    await outputFile(resolve(testDir as string, 'uno.config.ts'), `
  import { defineConfig, presetWind3 } from 'unocss'
  export default defineConfig({
    presets: [presetWind3()],
    theme: {
      colors: {
        foo: "blue",
      }
    }
  })
      `)

    while (true) {
      await sleep(50)
      const outputChanged = await readFile(testDir as string)
      if (outputChanged.includes('blue')) {
        expect(outputChanged).toContain('blue')
        break
      }
    }

    (await getWatcher()).close()
  })
})
