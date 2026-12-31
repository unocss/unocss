import type { UnocssPluginContext } from '@unocss/core'
import type { FSWatcher } from 'chokidar'
import fs, { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import process from 'node:process'
import { describe, expect, it, vi } from 'vitest'
import { resolveFilesystemGlobs, setupContentExtractor } from '#integration/content'
import { createContext } from '#integration/context'
import { groupFilesystemGlobs, normalizeFilesystemGlob } from '#integration/glob'

describe('resolveFilesystemGlobs', () => {
  it('unions the globs of every base and dedupes the matches', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-content-'))
    try {
      await mkdir(join(dir, 'app'), { recursive: true })
      await writeFile(join(dir, 'slides.md'), '# slides')
      await writeFile(join(dir, 'app', 'only-app.md'), '# app')

      // `app` stands in for a build tool root (Nuxt reports `srcDir`), `dir` for
      // the project root where the patterns are written relative to.
      const files = await resolveFilesystemGlobs(['**/*.md'], [
        join(dir, 'app'),
        dir,
        dir,
      ])

      expect(files.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['app/only-app.md', 'slides.md'])
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('ignores node_modules unless a glob explicitly includes it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-node-modules-'))
    try {
      await mkdir(join(dir, 'content'), { recursive: true })
      await mkdir(join(dir, 'node_modules', 'pkg'), { recursive: true })
      await mkdir(join(dir, 'node_modules', 'other'), { recursive: true })
      await mkdir(join(dir, 'node_modules-cache'), { recursive: true })
      await writeFile(join(dir, 'content', 'app.md'), '# app')
      await writeFile(join(dir, 'node_modules', 'pkg', 'linked.md'), '# linked')
      await writeFile(join(dir, 'node_modules', 'other', 'extra.md'), '# extra')
      await writeFile(join(dir, 'node_modules-cache', 'cache.md'), '# cache')

      const ignored = await resolveFilesystemGlobs(['**/*.md'], [dir])
      expect(ignored.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['content/app.md', 'node_modules-cache/cache.md'])

      const lookalike = await resolveFilesystemGlobs(['**/*.md', 'node_modules-cache/**'], [dir])
      expect(lookalike.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['content/app.md', 'node_modules-cache/cache.md'])

      const negated = await resolveFilesystemGlobs(['**/*.md', '!**/node_modules/**'], [dir])
      expect(negated.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['content/app.md', 'node_modules-cache/cache.md'])

      const scoped = await resolveFilesystemGlobs(['**/*.md', 'node_modules/pkg/**/*.md'], [dir])
      expect(scoped.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['content/app.md', 'node_modules-cache/cache.md', 'node_modules/pkg/linked.md'])

      const included = await resolveFilesystemGlobs(['{node_modules,content}/**/*.md'], [dir])
      expect(included.map(file => relative(dir, file).replace(/\\/g, '/')).sort())
        .toEqual(['content/app.md', 'node_modules/other/extra.md', 'node_modules/pkg/linked.md'])
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('finds files relative to the project root when the build root is a sub directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-root-'))
    const extracted: string[] = []
    // Pretend the project root is the temp directory, so the test does not
    // depend on which files happen to live in the real `process.cwd()`.
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(dir)

    try {
      await mkdir(join(dir, 'app'), { recursive: true })
      await writeFile(join(dir, 'project-root.md'), '# root')

      const ctx = {
        root: join(dir, 'app'),
        tasks: [],
        uno: {
          config: { transformers: [] },
        },
        getConfig: async () => ({
          content: {
            filesystem: ['project-root.md'],
          },
        }),
        filter: () => true,
        extract: async (_code: string, id?: string) => {
          if (id)
            extracted.push(id)
        },
      } as unknown as UnocssPluginContext

      // The build root has no `project-root.md`; it is only reachable through
      // the project root, which is what Nuxt sets up with `srcDir`.
      await setupContentExtractor(ctx)
    }
    finally {
      cwd.mockRestore()
      await rm(dir, { recursive: true, force: true })
    }

    expect(extracted.map(file => relative(dir, file).replace(/\\/g, '/'))).toEqual(['project-root.md'])
  })

  it('skips filesystem content when the pipeline is disabled, except magic comments', async () => {
    const root = await mkdtemp(join(tmpdir(), 'unocss-pipeline-off-'))
    try {
      await writeFile(join(root, 'pipeline-off-plain.md'), '<div class="flex">plain</div>')
      await writeFile(join(root, 'pipeline-off-included.md'), '<!-- @unocss-include --><div class="grid">included</div>')

      const ctx = createContext({
        content: {
          pipeline: false,
          filesystem: ['pipeline-off-*.md'],
        },
      })
      await ctx.ready
      await ctx.updateRoot(root)
      await setupContentExtractor(ctx)

      // Files without a magic comment are gated by the pipeline filter;
      // `@unocss-include` stays an explicit opt-in.
      expect(ctx.tokens.has('flex')).toBe(false)
      expect(ctx.tokens.has('grid')).toBe(true)
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('dedupes matches from equivalent glob spellings', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-globs-'))
    try {
      await mkdir(join(dir, 'content'), { recursive: true })
      await writeFile(join(dir, 'content', 'hero.md'), '# hero')

      const patterns = ['./content/**/*.md', './/content/**/*.md']
      if (process.platform === 'win32')
        patterns.push('content\\**\\*.md')

      const files = await resolveFilesystemGlobs(patterns, [dir])

      expect(files.map(file => relative(dir, file).replace(/\\/g, '/'))).toEqual(['content/hero.md'])
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('resolves literal `..` segments in globs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'unocss-glob-dotdot-'))
    try {
      await mkdir(join(dir, 'content'), { recursive: true })
      await mkdir(join(dir, 'shared'), { recursive: true })
      await writeFile(join(dir, 'shared', 'hero.md'), '# hero')

      const files = await resolveFilesystemGlobs(['content/../shared/**/*.md'], [dir])

      expect(files.map(file => relative(dir, file).replace(/\\/g, '/'))).toEqual(['shared/hero.md'])
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('setupContentExtractor watcher', () => {
  async function watchContent(dir: string, filesystem: string[]) {
    const extracted: string[] = []
    const ctx = {
      root: dir,
      tasks: [],
      uno: {
        config: { transformers: [] },
      },
      getConfig: async () => ({
        content: { filesystem },
      }),
      filter: () => true,
      extract: async (_code: string, id?: string) => {
        if (!id)
          return
        extracted.push(relative(dir, id).replace(/\\/g, '/'))
      },
    } as unknown as UnocssPluginContext

    let watcher!: FSWatcher
    let ready!: Promise<void>
    await setupContentExtractor(ctx, true, (w) => {
      watcher = w
      ready = new Promise(resolve => w.once('ready', () => resolve()))
    })
    await ready

    const count = (file: string) => extracted.filter(f => f === file).length
    return { extracted, watcher, count }
  }

  async function withDir(prefix: string, fn: (dir: string) => Promise<void>) {
    const dir = await mkdtemp(join(tmpdir(), prefix))
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(dir)
    try {
      await fn(dir)
    }
    finally {
      cwd.mockRestore()
      await rm(dir, { recursive: true, force: true, maxRetries: 3 })
    }
  }

  it('extracts files created after the watcher starts', async () => {
    await withDir('unocss-watch-new-', async (dir) => {
      await mkdir(join(dir, 'content'), { recursive: true })
      await mkdir(join(dir, 'app', 'a'), { recursive: true })
      await writeFile(join(dir, 'content', 'initial.md'), '# initial')

      // `(a|b)` is a group, as in Next.js route groups
      const { extracted, watcher, count } = await watchContent(dir, ['content/**/*.md', 'app/(a|b)/*.md'])
      try {
        expect(extracted).toEqual(['content/initial.md'])

        await mkdir(join(dir, 'content', 'nested'), { recursive: true })
        await writeFile(join(dir, 'content', 'nested', 'added.md'), '# added')
        await writeFile(join(dir, 'content', 'ignored.txt'), 'not matched')
        await writeFile(join(dir, 'app', 'a', 'grouped.md'), '# grouped')
        await vi.waitFor(() => {
          expect(count('content/nested/added.md')).toBeGreaterThanOrEqual(1)
          expect(count('app/a/grouped.md')).toBeGreaterThanOrEqual(1)
        }, { timeout: 5000 })

        const before = count('content/nested/added.md')
        await writeFile(join(dir, 'content', 'nested', 'added.md'), '# changed')
        await vi.waitFor(() => expect(count('content/nested/added.md')).toBeGreaterThan(before), { timeout: 5000 })

        expect(extracted).not.toContain('content/ignored.txt')
      }
      finally {
        await watcher.close()
      }
    })
  })

  it('keeps watching the files matched at startup', async () => {
    await withDir('unocss-watch-initial-', async (dir) => {
      await mkdir(join(dir, 'a', 'b'), { recursive: true })
      await mkdir(join(dir, 'node_modules', 'pkg'), { recursive: true })
      await mkdir(join(dir, 'node_modules', 'other'), { recursive: true })
      await writeFile(join(dir, 'a', 'b', 'brace.md'), '# brace')
      await writeFile(join(dir, 'node_modules', 'pkg', 'dep.md'), '# dep')

      // a brace set spanning segments, and `node_modules` named after a wildcard
      const { watcher, count } = await watchContent(dir, ['{a/b,c}/**/*.md', '**/node_modules/pkg/**/*.md'])
      try {
        expect(count('a/b/brace.md')).toBe(1)
        expect(count('node_modules/pkg/dep.md')).toBe(1)

        // the rest of `node_modules` is not watched
        const watched = Object.keys(watcher.getWatched()).map(path => path.replace(/\\/g, '/'))
        expect(watched.some(path => path.endsWith('node_modules/other'))).toBe(false)

        await writeFile(join(dir, 'a', 'b', 'brace.md'), '# changed')
        await writeFile(join(dir, 'node_modules', 'pkg', 'dep.md'), '# changed')
        await vi.waitFor(() => {
          expect(count('a/b/brace.md')).toBeGreaterThanOrEqual(2)
          expect(count('node_modules/pkg/dep.md')).toBeGreaterThanOrEqual(2)
        }, { timeout: 5000 })
      }
      finally {
        await watcher.close()
      }
    })
  })

  // uses the real context, since the build tools report failed tasks through `flushTasks`
  async function watchWithContext(dir: string) {
    await mkdir(join(dir, 'content'), { recursive: true })
    let failures = 0
    const ctx = createContext({
      configFile: false,
      content: {
        filesystem: ['content/**/*.md'],
      },
      rules: [
        [
          /^token-(\w+)$/,
          ([, name]) => ({ content: name }),
        ],
      ],
      extractors: [
        {
          name: 'test',
          extract({ code }) {
            if (code.includes('broken')) {
              failures++
              throw new Error('failed to extract')
            }
            return code.split(/\s+/)
          },
        },
      ],
    })
    await ctx.ready

    let watcher!: FSWatcher
    let ready!: Promise<void>
    await setupContentExtractor(ctx, true, (w) => {
      watcher = w
      ready = new Promise(resolve => w.once('ready', () => resolve()))
    })
    await ready

    return {
      ctx,
      watcher,
      failures: () => failures,
    }
  }

  // lets late watcher events arrive, and unhandled rejections be reported
  const settle = () => new Promise(resolve => setTimeout(resolve, 300))

  it('reports a failed extraction once and recovers', async () => {
    await withDir('unocss-watch-error-', async (dir) => {
      const { ctx, watcher, failures } = await watchWithContext(dir)
      try {
        await writeFile(join(dir, 'content', 'bad.md'), 'broken')
        await writeFile(join(dir, 'content', 'good.md'), 'token-good')
        await vi.waitFor(() => {
          expect(failures()).toBeGreaterThanOrEqual(1)
          expect(ctx.tokens).toContain('token-good')
        }, { timeout: 5000 })
        await settle()

        await expect(ctx.flushTasks()).rejects.toThrow('failed to extract')
        await expect(ctx.flushTasks()).resolves.toBeUndefined()

        await writeFile(join(dir, 'content', 'bad.md'), 'token-fixed')
        await vi.waitFor(() => expect(ctx.tokens).toContain('token-fixed'), { timeout: 5000 })
        await expect(ctx.flushTasks()).resolves.toBeUndefined()
      }
      finally {
        await watcher.close()
      }
    })
  })

  it('recovers when a new file disappears before it is read', async () => {
    await withDir('unocss-watch-gone-', async (dir) => {
      const { ctx, watcher } = await watchWithContext(dir)
      const file = join(dir, 'content', 'gone.md')
      const readFile = fs.readFile
      const read = vi.spyOn(fs, 'readFile').mockImplementationOnce(async (...args) => {
        await rm(file)
        return readFile(...args)
      })
      try {
        await writeFile(file, 'token-gone')
        await vi.waitFor(() => expect(read).toHaveBeenCalled(), { timeout: 5000 })
        await settle()

        await expect(ctx.flushTasks()).rejects.toThrow('ENOENT')
        await expect(ctx.flushTasks()).resolves.toBeUndefined()

        await writeFile(file, 'token-back')
        await vi.waitFor(() => expect(ctx.tokens).toContain('token-back'), { timeout: 5000 })
        await expect(ctx.flushTasks()).resolves.toBeUndefined()
      }
      finally {
        read.mockRestore()
        await watcher.close()
      }
    })
  })

  it('reports a later failure when a file changes again before it is matched', async () => {
    await withDir('unocss-watch-repeated-', async (dir) => {
      const { ctx, watcher } = await watchWithContext(dir)
      // events are replayed on the closed watcher, so real ones can't add more tasks
      const [onEvent] = watcher.listeners('all') as ((type: string, file: string) => void)[]
      await watcher.close()

      await writeFile(join(dir, 'content', 'a.md'), 'token-a')
      await writeFile(join(dir, 'content', 'b.md'), 'token-b')
      await writeFile(join(dir, 'content', 'c.md'), 'broken')

      // `a` starts resolving the globs, so `b` and `c` wait for the next round
      onEvent('add', 'content/a.md')
      onEvent('add', 'content/b.md')
      const first = ctx.flushTasks()
      onEvent('change', 'content/b.md')
      const second = ctx.flushTasks()
      onEvent('add', 'content/c.md')

      await Promise.all([first, second])
      expect(ctx.tokens).toContain('token-a')
      expect(ctx.tokens).toContain('token-b')
      await expect(ctx.flushTasks()).rejects.toThrow('failed to extract')
      await expect(ctx.flushTasks()).resolves.toBeUndefined()
    })
  })
})

describe('normalizeFilesystemGlob', () => {
  it.runIf(process.platform !== 'win32')('keeps backslashes as escapes', () => {
    expect(normalizeFilesystemGlob('content\\**\\*.md')).toBe('content\\**\\*.md')
  })

  it.runIf(process.platform === 'win32')('converts Windows separators', () => {
    expect(normalizeFilesystemGlob('content\\**\\*.md')).toBe('content/**/*.md')
    expect(normalizeFilesystemGlob('//server/share/**/*.md')).toBe('//server/share/**/*.md')
  })
})

describe('groupFilesystemGlobs', () => {
  it('applies negated patterns to both groups', () => {
    expect(groupFilesystemGlobs([
      '**/*.md',
      '{node_modules,content}/**/*.md',
      '!**/dist/**',
    ])).toEqual({
      regular: ['**/*.md', '!**/dist/**'],
      nodeModules: ['{node_modules,content}/**/*.md', '!**/dist/**'],
    })

    expect(groupFilesystemGlobs(['!**/node_modules/**'])).toEqual({
      regular: [],
      nodeModules: [],
    })
  })
})
