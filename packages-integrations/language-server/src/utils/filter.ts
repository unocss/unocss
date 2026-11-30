import { realpathSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { toArray } from '@unocss/core'
import { createPipelineFilter } from '#integration/context'
import { isSubdir } from './position'

const GLOB_MAGIC_RE = /[*?[\]{}!]/

export function toCanonicalPath(file: string): string {
  const resolved = path.resolve(file)
  try {
    return realpathSync(resolved)
  }
  catch {
    const parent = path.dirname(resolved)
    return parent === resolved ? resolved : path.join(toCanonicalPath(parent), path.basename(resolved))
  }
}

function isAbsolutePath(value: string): boolean {
  return path.isAbsolute(value) || path.win32.isAbsolute(value)
}

function createPatternMatcher(
  patterns: string | string[] | undefined,
  roots: string[],
): ((file: string) => boolean) | undefined {
  const entries = toArray(patterns)
    .map(item => item.trim())
    .filter(Boolean)

  if (!entries.length)
    return undefined

  const globPatterns: string[] = []
  const literalTargets: string[] = []
  const basenames = new Set<string>()

  for (const entry of entries) {
    let normalized = entry.replaceAll('\\', '/')
    while (normalized.startsWith('./'))
      normalized = normalized.slice(2)

    if (!normalized)
      continue

    const trailingSlash = normalized.endsWith('/')
    if (trailingSlash)
      normalized = normalized.replace(/\/+$/, '')

    if (!normalized)
      continue

    const hasGlob = GLOB_MAGIC_RE.test(normalized)
    const hasSlash = normalized.includes('/')
    const isAbs = isAbsolutePath(normalized)

    if (hasGlob) {
      if (trailingSlash) {
        globPatterns.push(`${normalized}/**`)
      }
      else if (normalized.startsWith('!')) {
        const inner = normalized.slice(1)
        globPatterns.push(inner.includes('/') ? normalized : `!**/${inner}`)
      }
      else if (!hasSlash) {
        // Bare glob patterns like `*.scss` or `*.css` should match files at any depth.
        globPatterns.push(`**/${normalized}`)
      }
      else {
        globPatterns.push(normalized)
      }
      continue
    }

    if (isAbs) {
      literalTargets.push(toCanonicalPath(normalized))
      continue
    }

    for (const root of roots)
      literalTargets.push(toCanonicalPath(path.resolve(root, normalized)))

    // Bare filenames with an extension (e.g. `global.css`) match at any depth as well.
    if (!hasSlash && !trailingSlash && normalized.includes('.'))
      basenames.add(normalized)
  }

  const filterBases = roots.length ? roots : [process.cwd()]
  const globFilter = globPatterns.length
    ? createPipelineFilter(globPatterns, [], filterBases)
    : undefined

  return (file: string) => {
    if (basenames.size && basenames.has(path.basename(file)))
      return true
    if (literalTargets.some(target => file === target || isSubdir(target, file)))
      return true
    if (globFilter && globFilter(file))
      return true
    return false
  }
}

export function createDocumentFilter(
  include: string | string[] | undefined,
  exclude: string | string[] | undefined,
  roots: string[],
): (id: string) => boolean {
  const canonicalRoots = Array.from(new Set(roots.map(toCanonicalPath)))
  const includeMatcher = createPatternMatcher(include, canonicalRoots)
  const excludeMatcher = createPatternMatcher(exclude, canonicalRoots)

  if (!includeMatcher && !excludeMatcher)
    return () => true

  return (id: string) => {
    const file = toCanonicalPath(id)
    if (includeMatcher && !includeMatcher(file))
      return false
    if (excludeMatcher && excludeMatcher(file))
      return false
    return true
  }
}
