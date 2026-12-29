import type MagicString from 'magic-string'
import type { LoadConfigResult } from 'unconfig'
import type { UnoGenerator } from './generator'
import type { BetterMap, CountableSet } from './utils'

export type Awaitable<T> = T | Promise<T>
export type Arrayable<T> = T | T[]
export type ToArray<T> = T extends (infer U)[] ? U[] : T[]
export type ArgumentType<T> = T extends ((...args: infer A) => any) ? A : never
export type Shift<T> = T extends [_: any, ...args: infer A] ? A : never
export type RestArgs<T> = Shift<ArgumentType<T>>
export type DeepPartial<T> = { [P in keyof T]?: DeepPartial<T[P]> }
export type FlatObjectTuple<T> = { [K in keyof T]: T[K] }
export type PartialByKeys<T, K extends keyof T = keyof T> = FlatObjectTuple<Partial<Pick<T, Extract<keyof T, K>>> & Omit<T, K>>
export type RequiredByKey<T, K extends keyof T = keyof T> = FlatObjectTuple<Required<Pick<T, Extract<keyof T, K>>> & Omit<T, K>>

export type CSSObject = Record<string, string | number | undefined>
/**
 * [property, value, operators?]
 *
 * - operators: Used to perform specific operations on value or property.
 */
export type CSSEntry = [string, string | number | undefined, Arrayable<string>?]
export type CSSEntries = CSSEntry[]

export type CSSObjectInput = CSSObject | Partial<ControlSymbolsValue>
export type CSSEntriesInput = (CSSEntry | ControlSymbolsEntry)[]
export type CSSValueInput = CSSObjectInput | CSSEntriesInput | CSSValue

export type PresetOptions = Record<string, any>

export interface RuleContext<Theme extends object = object> {
  /**
   * Unprocessed selector from user input.
   * Useful for generating CSS rule.
   */
  rawSelector: string
  /**
   * Current selector for rule matching
   */
  currentSelector: string
  /**
   * UnoCSS generator instance
   */
  generator: UnoGenerator<Theme>
  /**
   * Symbols for special handling
   */
  symbols: ControlSymbols
  /**
   * The theme object
   */
  theme: Theme
  /**
   * Matched variants handlers for this rule.
   */
  variantHandlers: VariantHandler[]
  /**
   * The result of variant matching.
   */
  variantMatch: VariantMatchedResult<Theme>
  /**
   * Construct a custom CSS rule.
   * Variants and selector escaping will be handled automatically.
   */
  constructCSS: (body: CSSEntries | CSSObject, overrideSelector?: string) => string
  /**
   * Available only when `details` option is enabled.
   */
  rules?: Rule<Theme>[]
  /**
   * Available only when `details` option is enabled.
   */
  shortcuts?: Shortcut<Theme>[]
  /**
   * Available only when `details` option is enabled.
   */
  variants?: Variant<Theme>[]
}

declare const SymbolShortcutsNoMerge: unique symbol
declare const SymbolNoMerge: unique symbol
declare const SymbolNoScope: unique symbol
declare const SymbolVariants: unique symbol
declare const SymbolParent: unique symbol
declare const SymbolSelector: unique symbol
declare const SymbolLayer: unique symbol
declare const SymbolSort: unique symbol
declare const SymbolBody: unique symbol

export interface ControlSymbols {
  /**
   * Prevent merging in shortcuts
   */
  shortcutsNoMerge: typeof SymbolShortcutsNoMerge
  /**
   * Prevent merging in rules
   */
  noMerge: typeof SymbolNoMerge
  /**
   * Prevent applying the `scope` option to this rule/selector
   */
  noScope: typeof SymbolNoScope
  /**
   * Additional variants applied to this rule
   */
  variants: typeof SymbolVariants
  /**
   * Parent selector (`@media`, `@supports`, etc.)
   */
  parent: typeof SymbolParent
  /**
   * Selector modifier
   */
  selector: typeof SymbolSelector
  /**
   * Layer modifier
   */
  layer: typeof SymbolLayer
  /**
   * Sort modifier
   */
  sort: typeof SymbolSort
  /**
   * Custom css body modifier
   */
  body: typeof SymbolBody
}

export interface ControlSymbolsValue {
  [SymbolShortcutsNoMerge]: true
  [SymbolNoMerge]: true
  [SymbolNoScope]: true
  // `any` erases the theme generic, which this non-generic interface cannot carry
  [SymbolVariants]: VariantHandler[] | ((handlers: VariantHandler[], context: RuleContext<any>) => VariantHandler[])
  [SymbolParent]: string
  [SymbolSelector]: (selector: string) => string
  [SymbolLayer]: string
  [SymbolSort]: number | string
  [SymbolBody]: string
}

export type ObjectToEntry<T> = { [K in keyof T]: [K, T[K]] }[keyof T]

export type ControlSymbolsEntry = ObjectToEntry<ControlSymbolsValue>

export interface VariantContext<Theme extends object = object> {
  /**
   * Unprocessed selector from user input.
   */
  rawSelector: string
  /**
   * UnoCSS generator instance
   */
  generator: UnoGenerator<Theme>
  /**
   * The theme object
   */
  theme: Theme
}

export interface ExtractorContext {
  readonly original: string
  code: string
  id?: string
  extracted: Set<string> | CountableSet<string>
  envMode?: 'dev' | 'build'
}

export interface BaseContext<Theme extends object = object> {
  /**
   * UnoCSS generator instance
   */
  generator: UnoGenerator<Theme>
  /**
   * The theme object
   */
  theme: Theme
}

export interface PreflightContext<Theme extends object = object> extends BaseContext<Theme> { }

export interface SafeListContext<Theme extends object = object> extends BaseContext<Theme> { }

export interface Extractor {
  name: string
  order?: number
  /**
   * Extract the code and return a list of selectors.
   *
   * Return `undefined` to skip this extractor.
   */
  extract?: (ctx: ExtractorContext) => Awaitable<Set<string> | CountableSet<string> | string[] | undefined | void>
}

export interface RuleMeta {
  /**
   * The layer name of this rule.
   * @default 'default'
   */
  layer?: string

  /**
   * Option to not merge this selector even if the body are the same.
   * @default false
   */
  noMerge?: boolean

  /**
   * Option to not apply scope to this selector.
   * @default false
   */
  noScope?: boolean

  /**
   * Fine tune sort
   *
   * A number only orders between the utilities of the same rule, as the last tiebreak after the
   * token and the rule index. A property name anchors the utility to that property in
   * `propertyOrder`, which places it anywhere in the layer.
   */
  sort?: number | string

  /**
   * Templates to provide autocomplete suggestions
   */
  autocomplete?: Arrayable<AutoCompleteTemplate>

  /**
   * Matching prefix before this util
   */
  prefix?: string | string[]

  /**
   * Internal rules will only be matched for shortcuts but not the user code.
   * @default false
   */
  internal?: boolean

  /**
   * Store the hash of the rule boy
   *
   * @internal
   * @private
   */
  __hash?: string

  /**
   * Internal index of the rulelist
   * @internal
   * @private
   */
  __index?: number

  /**
   * Custom metadata
   */
  custom?: Record<string, any>
}

export type CSSValue = CSSObject | CSSEntries
export type CSSValues = CSSValue | CSSValue[]

export type DynamicMatcher<Theme extends object = object>
  = (
    match: RegExpMatchArray,
    context: Readonly<RuleContext<Theme>>,
  ) =>
    | Awaitable<CSSValueInput | string | (CSSValueInput | string)[] | undefined>
    | Generator<CSSValueInput | string | undefined>
    | AsyncGenerator<CSSValueInput | string | undefined>

export type DynamicRule<Theme extends object = object> = [RegExp, DynamicMatcher<Theme>, RuleMeta?]
export type StaticRule = [string, CSSObject | CSSEntries | (CSSValueInput | string)[], RuleMeta?]
export type Rule<Theme extends object = object> = DynamicRule<Theme> | StaticRule

export type DynamicShortcutMatcher<Theme extends object = object> = ((match: RegExpMatchArray, context: Readonly<RuleContext<Theme>>) => (string | ShortcutValue[] | undefined))

export type StaticShortcut = [string, string | ShortcutValue[], RuleMeta?]
export type StaticShortcutMap = Record<string, string | ShortcutValue[]>
export type DynamicShortcut<Theme extends object = object> = [RegExp, DynamicShortcutMatcher<Theme>, RuleMeta?]
export type UserShortcuts<Theme extends object = object> = StaticShortcutMap | (StaticShortcut | DynamicShortcut<Theme> | StaticShortcutMap)[]
export type Shortcut<Theme extends object = object> = StaticShortcut | DynamicShortcut<Theme>
export interface ShortcutInlineValue { handles: VariantHandler[], value: ShortcutValue }
export type ShortcutValue = string | CSSValue

export type FilterPattern = ReadonlyArray<string | RegExp> | string | RegExp | null

export interface Preflight<Theme extends object = object> {
  getCSS: (context: PreflightContext<Theme>) => Promise<string | undefined> | string | undefined
  layer?: string
}

export interface BlocklistMeta {
  /**
   * Custom message to show why this selector is blocked.
   */
  message?: string | ((selector: string) => string)
}
export type BlocklistValue = string | RegExp | ((selector: string) => boolean | null | undefined)
export type BlocklistRule = BlocklistValue | [BlocklistValue, BlocklistMeta]

export interface VariantHandlerContext {
  /**
   * Rewrite the output selector. Often be used to append parents.
   */
  prefix: string
  /**
   * Rewrite the output selector. Often be used to append pseudo classes.
   */
  selector: string
  /**
   * Rewrite the output selector. Often be used to append pseudo elements.
   */
  pseudo: string
  /**
   * Rewrite the output css body. The input come in [key,value][] pairs.
   */
  entries: CSSEntries
  /**
   * Provide a parent selector(e.g. media query) to the output css.
   */
  parent?: string
  /**
   * Provide order to the `parent` parent selector within layer.
   */
  parentOrder?: number
  /**
   * Override layer to the output css.
   */
  layer?: string
  /**
   * Position the variant gives the utilities it applies to. It is kept apart from the rule's own
   * `RuleMeta.sort`.
   */
  sort?: number
  /**
   * Option to not merge the resulting entries even if the body are the same.
   * @default false
   */
  noMerge?: boolean
  /**
   * Identifies the application of the variants to a utility. It is unique for each utility and
   * kept across the handlers, so a variant can use it as a `WeakMap` key to share state with
   * the handlers applied after it.
   */
  application?: object
}

export interface VariantHandler {
  /**
   * Callback to process the handler.
   */
  handle?: (input: VariantHandlerContext, next: (input: VariantHandlerContext) => VariantHandlerContext) => VariantHandlerContext
  /**
   * The result rewritten selector for the next round of matching
   */
  matcher?: string
  /**
   * Order in which the variant is applied to selector.
   */
  order?: number
  /**
   * Rewrite the output selector. Often be used to append pseudo classes or parents.
   */
  selector?: (input: string, body: CSSEntries) => string | undefined
  /**
   * Rewrite the output css body. The input come in [key,value][] pairs.
   */
  body?: (body: CSSEntries) => CSSEntries | undefined
  /**
   * Provide a parent selector(e.g. media query) to the output css.
   */
  parent?: string | [string, number] | undefined
  /**
   * Position the variant gives the utilities it applies to. It is kept apart from the rule's own
   * `RuleMeta.sort`.
   */
  sort?: number
  /**
   * The matched value of a functional variant (`aria-busy` → `busy`, `supports-[display:grid]` →
   * `display:grid`). Values of one variant sort the way Tailwind sorts its parsed variants:
   * named values before arbitrary ones, then by value text.
   */
  variantValue?: VariantValue
  /**
   * Override layer to the output css.
   */
  layer?: string | undefined
}

export interface VariantValue {
  kind: 'named' | 'arbitrary'
  value: string
}

export type VariantFunction<Theme extends object = object> = (matcher: string, context: Readonly<VariantContext<Theme>>) => Awaitable<string | VariantHandler | VariantHandler[] | undefined>

/**
 * Optional prefilter hints used by the engine to skip invoking a variant's `match`
 * function when a candidate token cannot possibly match.
 *
 * Hints must be sound (never reject a token that `match` would accept); omitting
 * `matchHint` always falls back to running `match` unconditionally.
 */
export interface MatchHint {
  /**
   * Allowed ASCII first characters of the candidate token.
   */
  startChars?: string
  /**
   * Exact literal prefix required at the start of the candidate token.
   */
  prefix?: string
  /**
   * Literal substring that must appear somewhere in the candidate token.
   */
  includes?: string
  /**
   * Candidate token must contain at least one of these literal substrings.
   */
  includesAny?: string[]
  /**
   * If true, the candidate token must contain at least one configured separator.
   */
  requiresSeparator?: boolean
}

export interface VariantObject<Theme extends object = object> {
  /**
   * The name of the variant.
   */
  name?: string
  /**
   * The entry function to match and rewrite the selector for further processing.
   */
  match: VariantFunction<Theme>
  /**
   * Sort for when the match is applied.
   */
  order?: number

  /**
   * Allows this variant to be used more than once in matching a single rule
   *
   * @default false
   */
  multiPass?: boolean

  /**
   * Custom function for auto complete
   */
  autocomplete?: Arrayable<AutoCompleteFunction | AutoCompleteTemplate>

  /**
   * Optional prefilter hints for fast variant dispatch.
   */
  matchHint?: MatchHint
}

export type Variant<Theme extends object = object> = VariantFunction<Theme> | VariantObject<Theme>

export type Preprocessor = (matcher: string) => string | undefined
export type Postprocessor = (util: UtilObject) => void | UtilObject | (UtilObject | null | undefined)[]
export type ThemeExtender<Theme extends object = object> = (theme: Theme, config: Readonly<ResolvedConfig<Theme>>) => Theme | void

export interface ConfigBase<Theme extends object = object> {
  /**
   * Rules to generate CSS utilities.
   *
   * Later entries have higher priority.
   */
  rules?: Rule<Theme>[]

  /**
   * Variant separator
   *
   * @default [':', '-']
   */
  separators?: Arrayable<string>

  /**
   * The order in which stacked variants are applied to a utility.
   *
   * - `right-to-left`: the rightmost variant is applied to the selector first,
   *   e.g. `hover:*:p-2` generates `.hover\:\*\:p-2 > *:hover`.
   * - `left-to-right`: variants are applied in the order they are written, like Tailwind CSS v4,
   *   e.g. `hover:*:p-2` generates `.hover\:\*\:p-2:hover > *`.
   *
   * The handlers injected by the rules (`symbols.parent`, `symbols.variants`, ...) are applied
   * before the variants of the utility in both orders.
   * Presets can set this option, the user config takes precedence.
   *
   * @default 'right-to-left'
   */
  variantApplyOrder?: 'right-to-left' | 'left-to-right'

  /**
   * Keep the CSS variable shorthand `bg-(--primary)` intact when expanding variant groups,
   * instead of reading `(--primary)` as a group (`bg---primary`).
   *
   * Used by `transformerVariantGroup` and the ESLint `order` rule.
   * Presets can set this option, the user config takes precedence.
   *
   * @default false
   */
  cssVarShorthand?: boolean

  /**
   * Variants that preprocess the selectors,
   * having the ability to rewrite the CSS object.
   */
  variants?: Variant<Theme>[]

  /**
   * Similar to Windi CSS's shortcuts,
   * allows you have create new utilities by combining existing ones.
   *
   * Later entries have higher priority.
   */
  shortcuts?: UserShortcuts<Theme>

  /**
   * Rules to exclude the selectors for your design system (to narrow down the possibilities).
   * Combining `warnExcluded` options it can also help you identify wrong usages.
   */
  blocklist?: BlocklistRule[]

  /**
   * Utilities that always been included
   */
  safelist?: (string | ((context: SafeListContext<Theme>) => Arrayable<string>))[]

  /**
   * Extractors to handle the source file and outputs possible classes/selectors
   * Can be language-aware.
   */
  extractors?: Extractor[]

  /**
   * Default extractor that are always applied.
   * By default it split the source code by whitespace and quotes.
   *
   * It maybe be replaced by preset or user config,
   * only one default extractor can be presented,
   * later one will override the previous one.
   *
   * Pass `null` or `false` to disable the default extractor.
   *
   * @see https://github.com/unocss/unocss/blob/main/packages-engine/core/src/extractors/split.ts
   * @default import('@unocss/core').defaultExtractor
   */
  extractorDefault?: Extractor | null | false

  /**
   * Raw CSS injections.
   */
  preflights?: Preflight<Theme>[]

  /**
   * Theme object for shared configuration between rules
   */
  theme?: Theme

  /**
   * Layer orders. Default to 0.
   */
  layers?: Record<string, number>

  /**
   * Output the internal layers as CSS Cascade Layers.
   */
  outputToCssLayers?: boolean | OutputCssLayersOptions

  /**
   * Custom function to sort layers.
   */
  sortLayers?: (layers: string[]) => string[]

  /**
   * Order of CSS properties used to sort the generated CSS.
   *
   * A utility is placed by the properties it declares, not by where its rule is defined; a property
   * missing from the list adds no position, and a utility that declares only unlisted properties is
   * emitted last. Empty by default, so a preset opts in.
   */
  propertyOrder?: string[]

  /**
   * Whether carrying a variant moves a utility in the generated order.
   *
   * `true` orders utilities by the position of their variants in `config.variants`, the way
   * Tailwind's variant mask works: two different variants have a defined order, and a utility with
   * stacked variants lands after any of its members. Unset by default, so a preset opts in; `false`
   * keeps the rule order of a preset that turns it on.
   */
  variantOrder?: boolean

  /**
   * Preprocess the incoming utilities, return falsy value to exclude
   */
  preprocess?: Arrayable<Preprocessor>

  /**
   * Postprocess the generate utils object
   */
  postprocess?: Arrayable<Postprocessor>

  /**
   * Custom functions mutate the theme object.
   *
   * It's also possible to return a new theme object to completely replace the original one.
   */
  extendTheme?: Arrayable<ThemeExtender<Theme>>

  /**
   * Presets
   */
  presets?: (PresetOrFactoryAwaitable<Theme> | PresetOrFactoryAwaitable<Theme>[])[]

  /**
   * Additional options for auto complete
   */
  autocomplete?: {
    /**
     * Custom functions / templates to provide autocomplete suggestions
     */
    templates?: Arrayable<AutoCompleteFunction | AutoCompleteTemplate>
    /**
     * Custom extractors to pickup possible classes and
     * transform class-name style suggestions to the correct format
     */
    extractors?: Arrayable<AutoCompleteExtractor>

    /**
     * Custom shorthands to provide autocomplete suggestions.
     * if values is an array, it will be joined with `|` and wrapped with `()`
     */
    shorthands?: Record<string, string | string[]>
  }

  /**
   * Hook to modify the resolved config.
   *
   * First presets runs first and the user config
   */
  configResolved?: (config: ResolvedConfig<Theme>) => void

  /**
   * Expose internal details for debugging / inspecting
   *
   * Added `rules`, `shortcuts`, `variants` to the context and expose the context object in `StringifiedUtil`
   *
   * You don't usually need to set this.
   *
   * @default `true` when `envMode` is `dev`, otherwise `false`
   */
  details?: boolean

  /**
   * Options for sources to be extracted as utilities usages.
   *
   */
  content?: ContentOptions

  /**
   * Custom transformers to the source code.
   */
  transformers?: SourceCodeTransformer[]

  /**
   * Processors to transform generated CSS layers before they are exposed.
   */
  processors?: CSSProcessor<Theme>[]
}

export interface OutputCssLayersOptions {

  /**
   * Specify the css layer that the internal layer should be output to.
   *
   * Return `null` to specify that the layer should not be output to any css layer.
   */
  cssLayerName?: (internalLayer: string) => string | undefined | null

  /**
   * Force output all css layers, even if they are not used.
   *
   * @example `@layer theme, preflights, [unused-layer], default;`
   */
  allLayers?: boolean
}

export type AutoCompleteTemplate = string
export type AutoCompleteFunction = (input: string) => Awaitable<string[]>

export interface AutoCompleteExtractorContext {
  content: string
  cursor: number
}

export interface Replacement {
  /**
   * The range of the original text
   */
  start: number
  end: number
  /**
   * The text used to replace
   */
  replacement: string
}

export interface SuggestResult {
  /**
   * The generated suggestions
   *
   * `[original, formatted]`
   */
  suggestions: [string, string][]
  /**
   * The function to convert the selected suggestion back.
   * Needs to pass in the original one.
   */
  resolveReplacement: (suggestion: string) => Replacement
}

export interface AutoCompleteExtractorResult {
  /**
   * The extracted string
   */
  extracted: string
  /**
   * The function to convert the selected suggestion back
   */
  resolveReplacement: (suggestion: string) => Replacement
  /**
   * The function to format suggestions
   */
  transformSuggestions?: (suggestions: string[]) => string[]
}

export interface AutoCompleteExtractor {
  name: string
  extract: (context: AutoCompleteExtractorContext) => Awaitable<AutoCompleteExtractorResult | null>
  order?: number
}

export interface Preset<Theme extends object = object> extends ConfigBase<Theme> {
  name: string
  /**
   * Enforce the preset to be applied before or after other presets
   */
  enforce?: 'pre' | 'post'
  /**
   * Preset options for other tools like IDE to consume
   */
  options?: PresetOptions
  /**
   * Apply prefix to all utilities and shortcuts
   */
  prefix?: string | string[]
  /**
   * Apply layer to all utilities and shortcuts
   */
  layer?: string
  /**
   * Custom API endpoint for cross-preset communication
   */
  api?: any
  /**
   * Custom metadata for the preset
   */
  meta?: Record<string, any>

  /**
   * Documentation URL for the preset
   */
  docs?: string
}

export type PresetFactory<Theme extends object = object, PresetOptions extends object | undefined = undefined> = (options?: PresetOptions) => Preset<Theme>

export type PresetFactoryAwaitable<Theme extends object = object, PresetOptions extends object | undefined = undefined> = (options?: PresetOptions) => Awaitable<Preset<Theme>>

export type PresetOrFactory<Theme extends object = object> = Preset<Theme> | PresetFactory<Theme, any>

export type PresetOrFactoryAwaitable<Theme extends object = object> = PresetOrFactory<Theme> | Promise<Preset<Theme>> | PresetFactoryAwaitable<Theme>

export interface GeneratorOptions {
  /**
   * Merge utilities with the exact same body to save the file size
   *
   * @default true
   */
  mergeSelectors?: boolean

  /**
   * Emit warning when matched selectors are presented in blocklist
   *
   * @default true
   */
  warn?: boolean
}

export interface UserOnlyOptions<Theme extends object = object> {
  /**
   * The theme object, will be merged with the theme provides by presets
   */
  theme?: Theme

  /**
   * Layout name of shortcuts
   *
   * @default 'shortcuts'
   */
  shortcutsLayer?: string

  /**
   * Environment mode
   *
   * @default 'build'
   */
  envMode?: 'dev' | 'build'

  /**
   * legacy.renderModernChunks need to be consistent with @vitejs/plugin-legacy
   */
  legacy?: {
    renderModernChunks: boolean
  }

  /**
   * Custom prefix for virtual modules
   *
   * @default '__uno'
   */
  virtualModulePrefix?: string
}

/**
 * For unocss-cli config
 */
export interface CliOptions {
  cli?: {
    entry?: Arrayable<CliEntryItem>
  }
}

export interface UnocssPluginContext<Config extends UserConfig = UserConfig> {
  /**
   * Singleton promise for config loading
   */
  ready: Promise<LoadConfigResult<Config>>
  /**
   * The UnoCSS generator instance. Should be used after `ready` resolved.
   */
  uno: UnoGenerator
  /**
   * All tokens scanned
   */
  tokens: Set<string>
  /**
   * Map for all module's raw content
   */
  modules: BetterMap<string, string>
  /**
   * Module IDs that been affected by UnoCSS
   */
  affectedModules: Set<string>

  /**
   *  Pending promises
   */
  tasks: Promise<any>[]
  /**
   * Await all pending tasks
   */
  flushTasks: () => Promise<any>

  filter: (code: string, id: string) => boolean
  extract: (code: string, id?: string) => Promise<void>

  reloadConfig: () => Promise<LoadConfigResult<Config>>
  getConfig: () => Promise<Config>
  onReload: (fn: () => void) => void

  invalidate: () => void
  onInvalidate: (fn: () => void) => void

  root: string
  updateRoot: (root: string) => Promise<LoadConfigResult<Config>>
  getConfigFileList: () => string[]

  /**
   * Get regexes to match virtual module ids
   */
  getVMPRegexes: () => Promise<{ prefix: string, RESOLVED_ID_WITH_QUERY_RE: RegExp, RESOLVED_ID_RE: RegExp }>
}

export interface SourceMap {
  file?: string
  mappings?: string
  names?: string[]
  sources?: string[]
  sourcesContent?: string[]
  version?: number
}

export interface HighlightAnnotation {
  offset: number
  length: number
  className: string
}

export type SourceCodeTransformerEnforce = 'pre' | 'post' | 'default'

export interface SourceCodeTransformer {
  name: string
  /**
   * Documentation URL for the transformer
   */
  docs?: string
  /**
   * The order of transformer
   */
  enforce?: SourceCodeTransformerEnforce
  /**
   * Custom id filter, if not provided, the extraction filter will be applied
   */
  idFilter?: (id: string) => boolean
  /**
   * Cheap source filter evaluated before creating a MagicString instance.
   *
   * It must return true for every source the transformer may modify.
   */
  codeFilter?: (code: string, id: string) => boolean
  /**
   * The transform function
   */
  transform: (
    code: MagicString,
    id: string,
    ctx: UnocssPluginContext,
  ) => Awaitable<{ highlightAnnotations?: HighlightAnnotation[] } | void>
}

export interface CSSProcessorContext<Theme extends object = object> {
  /**
   * The current CSS layer being processed.
   */
  layer: string
  /**
   * The theme object
   */
  theme: Theme
  /**
   * Environment mode
   *
   * @default 'build'
   */
  envMode: 'dev' | 'build'
}

export interface CSSProcessor<Theme extends object = object> {
  name: string
  order?: number
  process: (css: string, context: CSSProcessorContext<Theme>) => Awaitable<string>
}

export interface ContentOptions {
  /**
   * Glob patterns to extract from the file system, in addition to other content sources.
   *
   * Resolved against both the project root and the build tool root; backslashes
   * (for example from `path.join()`) are normalized to `/`.
   *
   * In dev mode, the files will be watched and trigger HMR.
   *
   * @default []
   */
  filesystem?: string[]

  /**
   * Inline text to be extracted
   */
  inline?: (string | { code: string, id?: string } | (() => Awaitable<string | { code: string, id?: string }>))[]

  /**
   * Filters to determine whether to extract certain modules from the build tools' transformation pipeline.
   *
   * Used by the Vite (all modes), Webpack and Rollup integrations and the language server.
   *
   * Undeclared `include`/`exclude` options fall back to their defaults, also
   * after configs are merged with `mergeConfigs()`.
   *
   * Set `false` to disable.
   */
  pipeline?: false | {
    /**
     * Patterns that filter the files being extracted.
     * Supports regular expressions and `picomatch` glob patterns.
     *
     * Replaces the defaults instead of extending them; an empty array imposes no
     * constraint.
     *
     * By default, `.ts` and `.js` files are NOT extracted.
     *
     * @see https://www.npmjs.com/package/picomatch
     * @default [/\.(vue|svelte|[jt]sx|vine.ts|mdx?|astro|elm|php|phtml|marko|html)($|\?)/]
     */
    include?: FilterPattern

    /**
     * Patterns that filter the files NOT being extracted.
     * Supports regular expressions and `picomatch` glob patterns.
     *
     * Replaces the defaults instead of extending them; an empty array excludes
     * nothing. By default only CSS files are excluded — `node_modules` and `dist`
     * are still extracted.
     *
     * @see https://www.npmjs.com/package/picomatch
     * @default [/\.(css|postcss|sass|scss|less|stylus|styl)($|\?)/]
     */
    exclude?: FilterPattern
  }
}

/**
 * For other modules to aggregate the options
 */
export interface PluginOptions {
  /**
   * Load from configs files
   *
   * set `false` to disable
   */
  configFile?: string | false

  /**
   * List of files that will also trigger config reloads
   */
  configDeps?: string[]

  /**
   * Custom transformers to the source code
   */
  transformers?: SourceCodeTransformer[]

  /**
   * Options for sources to be extracted as utilities usages
   *
   * Supported sources:
   * - `filesystem` - extract from file system
   * - `inline` - extract from plain inline text
   * - `pipeline` - extract from build tools' transformation pipeline, such as Vite and Webpack
   *
   * The usage extracted from each source will be **merged** together.
   */
  content?: ContentOptions
}

export interface UserConfig<Theme extends object = object> extends ConfigBase<Theme>, UserOnlyOptions<Theme>, GeneratorOptions, PluginOptions, CliOptions { }
export interface UserConfigDefaults<Theme extends object = object> extends ConfigBase<Theme>, UserOnlyOptions<Theme> { }

export interface ResolvedConfig<Theme extends object = object> extends Omit<
  RequiredByKey<UserConfig<Theme>, 'mergeSelectors' | 'theme' | 'rules' | 'variants' | 'layers' | 'extractors' | 'blocklist' | 'safelist' | 'preflights' | 'sortLayers' | 'variantApplyOrder' | 'propertyOrder'>,
  'rules' | 'shortcuts' | 'autocomplete' | 'presets'
> {
  presets: Preset<Theme>[]
  shortcuts: Shortcut<Theme>[]
  variants: VariantObject<Theme>[]
  preprocess: Preprocessor[]
  postprocess: Postprocessor[]
  rulesSize: number
  rules: readonly Rule<Theme>[]
  rulesDynamic: readonly DynamicRule<Theme>[]
  /**
   * Prefilter for dynamic rules.
   * @internal
   */
  rulesDynamicFilter?: {
    fallback: readonly DynamicRule<Theme>[]
    filters: readonly RegExp[]
  }
  rulesStaticMap: Record<string, StaticRule | undefined>
  autocomplete: {
    templates: (AutoCompleteFunction | AutoCompleteTemplate)[]
    extractors: AutoCompleteExtractor[]
    shorthands: Record<string, string>
  }
  separators: string[]
}

export interface GenerateResult<T = Set<string>> {
  css: string
  layers: string[]
  getLayer: (name?: string) => string | undefined
  getLayers: (includes?: string[], excludes?: string[]) => string
  setLayer: (layer: string, callback: (content: string) => Promise<string>) => Promise<string>
  matched: T
}

export type VariantMatchedResult<Theme extends object = object> = [
  raw: string,
  current: string,
  variantHandlers: VariantHandler[],
  variants: Set<Variant<Theme>>,
]

export type ParsedUtil = readonly [
  index: number,
  raw: string,
  entries: CSSEntries,
  meta: RuleMeta | undefined,
  variantHandlers: VariantHandler[],
]

export type RawUtil = readonly [
  index: number,
  rawCSS: string,
  meta: RuleMeta | undefined,
]

export type StringifiedUtil<Theme extends object = object> = readonly [
  index: number,
  selector: string | undefined,
  body: string,
  parent: string | undefined,
  meta: RuleMeta | undefined,
  context: RuleContext<Theme> | undefined,
  noMerge: boolean | undefined,
]

export type PreparedRule = readonly [
  selector: [string, number][],
  body: string,
  noMerge: boolean,
]

export interface CliEntryItem {
  patterns: string[]
  outFile: string
  /**
   * Whether to rewrite the transformed utilities.
   *
   * - For css: if rewrite is true, it will not generate a new file, but directly modify the original file content.
   * - For other files: if rewrite is true, it replaces the original file with the transformed content.
   *
   * @default false
   */
  rewrite?: boolean

  /**
   * Whether to output CSS files scanned from patterns to outFile
   *
   * - false: Do not output CSS files
   * - true: Transform and output scanned CSS file contents to outFile
   * - 'multi': Output each CSS file separately with filename format `${originFile}-[hash]`
   * - 'single': Merge multiple CSS files into one output file named `outFile-merged.css`
   *
   * @default true
   */
  splitCss?: boolean | 'multi' | 'single'
}

export interface UtilObject {
  selector: string
  entries: CSSEntries
  parent: string | undefined
  layer: string | undefined
  /** Position contributed by the applied variant handlers, not the rule's `RuleMeta.sort`. */
  sort: number | undefined
  noMerge: boolean | undefined
}

/**
 * Returned from `uno.generate()` when `extendedInfo` option is enabled.
 */
export interface ExtendedTokenInfo<Theme extends object = object> {
  /**
   * Stringified util data
   */
  data: StringifiedUtil<Theme>[]
  /**
   * Return -1 if the data structure is not countable
   */
  count: number
}

export interface GenerateOptions<T extends boolean> {
  /**
   * Filepath of the file being processed.
   */
  id?: string

  /**
   * Generate preflights (if defined)
   *
   * @default true
   */
  preflights?: boolean

  /**
   * Includes safelist
   */
  safelist?: boolean

  /**
   * Generate minified CSS
   * @default false
   */
  minify?: boolean

  /**
   * @experimental
   */
  scope?: string

  /**
   * If return extended "matched" with payload and count
   */
  extendedInfo?: T
}
