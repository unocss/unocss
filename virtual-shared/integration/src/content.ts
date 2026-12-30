import type { UnocssPluginContext } from '@unocss/core'
import type { FSWatcher } from 'chokidar'
import fs from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { glob } from 'tinyglobby'
import { groupFilesystemGlobs, nodeModulesGlobIgnore, normalizeFilesystemGlob } from './glob'
import { applyTransformers } from './transformers'

/**
 * Resolve `content.filesystem` globs against every base and return absolute,
 * de-duplicated paths. Globs are normalized first (separators), and matches are
 * de-duplicated across bases and equivalent spellings.
 */
export async function resolveFilesystemGlobs(globs: string[], bases: string[]): Promise<string[]> {
  const patterns = [
    ...new Set(globs.map(normalizeFilesystemGlob)),
  ]
  const groups = groupFilesystemGlobs(patterns)

  async function match(base: string, patterns: string[], ignore?: string) {
    if (!patterns.length)
      return []
    return (await glob(patterns, { cwd: base, expandDirectories: false, ignore }))
      .map(file => resolve(base, file))
  }

  const matched = await Promise.all(
    [
      ...new Set(bases),
    ].flatMap(base => [
      match(base, groups.regular, nodeModulesGlobIgnore),
      match(base, groups.nodeModules),
    ]),
  )
  return [
    ...new Set(matched.flat()),
  ]
}

/** Glob syntax, groups and escapes. A brace set can span segments, so this is checked per segment */
const globSyntaxRE = /[*?[\](){}\\]/

/**
 * The paths to watch for `content.filesystem` globs, resolved against every base:
 * the segments before the first one with glob syntax, or the file itself for a
 * glob without any. Negated globs are skipped.
 */
export function resolveFilesystemWatchPaths(globs: string[], bases: string[]): string[] {
  const paths = new Set<string>()

  for (const glob of globs.map(normalizeFilesystemGlob)) {
    if (glob.startsWith('!'))
      continue

    const segments = glob.split('/')
    const dynamic = segments.findIndex(segment => globSyntaxRE.test(segment))
    const path = dynamic === -1
      ? glob
      : segments.slice(0, dynamic).join('/')

    for (const base of bases)
      paths.add(resolve(base, path))
  }

  return [...paths]
}

/** chokidar passes `/` separated paths to `ignored`, on Windows too */
function toPosixPath(path: string) {
  return path.replaceAll('\\', '/')
}

export async function setupContentExtractor(
  ctx: UnocssPluginContext,
  shouldWatch = false,
  onWatcher?: (watcher: FSWatcher) => void,
) {
  const { content } = await ctx.getConfig()
  const { extract, tasks, root, filter } = ctx

  // inline text
  if (content?.inline) {
    await Promise.all(
      content.inline.map(async (c, idx) => {
        if (typeof c === 'function')
          c = await c()
        if (typeof c === 'string')
          c = { code: c }
        return extract(c.code, c.id ?? `__plain_content_${idx}__`)
      }),
    )
  }

  // filesystem
  if (content?.filesystem) {
    const globs = content.filesystem
    const bases = [
      resolve(root),
      resolve(process.cwd()),
    ]
    const files = await resolveFilesystemGlobs(globs, bases)

    async function extractFile(file: string) {
      const code = await fs.readFile(file, 'utf-8')
      if (!filter(code, file))
        return

      const preTransform = await applyTransformers(ctx, code, file, 'pre')
      const defaultTransform = await applyTransformers(ctx, preTransform?.code || code, file)
      await applyTransformers(ctx, defaultTransform?.code || preTransform?.code || code, file, 'post')
      return await extract(preTransform?.code || code, file)
    }

    if (shouldWatch) {
      const { watch } = await import('chokidar')

      // chokidar doesn't support globs, so watch the directories the globs start
      // from as well as the matched files, and resolve the globs again to tell if
      // a new file matches
      const matched = new Set(files)
      const watchedFiles = new Set(files.map(toPosixPath))
      // as when resolving the globs, only the globs that name `node_modules` search it.
      // Watching all of `node_modules` would run out of file handles, so a glob that names
      // it after a wildcard (`**/node_modules/pkg/**`) only watches the files it matched
      const nodeModulesPaths = resolveFilesystemWatchPaths(
        groupFilesystemGlobs(globs.map(normalizeFilesystemGlob)).nodeModules,
        bases,
      ).map(toPosixPath).filter(path => path.split('/').includes('node_modules'))

      const watcher = watch([
        ...resolveFilesystemWatchPaths(globs, bases),
        ...files,
      ], {
        ignorePermissionErrors: true,
        ignored: (path) => {
          path = toPosixPath(path)
          const segments = path.split('/')
          if (segments.includes('.git'))
            return true
          return segments.includes('node_modules')
            && !watchedFiles.has(path)
            && !nodeModulesPaths.some(dir => path === dir || path.startsWith(`${dir}/`))
        },
        cwd: root,
        ignoreInitial: true,
      })

      onWatcher?.(watcher)

      // without a listener, a watcher error (e.g. too many open files) would crash the process
      watcher.on('error', (error) => {
        console.warn(`[unocss] failed to watch \`content.filesystem\`: ${error instanceof Error
          ? error.message
          : String(error)}`)
      })

      interface Pending { promise: Promise<void>, resolve: () => void, reject: (error: unknown) => void }

      // whether a path matches doesn't change, so remember the ones that don't
      const unmatched = new Set<string>()
      let pending = new Map<string, Pending>()
      let matching = false

      // files that come in while the globs are being resolved are checked in another round
      async function matchPending() {
        matching = true
        try {
          while (pending.size) {
            const batch = pending
            pending = new Map()

            try {
              for (const file of await resolveFilesystemGlobs(globs, bases))
                matched.add(file)
            }
            catch (error) {
              batch.forEach(({ reject }) => reject(error))
              continue
            }

            await Promise.all([...batch].map(async ([file, { resolve, reject }]) => {
              // not awaited, so a slow extraction doesn't hold back the next round
              if (matched.has(file))
                return void extractFile(file).then(resolve, reject)
              // a file removed before the globs were resolved may still match
              if (await fs.access(file).then(() => true, () => false))
                unmatched.add(file)
              resolve()
            }))
          }
        }
        finally {
          matching = false
        }
      }

      function matchNewFile(file: string) {
        let entry = pending.get(file)
        if (!entry) {
          let resolve!: () => void
          let reject!: (error: unknown) => void
          const promise = new Promise<void>((res, rej) => [resolve, reject] = [res, rej])
          entry = { promise, resolve, reject }
          pending.set(file, entry)
        }
        if (!matching)
          matchPending()
        return entry.promise
      }

      function addTask(task: Promise<void>) {
        // `flushTasks` reports the error, but may run much later. Until then the
        // rejection would count as unhandled and crash the process
        task.catch(() => {})
        tasks.push(task)
      }

      watcher.on('all', (type, file) => {
        const absolutePath = resolve(root, file)
        if (type === 'unlink') {
          unmatched.delete(absolutePath)
        }
        else if (type === 'add' || type === 'change') {
          // a new file can also be reported as a change, e.g. right after the watcher is ready
          if (matched.has(absolutePath))
            addTask(extractFile(absolutePath))
          else if (!unmatched.has(absolutePath))
            addTask(matchNewFile(absolutePath))
        }
      })
    }

    const BATCH_SIZE = 50
    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      await Promise.all(files.slice(i, i + BATCH_SIZE).map(extractFile))
    }
  }
}
