import type { FilterPattern } from '@unocss/core'
import { realpathSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { toArray } from '@unocss/core'
import { createPipelineFilter } from '#integration/context'

const GLOB_MAGIC_RE = /[*?[\]{}]|[!+@]\(/
const REGEXP_SPECIAL_RE = /[.*+?^${}()|[\]\\]/g

export function toCanonicalPath(file: string): string {
  const resolved = path.resolve(file)
  try {
    return realpathSync(resolved)
  }
  catch {
    const parent = path.dirname(resolved)
    return parent === resolved
      ? resolved
      : path.join(toCanonicalPath(parent), path.basename(resolved))
  }
}

function isAbsolutePath(value: string): boolean {
  return path.isAbsolute(value) || path.win32.isAbsolute(value)
}

function escapeRegExp(value: string): string {
  return value.replace(REGEXP_SPECIAL_RE, '\\$&')
}

function toPosixPath(value: string): string {
  return value.replaceAll('\\', '/').replace(/\/+$/, '')
}

function createLiteralMatcher(target: string, directoryOnly: boolean): RegExp {
  const escaped = escapeRegExp(toPosixPath(target))
  return new RegExp(`^${escaped}${directoryOnly ? '/' : '(?:/|$)'}`)
}

function createBareLiteralMatchers(name: string, roots: string[], directoryOnly: boolean): RegExp[] {
  const escapedName = escapeRegExp(name)
  const suffix = directoryOnly ? '/' : '(?:/|$)'
  if (!roots.length) {
    return [
      new RegExp(`(?:^|/)${escapedName}${suffix}`),
    ]
  }
  return roots.map((root) => {
    const prefix = escapeRegExp(toPosixPath(root))
    return new RegExp(`^${prefix}/(?:.*/)?${escapedName}${suffix}`)
  })
}

function expandPattern(
  entry: string,
  roots: string[],
  filterBases: string[],
): { negated: boolean, patterns: (string | RegExp)[] } | undefined {
  let normalized = entry.trim().replaceAll('\\', '/')
  if (!normalized)
    return undefined

  const negated = normalized.startsWith('!') && !normalized.startsWith('!(')
  if (negated)
    normalized = normalized.slice(1).trim()

  const isExplicitRelative = normalized.startsWith('./')
  while (normalized.startsWith('./'))
    normalized = normalized.slice(2)

  const trailingSlash = normalized.endsWith('/')
  if (trailingSlash)
    normalized = normalized.replace(/\/+$/, '')

  if (!normalized)
    return undefined

  const isAbs = isAbsolutePath(normalized)
  const hasSlash = normalized.includes('/')
  const isBare = !isAbs && !hasSlash && !isExplicitRelative

  if (GLOB_MAGIC_RE.test(normalized)) {
    if (isBare && !normalized.startsWith('**')) {
      if (trailingSlash) {
        return {
          negated,
          patterns: [
            roots.length
              ? `./**/${normalized}/**`
              : `**/${normalized}/**`,
          ],
        }
      }
      return {
        negated,
        patterns: [`**/${normalized}`],
      }
    }
    return {
      negated,
      patterns: [
        trailingSlash
          ? `${normalized}/**`
          : normalized,
      ],
    }
  }

  if (isAbs) {
    return {
      negated,
      patterns: [
        createLiteralMatcher(toCanonicalPath(normalized), trailingSlash),
      ],
    }
  }

  if (isBare) {
    return {
      negated,
      patterns: createBareLiteralMatchers(normalized, roots, trailingSlash),
    }
  }

  return {
    negated,
    patterns: filterBases.map(base => createLiteralMatcher(toCanonicalPath(path.resolve(base, normalized)), trailingSlash)),
  }
}

function createPatternMatcher(
  patterns: string | string[] | undefined,
  roots: string[],
): ((file: string) => boolean) | undefined {
  const entries = toArray(patterns)
  if (!entries.length)
    return undefined

  const filterBases = roots.length
    ? roots
    : [
        process.cwd(),
      ]
  const positive: (string | RegExp)[] = []
  const negated: (string | RegExp)[] = []

  for (const entry of entries) {
    const expanded = expandPattern(entry, roots, filterBases)
    if (!expanded)
      continue
    if (expanded.negated)
      negated.push(...expanded.patterns)
    else
      positive.push(...expanded.patterns)
  }

  if (!positive.length && !negated.length)
    return undefined

  const filter = createPipelineFilter(positive as FilterPattern, negated as FilterPattern, filterBases)
  return (file: string) => filter(file)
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
