import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import process from 'node:process'
import { resolve } from 'pathe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const root = resolve(import.meta.dirname, 'fixtures/next')
const entry = resolve(root, 'globals.css')

// The loader caches at module level, so each test needs to start fresh
async function runLoader(
  name: 'css' | 'source',
  source: string,
  resourcePath: string,
  rootContext: string,
  addContextDependency: (dir: string) => void = () => {},
) {
  const { default: loader } = name === 'css'
    ? await import('@unocss/next/loader-css')
    : await import('@unocss/next/loader-source')
  return new Promise<string | undefined>((resolve, reject) => {
    loader.call({
      resourcePath,
      rootContext,
      async: () => (err, code) => err
        ? reject(err)
        : resolve(code),
      addDependency() {},
      addContextDependency,
    }, source)
  })
}

function runCssLoader(source: string, resourcePath = entry, rootContext = root) {
  return runLoader('css', source, resourcePath, rootContext)
}

function errnoError(code: string) {
  return Object.assign(new Error(code), { code })
}

describe('next css loader', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('replaces directive and ignores strings and comments', async () => {
    const source = [
      '@unocss;',
      '.example::after { content: "@unocss;"; }',
      `.single::after { content: '@unocss preflights;'; }`,
      '/* @unocss; */',
    ].join('\n')
    const css = (await runCssLoader(source))!

    expect(css).toContain('.text-red{')
    expect(css).toContain('.example::after { content: "@unocss;"; }')
    expect(css).toContain(`.single::after { content: '@unocss preflights;'; }`)
    expect(css).toContain('/* @unocss; */')
  })

  describe('output layers for multiple directives', () => {
    // keep in sync with fixtures/next
    const markers = {
      shortcuts: '.my-shortcut{',
      default: '.text-red{',
      custom: '.my-rule{',
    }

    async function layersOf(...directives: string[]) {
      const separator = '/* | */'
      const css = (await runCssLoader(directives.join(separator)))!
      return css.split(separator).map(part => Object.entries(markers)
        .filter(([, marker]) => part.includes(marker))
        .sort(([, a], [, b]) => part.indexOf(a) - part.indexOf(b))
        .map(([layer]) => layer))
    }

    it('fallback only emits remaining layers', async () => {
      expect(await layersOf(
        '@unocss shortcuts;',
        '@unocss default;',
        '@unocss;',
      )).toEqual([
        ['shortcuts'],
        ['default'],
        ['custom'],
      ])
    })

    it('fallback emits what a negation left out', async () => {
      expect(await layersOf(
        '@unocss !default;',
        '@unocss;',
      )).toEqual([
        ['shortcuts', 'custom'],
        ['default'],
      ])
    })

    it('fallback after all is empty', async () => {
      expect(await layersOf(
        '@unocss all;',
        '@unocss;',
      )).toEqual([
        ['shortcuts', 'custom', 'default'],
        [],
      ])
    })

    it('all includes layers already emitted', async () => {
      expect(await layersOf(
        '@unocss default;',
        '@unocss all;',
      )).toEqual([
        ['default'],
        ['shortcuts', 'custom', 'default'],
      ])
    })

    it('a named layer can be emitted twice', async () => {
      expect(await layersOf(
        '@unocss default;',
        '@unocss default;',
      )).toEqual([
        ['default'],
        ['default'],
      ])
    })

    it('names and negations can be mixed', async () => {
      expect(await layersOf(
        '@unocss default, shortcuts, !shortcuts;',
        '@unocss;',
      )).toEqual([
        ['default'],
        ['shortcuts', 'custom'],
      ])
    })

    it('all can be narrowed with a negation', async () => {
      expect(await layersOf(
        '@unocss all, !default;',
      )).toEqual([
        ['shortcuts', 'custom'],
      ])
    })

    it('invalid params emit nothing', async () => {
      expect(await layersOf(
        '@unocss !;',
        '@unocss , ;',
        '@unocss;',
      )).toEqual([
        [],
        [],
        ['shortcuts', 'custom', 'default'],
      ])
    })
  })

  it('includes inline content supplied by presets', async () => {
    const css = await runCssLoader('@unocss;')
    expect(css).toContain('.text-blue{')
  })

  it('skips files removed during the scan', async () => {
    const readFile = fs.readFile
    vi.spyOn(fs, 'readFile').mockImplementation(((path: string, ...args: any[]) => {
      if (path.endsWith('index.html'))
        return Promise.reject(errnoError('ENOENT'))
      return (readFile as any)(path, ...args)
    }) as typeof fs.readFile)

    const css = await runCssLoader('@unocss;')
    expect(css).not.toContain('.text-red{')
    expect(css).toContain('.text-blue{')
  })

  it('throws for filesystem errors other than file removed', async () => {
    const readFile = fs.readFile
    vi.spyOn(fs, 'readFile').mockImplementation(((path: string, ...args: any[]) => {
      if (path.endsWith('index.html'))
        return Promise.reject(errnoError('EMFILE'))
      return (readFile as any)(path, ...args)
    }) as typeof fs.readFile)

    await expect(runCssLoader('@unocss;')).rejects.toThrow('EMFILE')
  })

  it('only scans node_modules through globs that name it', async () => {
    const modules = resolve(root, 'node_modules')
    await fs.mkdir(resolve(modules, 'ui'), { recursive: true })
    await fs.mkdir(resolve(modules, 'other'), { recursive: true })
    try {
      await fs.writeFile(resolve(modules, 'ui/index.html'), '<div class="text-green"></div>')
      await fs.writeFile(resolve(modules, 'other/index.html'), '<div class="text-yellow"></div>')

      const css = await runCssLoader('@unocss;')
      expect(css).toContain('.text-green{')
      expect(css).not.toContain('.text-yellow{')
    }
    finally {
      await fs.rm(modules, { recursive: true, force: true })
    }
  })

  it('reports and retries a config that failed to load', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    const config = resolve(dir, 'uno.config.ts')
    const run = () => runCssLoader('@unocss;', resolve(dir, 'globals.css'), dir)
    try {
      await fs.writeFile(resolve(dir, 'index.html'), '<div class="my-rule"></div>')
      await fs.writeFile(config, 'export default {')
      await expect(run()).rejects.toThrow()

      await fs.writeFile(config, `export default { rules: [['my-rule', { color: 'red' }]] }`)
      expect(await run()).toContain('.my-rule{')
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('reloads when a config dependency changes, but not on the first run', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    const dep = resolve(dir, 'color.json')
    const { getContext } = await import('../packages-integrations/next/src/context')
    try {
      await fs.writeFile(dep, '{}')
      await fs.writeFile(resolve(dir, 'uno.config.ts'), `export default { configDeps: ['color.json'] }`)
      expect((await getContext(dir)).revision).toBe(0)
      expect((await getContext(dir)).revision).toBe(0)

      await fs.utimes(dep, 1, 1)
      expect((await getContext(dir)).revision).toBe(1)
      expect((await getContext(dir)).revision).toBe(1)
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('notices the first edit to a config dependency added by a reload', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    const config = resolve(dir, 'uno.config.ts')
    const dep = resolve(dir, 'theme.json')
    const run = () => runCssLoader('@unocss;', resolve(dir, 'globals.css'), dir)
    try {
      await fs.writeFile(resolve(dir, 'index.html'), '<div class="my-rule"></div>')
      await fs.writeFile(dep, '{ "color": "red" }')
      await fs.writeFile(config, `export default { rules: [['my-rule', { color: 'green' }]] }`)
      expect(await run()).toContain('color:green')

      await fs.writeFile(config, `import fs from 'node:fs'
      const { color } = JSON.parse(fs.readFileSync(${JSON.stringify(dep)}, 'utf-8'))
      export default { configDeps: ['theme.json'], rules: [['my-rule', { color }]] }`)
      await fs.utimes(config, 1, 1)
      expect(await run()).toContain('color:red')

      await fs.writeFile(dep, '{ "color": "blue" }')
      await fs.utimes(dep, 1, 1)
      expect(await run()).toContain('color:blue')
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('applies transformers to source, scanned files and css', async () => {
    const dir = resolve(import.meta.dirname, 'fixtures/next-transformers')
    const page = resolve(dir, 'page.tsx')
    const source = (await runLoader('source', await fs.readFile(page, 'utf-8'), page, dir))!
    expect(source).toContain(`'hover:underline hover:italic'`)
    const compiled = source.match(/uno-\w+/)![0]

    // the loaders can run in separate workers, so they must agree without shared state
    vi.resetModules()
    const css = (await runCssLoader('@unocss;', resolve(dir, 'globals.css'), dir))!
    expect(css).toContain(`.${compiled}{`)
    expect(css).toContain('.hover\\:italic:hover{')
  })

  it('transforms the css file itself', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    try {
      await fs.writeFile(resolve(dir, 'uno.config.ts'), `export default {
        transformers: [{ name: 'test', idFilter: id => id.endsWith('.css'), transform: s => void s.replace('PLACEHOLDER', 'red') }],
      }`)
      expect(await runCssLoader('a { color: PLACEHOLDER }', resolve(dir, 'globals.css'), dir)).toBe('a { color: red }')
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('reuses extracted files until they or the config change', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    const page = resolve(dir, 'index.html')
    const config = resolve(dir, 'uno.config.ts')
    const run = () => runCssLoader('@unocss;', resolve(dir, 'globals.css'), dir)
    const writeConfig = (extracted: string) => fs.writeFile(config, `export default {
      content: { filesystem: ['*.html'] },
      rules: [[/^(old|new|extra)$/, ([name]) => ({ content: name })]],
      extractors: [{ name: 'test', extract: ({ code }) => new Set([...code.split(/\\W+/), '${extracted}']) }],
    }`)
    try {
      await writeConfig('none')
      await fs.writeFile(page, 'old')
      expect(await run()).toContain('.old{')

      const readFile = vi.spyOn(fs, 'readFile')
      await run()
      expect(readFile.mock.calls.filter(([path]) => path === page)).toHaveLength(0)

      await fs.writeFile(page, 'new')
      await fs.utimes(page, 1, 1)
      const edited = await run()
      expect(edited).toContain('.new{')
      expect(edited).not.toContain('.old{')

      await writeConfig('extra')
      await fs.utimes(config, 1, 1)
      expect(await run()).toContain('.extra{')
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('watches the root of every glob', async () => {
    const watched: string[] = []
    await runLoader('css', '@unocss;', entry, root, dir => watched.push(dir))
    expect(watched).toEqual([root])

    vi.resetModules()
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    try {
      await fs.writeFile(resolve(dir, 'uno.config.ts'), `export default {
        content: { filesystem: ['app/**/*.tsx', '../ui/src/**/*.tsx', '!app/skip/**'] },
      }`)
      watched.length = 0
      await runLoader('css', '@unocss;', resolve(dir, 'globals.css'), dir, dir => watched.push(dir))
      expect(watched.sort()).toEqual([
        resolve(dir, 'app'),
        resolve(dir, '../ui/src'),
      ].sort())
    }
    finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('bounds concurrent filesystem access', async () => {
    const generated = resolve(root, 'generated')
    const count = 300
    const BATCH_SIZE = 50 // keep in sync with loader-css.ts
    await fs.mkdir(generated, { recursive: true })
    try {
      await Promise.all(Array.from({ length: count }, (_, i) =>
        fs.writeFile(resolve(generated, `${i}.html`), `<div class="m-${i}"></div>`)))

      let inFlight = 0
      let peak = 0
      const stat = fs.stat
      vi.spyOn(fs, 'stat').mockImplementation((async (...args: Parameters<typeof fs.stat>) => {
        peak = Math.max(peak, ++inFlight)
        try {
          return await stat(...args)
        }
        finally {
          inFlight--
        }
      }) as typeof fs.stat)

      const css = (await runCssLoader('@unocss;'))!
      expect(peak).toBeGreaterThan(1)
      expect(peak).toBeLessThanOrEqual(BATCH_SIZE)
      for (let i = 0; i < count; i++)
        expect(css).toContain(`.m-${i}{`)
    }
    finally {
      await fs.rm(generated, { recursive: true, force: true })
    }
  })
})

describe('withUnoCSS', () => {
  let dir: string

  beforeEach(async () => {
    dir = await fs.mkdtemp(resolve(tmpdir(), 'unocss-next-'))
    vi.spyOn(process, 'cwd').mockReturnValue(dir)
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await fs.rm(dir, { recursive: true, force: true })
  })

  async function resolveRules(unoConfig: string, rules?: Record<string, unknown>) {
    await fs.writeFile(resolve(dir, 'uno.config.ts'), `export default ${unoConfig}`)
    const { withUnoCSS } = await import('@unocss/next')
    const config: any = await withUnoCSS({
      turbopack: { rules },
    })()
    return config.turbopack.rules
  }

  function loadersOf(rules: any[]) {
    return rules.flatMap(rule => rule.loaders).map(loader => loader.match(/loader-\w+/)?.[0] ?? loader)
  }

  it('only adds the source loader when there are transformers to run', async () => {
    expect(loadersOf((await resolveRules('{}'))['**'])).toEqual(['loader-css'])

    const transformers = `transformers: [{ name: 'test', transform() {} }]`
    expect(loadersOf((await resolveRules(`{ ${transformers} }`))['**'])).toEqual(['loader-css', 'loader-source'])
    expect(loadersOf((await resolveRules(`{ ${transformers}, content: { pipeline: false } }`))['**'])).toEqual(['loader-css'])
  })

  it('adds the source loader when the config is not in the cwd', async () => {
    const { withUnoCSS } = await import('@unocss/next')
    const config: any = await withUnoCSS({})()
    expect(loadersOf(config.turbopack.rules['**'])).toEqual(['loader-css', 'loader-source'])
  })

  it('accepts function and promise configs', async () => {
    const { withUnoCSS } = await import('@unocss/next')
    const fromFunction: any = await withUnoCSS((phase, { defaultConfig }) => ({
      env: { phase, ...defaultConfig },
    }))('build', {
      defaultConfig: { a: 1 },
    })
    expect(fromFunction.env).toEqual({ phase: 'build', a: 1 })
    expect(fromFunction.turbopack.rules).toHaveProperty('**')

    const nested: any = await withUnoCSS(withUnoCSS({ distDir: 'nested' }))()
    expect(nested.distDir).toBe('nested')

    const fromPromise: any = await withUnoCSS(Promise.resolve({ distDir: 'promise' }))()
    expect(fromPromise.distDir).toBe('promise')
  })

  it('converts pipeline globs to the form turbopack matches against', async () => {
    const include = [
      'app/**/*.tsx',
      './src/**/*.tsx',
      '../ui/**/*.tsx',
      '**/*.jsx',
      resolve(dir, 'lib/**/*.tsx'),
      resolve(dir, '../shared/**/*.tsx'),
    ]
    const rules = await resolveRules(`{
      transformers: [{ name: 'test', transform() {} }],
      content: { pipeline: { include: ${JSON.stringify(include)} } },
    }`)
    const { any } = rules['**'][1].condition.all.find((condition: any) => condition.any)
    expect(any.map((condition: any) => condition.path)).toEqual([
      './app/**/*.tsx',
      './src/**/*.tsx',
      '../ui/**/*.tsx',
      '**/*.jsx',
      './lib/**/*.tsx',
      '../shared/**/*.tsx',
    ])
  })

  it('keeps user rules', async () => {
    const svg = {
      loaders: ['svg-loader'],
    }
    const rules = await resolveRules('{}', {
      '*.svg': svg,
      '**': {
        loaders: ['user-loader'],
      },
    })
    expect(rules['*.svg']).toBe(svg)
    expect(loadersOf(rules['**'])).toEqual(['loader-css', 'user-loader'])
  })
})
