import type { FilterPattern } from '@unocss/core'
import type { NextConfigInput, NextConfigLike } from './types'
import { createRequire } from 'node:module'
import process from 'node:process'
import { loadConfig } from '@unocss/config'
import { cssIdRE, resolveConfig } from '@unocss/core'
import { isAbsolute, relative } from 'pathe'
import { defaultPipelineExclude, defaultPipelineInclude } from '#integration/defaults'

const require = /* @__PURE__ */ createRequire(import.meta.url)

export function withUnoCSS<T extends object>(nextConfig: NextConfigInput<T> = {} as T) {
  return async (phase?: any, context?: any): Promise<T> => {
    const userConfig = await (typeof nextConfig === 'function'
      ? nextConfig(phase, context)
      : nextConfig)
    const config = userConfig as NextConfigLike
    const root = process.cwd()
    const { config: rawConfig, sources } = await loadConfig(root)

    const resolvedConfig = await resolveConfig(rawConfig)

    const cssLoader = require.resolve('@unocss/next/loader-css')
    const sourceLoader = require.resolve('@unocss/next/loader-source')

    const rules: unknown[] = [
      {
        condition: {
          all: [
            { not: 'foreign' },
            { path: cssIdRE },
          ],
        },
        loaders: [cssLoader],
      },
    ]

    // `next build <dir>` keeps the original cwd, so the config might not be found here.
    // The loaders look in the project root instead, so let them decide if there are transformers.
    const maybeTransformers = !sources.length || resolvedConfig.transformers?.length

    // add source code loader only if any transformers exist
    // use raw content.pipeline to match logic inside applyTransformers
    const pipeline = rawConfig.content?.pipeline
    if (pipeline !== false && maybeTransformers) {
      const include = toConditions(pipeline?.include ?? defaultPipelineInclude, root)
      const exclude = toConditions(pipeline?.exclude ?? defaultPipelineExclude, root)

      // An empty include matches everything, as it does in `createFilter`.
      const all: unknown[] = [
        { not: 'foreign' },
      ]
      if (include.length)
        all.push({ any: include })
      if (exclude.length) {
        all.push({
          not: { any: exclude },
        })
      }

      rules.push({
        condition: { all },
        loaders: [sourceLoader],
      })
    }

    const ours: Record<string, unknown> = {
      '**': rules,
    }

    const turbopack = config.turbopack ?? {}
    const userWebpack = config.webpack

    return {
      ...userConfig,
      turbopack: {
        ...turbopack,
        rules: mergeRules(ours, turbopack.rules),
      },
      webpack(config: any, context: any) {
        console.warn(
          '\n[unocss] This build is using webpack, where `turbopack.rules` are ignored,\n'
          + '  so no UnoCSS will be generated. Use Turbopack, or switch to @unocss/postcss.\n',
        )
        return typeof userWebpack === 'function'
          ? userWebpack(config, context)
          : config
      },
    }
  }
}

function mergeRules(ours: Record<string, unknown>, theirs: Record<string, unknown> = {}) {
  const merged: Record<string, unknown> = { ...theirs }
  for (const [key, rule] of Object.entries(ours)) {
    const existing = merged[key]
    if (existing === undefined) {
      merged[key] = rule
      continue
    }

    merged[key] = [
      ...(Array.isArray(rule)
        ? rule
        : [rule]),
      ...(Array.isArray(existing)
        ? existing
        : [existing]),
    ]
  }
  return merged
}

function toConditions(pattern: FilterPattern, root: string) {
  const list = Array.isArray(pattern)
    ? pattern
    : [pattern]
  return list.filter(Boolean).map(path => ({
    path: typeof path === 'string'
      ? toRelativeGlob(path, root)
      : path,
  }))
}

// turbopack matches globs against paths starting with `./` or `../`, without normalizing either
function toRelativeGlob(pattern: string, root: string) {
  if (pattern.startsWith('**'))
    return pattern
  const path = isAbsolute(pattern)
    ? relative(root, pattern)
    : pattern
  return /^\.\.?\//.test(path)
    ? path
    : `./${path}`
}

export default withUnoCSS
