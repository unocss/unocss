import type { ContentOptions, DynamicRule, FilterPattern, Preset, PresetFactory, PresetFactoryAwaitable, PresetOrFactoryAwaitable, ResolvedConfig, Rule, Shortcut, ToArray, UserConfig, UserConfigDefaults, UserShortcuts } from './types'
import { DEFAULT_LAYERS } from './constants'
import { extractorSplit } from './extractors'
import { clone, isStaticRule, mergeDeep, normalizeVariant, toArray, uniq, uniqueBy } from './utils'

export function resolveShortcuts<Theme extends object = object>(shortcuts: UserShortcuts<Theme>): Shortcut<Theme>[] {
  return toArray(shortcuts).flatMap((s) => {
    if (Array.isArray(s))
      return [s]
    return Object.entries(s)
  })
}

const __RESOLVED = '_uno_resolved'

/**
 * Resolve a single preset, nested presets are ignored
 */
export async function resolvePreset<Theme extends object = object>(presetInput: PresetOrFactoryAwaitable<Theme>): Promise<Preset<Theme>> {
  let preset = typeof presetInput === 'function'
    ? await presetInput()
    : await presetInput

  if (__RESOLVED in preset)
    return preset

  preset = { ...preset }
  Object.defineProperty(preset, __RESOLVED, {
    value: true,
    enumerable: false,
  })

  const shortcuts = preset.shortcuts
    ? resolveShortcuts(preset.shortcuts)
    : undefined
  preset.shortcuts = shortcuts as any

  if (preset.prefix || preset.layer) {
    const apply = (i: Rule<Theme> | Shortcut) => {
      if (!i[2])
        i[2] = {}
      const meta = i[2]
      if (meta.prefix == null && preset.prefix)
        meta.prefix = toArray(preset.prefix)
      if (meta.layer == null && preset.layer)
        meta.layer = preset.layer
    }
    shortcuts?.forEach(apply)
    preset.rules?.forEach(apply)
  }

  return preset
}

/**
 * Resolve presets with nested presets
 */
export async function resolvePresets<Theme extends object = object>(preset: PresetOrFactoryAwaitable<Theme>): Promise<Preset<Theme>[]> {
  const root = await resolvePreset(preset)
  if (!root.presets)
    return [root]
  const nested = (await Promise.all((root.presets || []).flatMap(toArray).flatMap(resolvePresets))).flat()
  return [root, ...nested]
}

// merge ContentOptions array
function mergeContentOptions(optionsArray: ContentOptions[]): ContentOptions {
  if (optionsArray.length === 0) {
    return {}
  }

  const pipelineIncludes: FilterPattern[] = []
  const pipelineExcludes: FilterPattern[] = []
  let pipelineIncludesDeclared = false
  let pipelineExcludesDeclared = false
  let pipelineDisabled = false
  const filesystem: ContentOptions['filesystem'][] = []
  const inline: ContentOptions['inline'][] = []

  for (const options of optionsArray) {
    if (options.pipeline === false) {
      // Disables extraction only; other content sources are still collected.
      pipelineDisabled = true
    }
    else {
      // Falsy non-pattern values (`''`, `null`) are treated as undeclared; an
      // explicitly empty list is truthy and means "no constraint".
      const include = options.pipeline?.include
      const exclude = options.pipeline?.exclude
      if (include) {
        pipelineIncludesDeclared = true
        pipelineIncludes.push(include)
      }
      if (exclude) {
        pipelineExcludesDeclared = true
        pipelineExcludes.push(exclude)
      }
    }

    if (options.filesystem) {
      filesystem.push(options.filesystem)
    }
    if (options.inline) {
      inline.push(options.inline)
    }
  }

  const mergedContent: ContentOptions = {}

  if (pipelineDisabled) {
    mergedContent.pipeline = false
  }
  else {
    // Emit only declared keys so integrations can fall back to their defaults;
    // an explicit `[]` is meaningful and must not become the defaults (#5414).
    if (pipelineIncludesDeclared || pipelineExcludesDeclared) {
      mergedContent.pipeline = {
        ...(pipelineIncludesDeclared
          ? {
              include: uniq(mergeFilterPatterns(...pipelineIncludes)),
            }
          : {}),
        ...(pipelineExcludesDeclared
          ? {
              exclude: uniq(mergeFilterPatterns(...pipelineExcludes)),
            }
          : {}),
      }
    }
  }

  if (filesystem.length) {
    mergedContent.filesystem = uniq(filesystem.flat()) as ContentOptions['filesystem']
  }
  if (inline.length) {
    mergedContent.inline = uniq(inline.flat()) as ContentOptions['inline']
  }

  return mergedContent
}

/** Used when the config has no `sortLayers`. Compare with `config.sortLayers` to detect a custom one. */
export function defaultSortLayers(layers: string[]): string[] {
  return layers
}

export async function resolveConfig<Theme extends object = object>(
  userConfig: UserConfig<Theme> = {},
  defaults: UserConfigDefaults<Theme> = {},
): Promise<ResolvedConfig<Theme>> {
  const config = Object.assign({}, defaults, userConfig) as UserConfigDefaults<Theme>
  const hasPresets = config.presets != null && config.presets.length > 0

  let sortedPresets: Preset<Theme>[]
  let sources: (Preset<Theme> | UserConfigDefaults<Theme>)[]
  let sourcesReversed: (Preset<Theme> | UserConfigDefaults<Theme>)[]

  if (hasPresets) {
    const rawPresets = uniqueBy(
      (await Promise.all(config.presets!.flatMap(toArray).flatMap(resolvePresets))).flat(),
      (a, b) => a.name === b.name,
    )
    sortedPresets = [
      ...rawPresets.filter(p => p.enforce === 'pre'),
      ...rawPresets.filter(p => !p.enforce),
      ...rawPresets.filter(p => p.enforce === 'post'),
    ]
    sources = [...sortedPresets, config]
    sourcesReversed = [...sources].reverse()
  }
  else {
    sortedPresets = []
    sources = [config]
    sourcesReversed = sources
  }

  const singleSource = !hasPresets
  const layers = singleSource
    ? (config.layers
        ? Object.assign({}, DEFAULT_LAYERS, config.layers)
        : { ...DEFAULT_LAYERS })
    : Object.assign({}, DEFAULT_LAYERS, ...sources.map(i => i.layers))

  function getMerged<T extends 'rules' | 'blocklist' | 'variants' | 'extractors' | 'shortcuts' | 'preflights' | 'preprocess' | 'postprocess' | 'extendTheme' | 'safelist' | 'separators' | 'content' | 'transformers' | 'processors'>(key: T): ToArray<Required<UserConfig<Theme>>[T]> {
    if (singleSource) {
      const val = config[key]
      if (!val)
        return [] as any
      if (Array.isArray(val)) {
        const len = val.length
        if (len === 0)
          return [] as any
        if (len === 1)
          return [val[0]] as any
        if (len === 2) {
          return (val[0] === val[1]
            ? [val[0]]
            : [val[0], val[1]]) as any
        }
        return uniq(val) as any
      }
      return [val] as any
    }
    return uniq(sources.flatMap(p => toArray(p[key] || []) as any[])) as any
  }

  const extractors = getMerged('extractors')
  let extractorDefault = singleSource
    ? config.extractorDefault
    : sourcesReversed.find(i => i.extractorDefault !== undefined)?.extractorDefault
  if (extractorDefault === undefined)
    extractorDefault = extractorSplit
  if (extractorDefault && !extractors.includes(extractorDefault))
    extractors.unshift(extractorDefault)
  if (extractors.length > 1)
    extractors.sort((a, b) => (a.order || 0) - (b.order || 0))

  const variantApplyOrder = (singleSource
    ? config.variantApplyOrder
    : sourcesReversed.find(i => i.variantApplyOrder !== undefined)?.variantApplyOrder) ?? 'right-to-left'

  const propertyOrder = (singleSource
    ? config.propertyOrder
    : sourcesReversed.find(i => i.propertyOrder !== undefined)?.propertyOrder) ?? []

  const cssVarShorthand = sourcesReversed
    .find(i => i.cssVarShorthand !== undefined)
    ?.cssVarShorthand ?? false

  const variantOrder = singleSource
    ? config.variantOrder
    : sourcesReversed.find(i => i.variantOrder !== undefined)?.variantOrder

  const rules = getMerged('rules')
  const rulesSize = rules.length
  const rulesStaticMap: ResolvedConfig<Theme>['rulesStaticMap'] = {}
  const rulesDynamic: DynamicRule<Theme>[] = []

  for (let index = 0; index < rulesSize; index++) {
    const rule = rules[index]
    const meta = rule[2] ?? (rule[2] = {})
    meta.__index = index

    if (isStaticRule(rule)) {
      // Put static rules into the map for faster lookup
      const prefixOpt = meta.prefix
      if (prefixOpt == null) {
        rulesStaticMap[rule[0]] = rule
      }
      else if (Array.isArray(prefixOpt)) {
        for (let p = 0; p < prefixOpt.length; p++)
          rulesStaticMap[prefixOpt[p] + rule[0]] = rule
      }
      else {
        rulesStaticMap[prefixOpt + rule[0]] = rule
      }
    }
    else {
      rulesDynamic.push(rule)
    }
  }

  rulesDynamic.reverse()

  const autocomplete = singleSource && !config.autocomplete
    ? { templates: [], extractors: [], shorthands: {} }
    : {
        templates: uniq(sources.flatMap(p => toArray(p.autocomplete?.templates))),
        extractors: sources.flatMap(p => toArray(p.autocomplete?.extractors))
          .sort((a, b) => (a.order || 0) - (b.order || 0)),
        shorthands: mergeAutocompleteShorthands(sources.map(p => p.autocomplete?.shorthands || {})),
      }

  let separators = getMerged('separators')
  if (!separators.length)
    separators = [':', '-']

  const contents = getMerged('content')
  const content = contents.length
    ? mergeContentOptions(contents)
    : {}

  const rawVariants = getMerged('variants')
  const variants = rawVariants.length
    ? rawVariants.map(normalizeVariant).sort((a, b) => (a.order || 0) - (b.order || 0))
    : []

  const rawShortcuts = getMerged('shortcuts')
  const shortcuts = rawShortcuts.length
    ? resolveShortcuts(rawShortcuts).reverse()
    : []

  const rawTransformers = getMerged('transformers')
  const transformers = rawTransformers.length > 1
    ? uniqueBy(rawTransformers, (a, b) => a.name === b.name)
    : rawTransformers

  const rawProcessors = getMerged('processors')
  const processors = rawProcessors.length > 1
    ? uniqueBy(rawProcessors, (a, b) => a.name === b.name)
    : rawProcessors

  const theme = singleSource
    ? (config.theme
        ? clone(config.theme)
        : {} as Theme)
    : mergeThemes(sources.map(p => p.theme))

  const resolved: ResolvedConfig<Theme> = {
    mergeSelectors: true,
    warn: true,
    sortLayers: defaultSortLayers,
    ...config,
    blocklist: getMerged('blocklist'),
    presets: sortedPresets,
    envMode: config.envMode || 'build',
    shortcutsLayer: config.shortcutsLayer || 'shortcuts',
    layers,
    theme,
    rules,
    rulesSize,
    rulesDynamic,
    rulesStaticMap,
    preprocess: getMerged('preprocess'),
    postprocess: getMerged('postprocess'),
    preflights: getMerged('preflights'),
    autocomplete,
    variants,
    shortcuts,
    extractors,
    safelist: getMerged('safelist'),
    separators,
    variantApplyOrder,
    propertyOrder,
    cssVarShorthand,
    variantOrder,
    details: config.details ?? (config.envMode === 'dev'),
    content,
    transformers,
    processors,
  }

  const extendThemes = getMerged('extendTheme')
  for (let i = 0; i < extendThemes.length; i++)
    resolved.theme = extendThemes[i](resolved.theme, resolved) || resolved.theme

  for (let i = 0; i < sources.length; i++)
    sources[i]?.configResolved?.(resolved)

  return resolved
}

/**
 * Merge multiple configs into one, later ones have higher priority
 */
export function mergeConfigs<Theme extends object = object>(
  configs: UserConfig<Theme>[],
): UserConfig<Theme> {
  const maybeArrays = ['shortcuts', 'preprocess', 'postprocess']
  const config = configs.map(config => Object.entries(config)
    .reduce<UserConfig<Theme>>((acc, [key, value]) => ({
      ...acc,
      [key]: maybeArrays.includes(key)
        ? toArray(value)
        : value,
    }), {}))
    .reduce<UserConfig<Theme>>(({ theme: themeA, content: contentA, ...a }, { theme: themeB, content: contentB, ...b }) => {
      const c = mergeDeep<UserConfig<Theme>>(a, b, true)

      if (themeA || themeB)
        c.theme = mergeThemes([themeA, themeB])

      if (contentA || contentB)
        c.content = mergeContentOptions([contentA || {}, contentB || {}])

      return c
    }, {})
  return config
}

function mergeThemes<Theme extends object = object>(themes: (Theme | undefined)[]): Theme {
  return themes.map(theme => theme
    ? clone(theme)
    : {}).reduce<Theme>((a, b) => mergeDeep(a, b), {} as Theme)
}

function mergeAutocompleteShorthands(shorthands: Record<string, string | string[]>[]) {
  return shorthands.reduce<Record<string, string>>((a, b) => {
    const rs: Record<string, string> = {}
    for (const key in b) {
      const value = b[key]
      if (Array.isArray(value))
        rs[key] = `(${value.join('|')})`

      else
        rs[key] = value
    }
    return {
      ...a,
      ...rs,
    }
  }, {})
}

function mergeFilterPatterns(...filterPatterns: FilterPattern[]): Array<string | RegExp> {
  return filterPatterns.flatMap(flatternFilterPattern)
}

function flatternFilterPattern(pattern?: FilterPattern): Array<string | RegExp> {
  return Array.isArray(pattern)
    ? pattern
    : pattern
      ? [pattern] as Array<string | RegExp>
      : []
}

export function definePreset<Options extends object | undefined = undefined, Theme extends object = object>(preset: PresetFactory<Theme, Options>): PresetFactory<Theme, Options>
export function definePreset<Options extends object | undefined = undefined, Theme extends object = object>(preset: PresetFactoryAwaitable<Theme, Options>): PresetFactoryAwaitable<Theme, Options>
export function definePreset<Theme extends object = object>(preset: Preset<Theme>): Preset<Theme>
export function definePreset(preset: any) {
  return preset
}
