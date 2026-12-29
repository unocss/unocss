import type { SortKey, VariantPosition } from './ordering'
import type { ParentAncestry } from './ordering/blocks'
import type { SortKeyCarrier, VariantIndexCarrier, VariantSortCarrier } from './ordering/symbols'
import type { BlocklistMeta, BlocklistRule, BlocklistValue, ControlSymbols, ControlSymbolsEntry, CSSEntries, CSSEntriesInput, CSSEntry, CSSObject, CSSProcessorContext, CSSValueInput, DynamicRule, ExtendedTokenInfo, ExtractorContext, GenerateOptions, GenerateResult, ParsedUtil, PreflightContext, PreparedRule, RawUtil, ResolvedConfig, Rule, RuleContext, RuleMeta, SafeListContext, Shortcut, ShortcutInlineValue, ShortcutValue, StringifiedUtil, UserConfig, UserConfigDefaults, UtilObject, Variant, VariantContext, VariantHandler, VariantHandlerContext, VariantMatchedResult, VariantObject } from './types'
import { version } from '../package.json'
import { resolveConfig } from './config'
import { LAYER_DEFAULT, LAYER_PREFLIGHTS } from './constants'
import { LayerOrder } from './ordering/blocks'
import { compareUtils, createPropertyIndex, normalizePositions, readSortKey, VARIANT_SORT_SCALE, variantSortOf } from './ordering/key'
import { isStructuralHandler, SORT_KEY, VARIANT_INDEX, VARIANT_SORT } from './ordering/symbols'
import { BetterMap, CountableSet, e, entriesToCss, expandVariantGroup, isCountableSet, isRawUtil, isStaticShortcut, isString, noop, normalizeCSSEntries, normalizeCSSValues, notNull, toArray, TwoKeyMap, uniq, VirtualKey, warnOnce } from './utils'
import { compare } from './utils/compare'
import { createNanoEvents } from './utils/events'
import { getDynamicRuleDispatch, getShortcutDispatch } from './utils/rule-dispatch'
import { getVariantDispatch, hasAnySeparator, matchesCompiledVariant } from './utils/variant-dispatch'

const VENDOR_PSEUDO_PREFIX_RE = /^-(?:webkit|moz|ms|o|khtml)-/i

/**
 * Returns true if the CSS selector contains an unescaped vendor-prefixed pseudo-class
 * or pseudo-element (e.g. `::-webkit-slider-thumb`, `::-moz-range-track`, `:-ms-input-placeholder`).
 * Combining such selectors into a comma-separated selector list causes browsers that do not
 * recognize one vendor pseudo to drop the entire rule.
 */
function hasVendorPrefixedPseudoSelector(selector: string): boolean {
  if (!selector.includes(':-'))
    return false

  let quote: string | null = null
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (quote) {
      if (ch === quote)
        quote = null
      continue
    }
    if (ch === '"' || ch === '\'') {
      quote = ch
      continue
    }
    if (ch === ':') {
      let start = i + 1
      if (selector[start] === ':')
        start++
      if (VENDOR_PSEUDO_PREFIX_RE.test(selector.slice(start)))
        return true
    }
  }
  return false
}

export const symbols: ControlSymbols = {
  shortcutsNoMerge: '$$symbol-shortcut-no-merge' as unknown as ControlSymbols['shortcutsNoMerge'],
  noMerge: '$$symbol-no-merge' as unknown as ControlSymbols['noMerge'],
  noScope: '$$symbol-no-scope' as unknown as ControlSymbols['noScope'],
  variants: '$$symbol-variants' as unknown as ControlSymbols['variants'],
  parent: '$$symbol-parent' as unknown as ControlSymbols['parent'],
  selector: '$$symbol-selector' as unknown as ControlSymbols['selector'],
  layer: '$$symbol-layer' as unknown as ControlSymbols['layer'],
  sort: '$$symbol-sort' as unknown as ControlSymbols['sort'],
  body: '$$symbol-body' as unknown as ControlSymbols['body'],
}

// Chosen from benchmarks on a 24k-token project: 4096 retained most of the
// benefit of smaller batches, outperformed 8192, and keeps smaller generations
// on the existing single-batch path. This limits event-loop pressure rather
// than CPU parallelism, so it is intentionally not based on the CPU count.
const TOKEN_PARSE_BATCH_SIZE = 4096

const PREFIX_INDEX_DEPTH = 4

const { exec: nativeExec, [Symbol.match]: nativeMatch } = RegExp.prototype

/** Whether matching the same input again can give another result */
function isStatefulMatcher(matcher: RegExp): boolean {
  return matcher.sticky || matcher.exec !== nativeExec || matcher[Symbol.match] !== nativeMatch
}

function isThenable<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
  return value != null && (typeof value === 'object' || typeof value === 'function') && typeof (value as any).then === 'function'
}

function getPrefixKey(rule: DynamicRule<any>): string | string[] | undefined {
  const prefix = rule[2]?.prefix
  return Array.isArray(prefix) && prefix.length === 1
    ? prefix[0]
    : prefix
}

/**
 * Get the index of the last rule in the run of rules that share the prefix of the rule at `index`.
 *
 * A preset gives one prefix to all its rules, so a token without that prefix can skip the run.
 * Nothing is cached, because users can edit `meta.prefix` and the matcher in place.
 */
function skipSamePrefix(candidates: readonly { rule: DynamicRule<any> }[], index: number): number {
  const key = getPrefixKey(candidates[index].rule)
  while (index + 1 < candidates.length && getPrefixKey(candidates[index + 1].rule) === key)
    index++
  return index
}

function getAliasKey<Theme extends object>(utilities: StringifiedUtil<Theme>[]): string {
  const len = utilities.length
  if (len === 1)
    return utilities[0][2]
  let key = utilities[0][2]
  for (let i = 1; i < len; i++)
    key += `\0${utilities[i][2]}`
  return key
}

class TokenProcessor<Theme extends object> {
  private cache = new Map<string, StringifiedUtil<Theme>[] | null>()
  private matchedTokens = new Set<string>()
  private prefixIndex: Map<string, Set<string>>[] | null = null
  private aliasIndex: Map<string, Set<string>> | null = null
  private blocked: Set<string> | null = null
  private parentOrders: Map<string, number> | null = null
  private parentAncestries: WeakMap<object, ParentAncestry[]> | null = null
  private activatedRules: Set<Rule<Theme>> | null = null

  get cacheSize() {
    return this.cache.size
  }

  private setCache(key: string, value: StringifiedUtil<Theme>[] | null) {
    this.cache.set(key, value)
    if (value) {
      this.matchedTokens.add(key)
      if (this.prefixIndex)
        this.indexTokenPrefix(key)
      if (this.aliasIndex)
        this.indexTokenAlias(key, value)
    }
  }

  private indexTokenPrefix(token: string) {
    const index = this.prefixIndex!
    const maxLen = Math.min(PREFIX_INDEX_DEPTH, token.length)
    for (let len = 1; len <= maxLen; len++) {
      const prefix = token.slice(0, len)
      let bucket = index[len - 1].get(prefix)
      if (!bucket) {
        bucket = new Set()
        index[len - 1].set(prefix, bucket)
      }
      bucket.add(token)
    }
  }

  private indexTokenAlias(token: string, utilities: StringifiedUtil<Theme>[]) {
    const key = getAliasKey(utilities)
    let bucket = this.aliasIndex!.get(key)
    if (!bucket) {
      bucket = new Set()
      this.aliasIndex!.set(key, bucket)
    }
    bucket.add(token)
  }

  private ensurePrefixIndex() {
    if (this.prefixIndex)
      return this.prefixIndex
    this.prefixIndex = Array.from({ length: PREFIX_INDEX_DEPTH }, () => new Map<string, Set<string>>())
    for (const token of this.matchedTokens)
      this.indexTokenPrefix(token)
    return this.prefixIndex
  }

  private ensureAliasIndex() {
    if (this.aliasIndex)
      return this.aliasIndex
    this.aliasIndex = new Map<string, Set<string>>()
    for (const token of this.matchedTokens) {
      const utilities = this.cache.get(token)
      if (utilities)
        this.indexTokenAlias(token, utilities)
    }
    return this.aliasIndex
  }

  peek(token: string) {
    return this.blocked?.has(token)
      ? null
      : this.cache.get(token)
  }

  parseSyncOrAsync(
    generator: UnoGeneratorInternal<Theme>,
    raw: string,
    alias?: string,
  ): StringifiedUtil<Theme>[] | undefined | null | Promise<StringifiedUtil<Theme>[] | undefined | null> {
    if (this.blocked && this.blocked.has(raw))
      return undefined

    const cacheKey = alias
      ? `${raw} ${alias}`
      : raw
    const cached = this.cache.get(cacheKey)
    if (cached !== undefined)
      return cached

    const preprocessors = generator.config.preprocess
    let current = raw
    for (let i = 0; i < preprocessors.length; i++) {
      const res = preprocessors[i](current)
      if (res != null)
        current = res
    }

    const blocklist = generator.config.blocklist
    if (!current || (blocklist.length > 0 && this.isBlocked(current, blocklist))) {
      (this.blocked ??= new Set()).add(raw)
      this.cache.set(cacheKey, null)
      return undefined
    }

    const variantResultsOrPromise = generator.matchVariantsFast(raw, current)
    if (variantResultsOrPromise === null) {
      // Fast path: 0 variants matched, `current` is unchanged and already checked against blocklist
      return this.parseNoVariants(generator, raw, current, alias, cacheKey)
    }
    if (isThenable(variantResultsOrPromise)) {
      return Promise.resolve(variantResultsOrPromise).then(variantResults =>
        variantResults === null
          ? this.parseNoVariants(generator, raw, current, alias, cacheKey)
          : this.parseAfterVariants(generator, raw, alias, cacheKey, variantResults),
      )
    }

    return this.parseAfterVariants(generator, raw, alias, cacheKey, variantResultsOrPromise)
  }

  private parseNoVariants(
    generator: UnoGeneratorInternal<Theme>,
    raw: string,
    current: string,
    alias: string | undefined,
    cacheKey: string,
  ): StringifiedUtil<Theme>[] | undefined | null | Promise<StringifiedUtil<Theme>[] | undefined | null> {
    const config = generator.config
    const shortcuts = config.shortcuts
    if (shortcuts.length > 0) {
      const matchedShortcut = generator.findMatchingShortcut(current)
      if (matchedShortcut) {
        const applied: VariantMatchedResult<Theme> = [
          alias || raw,
          current,
          [],
          new Set<Variant<Theme>>(),
        ]
        const context = generator.makeContext(raw, applied)
        if (config.details)
          context.variants = []
        const expandedOrPromise = generator.expandShortcutSyncOrAsync(current, context, 5, true)
        if (isThenable(expandedOrPromise)) {
          return Promise.resolve(expandedOrPromise).then((expanded) => {
            const next = expanded
              ? generator.stringifyShortcuts(context.variantMatch, context, expanded[0], expanded[1])
              : this.parseAndStringifyUtil(generator, context)
            return Promise.resolve(next).then((data) => {
              this.setCache(cacheKey, data && data.length
                ? data
                : null)
              return data && data.length
                ? data
                : undefined
            })
          })
        }
        if (expandedOrPromise) {
          return generator.stringifyShortcuts(context.variantMatch, context, expandedOrPromise[0], expandedOrPromise[1]).then((data) => {
            this.setCache(cacheKey, data && data.length
              ? data
              : null)
            return data && data.length
              ? data
              : undefined
          })
        }
      }
    }

    const parsedOrPromise = generator.parsePlainUtilSyncOrAsync(raw, current, alias)
    if (parsedOrPromise === undefined) {
      this.cache.set(cacheKey, null)
      return undefined
    }
    if (isThenable(parsedOrPromise)) {
      return Promise.resolve(parsedOrPromise).then((pair) => {
        if (!pair) {
          this.cache.set(cacheKey, null)
          return undefined
        }
        const data = this.stringifyParsedList(generator, pair[0], pair[1])
        this.setCache(cacheKey, data && data.length
          ? data
          : null)
        return data && data.length
          ? data
          : undefined
      })
    }

    const data = this.stringifyParsedList(generator, parsedOrPromise[0], parsedOrPromise[1])
    if (data && data.length) {
      this.setCache(cacheKey, data)
      return data
    }
    this.cache.set(cacheKey, null)
    return undefined
  }

  private parseAfterVariants(
    generator: UnoGeneratorInternal<Theme>,
    raw: string,
    alias: string | undefined,
    cacheKey: string,
    variantResults: readonly VariantMatchedResult<Theme>[],
  ): StringifiedUtil<Theme>[] | undefined | null | Promise<StringifiedUtil<Theme>[] | undefined | null> {
    const blocklist = generator.config.blocklist
    const hasBlocklist = blocklist.length > 0

    let allBlocked = true
    for (let i = 0; i < variantResults.length; i++) {
      const vr = variantResults[i]
      if (vr && vr[1] && (!hasBlocklist || !this.isBlocked(vr[1], blocklist))) {
        allBlocked = false
        break
      }
    }
    if (allBlocked) {
      (this.blocked ??= new Set()).add(raw)
      this.cache.set(cacheKey, null)
      return undefined
    }

    const hasShortcuts = generator.config.shortcuts.length > 0
    const details = generator.config.details

    // Fast path for the common single-branch variant result
    if (variantResults.length === 1) {
      const matched = variantResults[0]
      const applied: VariantMatchedResult<Theme> = alias
        ? [
            alias,
            matched[1],
            matched[2],
            matched[3],
          ]
        : matched
      const context = generator.makeContext(raw, applied)
      if (details)
        context.variants = [...matched[3]]

      const res = this.parseSingleVariantResult(generator, context, hasShortcuts)
      if (isThenable(res)) {
        return Promise.resolve(res).then((data) => {
          if (data && data.length) {
            this.setCache(cacheKey, data)
            return data
          }
          this.cache.set(cacheKey, null)
          return undefined
        })
      }
      if (res && res.length) {
        this.setCache(cacheKey, res)
        return res
      }
      this.cache.set(cacheKey, null)
      return undefined
    }

    // Multiple variant results (from array-returning variants)
    const results: (StringifiedUtil<Theme>[] | undefined | Promise<StringifiedUtil<Theme>[] | undefined>)[] = Array.from({ length: variantResults.length })
    let hasAsync = false
    for (let i = 0; i < variantResults.length; i++) {
      const matched = variantResults[i]
      const applied: VariantMatchedResult<Theme> = alias
        ? [
            alias,
            matched[1],
            matched[2],
            matched[3],
          ]
        : matched
      const context = generator.makeContext(raw, applied)
      if (details)
        context.variants = [...matched[3]]

      const res = this.parseSingleVariantResult(generator, context, hasShortcuts)
      if (isThenable(res))
        hasAsync = true
      results[i] = res
    }

    if (hasAsync) {
      return Promise.all(results).then((resolved) => {
        const data: StringifiedUtil<Theme>[] = []
        for (let i = 0; i < resolved.length; i++) {
          const items = resolved[i]
          if (items) {
            for (let j = 0; j < items.length; j++) {
              if (items[j] != null)
                data.push(items[j])
            }
          }
        }
        this.setCache(cacheKey, data.length ? data : null)
        return data.length ? data : undefined
      })
    }

    const data: StringifiedUtil<Theme>[] = []
    for (let i = 0; i < results.length; i++) {
      const items = results[i] as StringifiedUtil<Theme>[] | undefined
      if (items) {
        for (let j = 0; j < items.length; j++) {
          if (items[j] != null)
            data.push(items[j])
        }
      }
    }
    this.setCache(cacheKey, data.length ? data : null)
    return data.length ? data : undefined
  }

  private parseSingleVariantResult(
    generator: UnoGeneratorInternal<Theme>,
    context: RuleContext<Theme>,
    hasShortcuts: boolean,
  ): StringifiedUtil<Theme>[] | undefined | Promise<StringifiedUtil<Theme>[] | undefined> {
    if (hasShortcuts) {
      const expandedOrPromise = generator.expandShortcutSyncOrAsync(context.currentSelector, context, 5, true)
      if (isThenable(expandedOrPromise)) {
        return Promise.resolve(expandedOrPromise).then((expanded) => {
          if (expanded)
            return generator.stringifyShortcuts(context.variantMatch, context, expanded[0], expanded[1])
          return this.parseAndStringifyUtil(generator, context)
        })
      }
      if (expandedOrPromise)
        return generator.stringifyShortcuts(context.variantMatch, context, expandedOrPromise[0], expandedOrPromise[1])
    }
    return this.parseAndStringifyUtil(generator, context)
  }

  private parseAndStringifyUtil(
    generator: UnoGeneratorInternal<Theme>,
    context: RuleContext<Theme>,
  ): StringifiedUtil<Theme>[] | undefined | Promise<StringifiedUtil<Theme>[] | undefined> {
    const parsedOrPromise = generator.parseUtilSyncOrAsync(context.variantMatch, context)
    if (isThenable(parsedOrPromise)) {
      return Promise.resolve(parsedOrPromise).then(parsed => this.stringifyParsedList(generator, parsed, context))
    }
    return this.stringifyParsedList(generator, parsedOrPromise, context)
  }

  private stringifyParsedList(
    generator: UnoGeneratorInternal<Theme>,
    parsed: (ParsedUtil | RawUtil)[] | undefined,
    context: RuleContext<Theme>,
  ): StringifiedUtil<Theme>[] | undefined {
    if (!parsed || !parsed.length)
      return undefined
    if (parsed.length === 1) {
      const out = generator.stringifyUtil(parsed[0], context)
      return out && out.length
        ? out
        : undefined
    }
    const result: StringifiedUtil<Theme>[] = []
    for (let i = 0; i < parsed.length; i++) {
      const out = generator.stringifyUtil(parsed[i], context)
      if (out) {
        for (let j = 0; j < out.length; j++) {
          if (out[j] != null)
            result.push(out[j])
        }
      }
    }
    return result.length ? result : undefined
  }

  async parse(
    generator: UnoGeneratorInternal<Theme>,
    raw: string,
    alias?: string,
  ): Promise<StringifiedUtil<Theme>[] | undefined | null> {
    return this.parseSyncOrAsync(generator, raw, alias)
  }

  isBlocked(raw: string, blocklist: BlocklistRule[]) {
    if (!raw)
      return true

    for (let i = 0; i < blocklist.length; i++) {
      const rule = blocklist[i]
      const value = Array.isArray(rule)
        ? rule[0]
        : rule
      if (typeof value === 'function'
        ? value(raw)
        : isString(value)
          ? value === raw
          : value.test(raw)) {
        return true
      }
    }

    return false
  }

  getBlocked(raw: string, blocklist: BlocklistRule[]) {
    const rule = blocklist.find((e) => {
      const value = Array.isArray(e)
        ? e[0]
        : e
      return typeof value === 'function'
        ? value(raw)
        : isString(value)
          ? value === raw
          : value.test(raw)
    })
    return rule
      ? (Array.isArray(rule)
          ? rule
          : [rule, undefined]) as [BlocklistValue, BlocklistMeta | undefined]
      : undefined
  }

  setParentOrder(parent: string, order: number) {
    (this.parentOrders ??= new Map()).set(parent, order)
  }

  getParentOrder(parent: string) {
    return this.parentOrders?.get(parent)
  }

  setParentAncestries(output: object, orders: ParentAncestry[]) {
    (this.parentAncestries ??= new WeakMap()).set(output, orders)
  }

  getParentAncestries(output: object) {
    return this.parentAncestries?.get(output) ?? [[]]
  }

  setSortKey(output: StringifiedUtil<Theme>, sortKey: SortKey) {
    (output as SortKeyCarrier)[SORT_KEY] = sortKey
  }

  getSortKey(output: StringifiedUtil<Theme>) {
    return (output as SortKeyCarrier)[SORT_KEY]
  }

  setVariantIndex(handler: VariantHandler, index: number) {
    // a clone of a handler carries the symbol along, which is what ordering wants: the copy is the
    // same variant applied again, so it belongs where that variant belongs
    (handler as VariantIndexCarrier)[VARIANT_INDEX] = index
  }

  getVariantIndex(handler: VariantHandler) {
    return (handler as VariantIndexCarrier)[VARIANT_INDEX]
  }

  activateRule(rule: Rule<Theme>) {
    (this.activatedRules ??= new Set()).add(rule)
  }

  getActivatedRules(): ReadonlySet<Rule<Theme>> {
    return this.activatedRules ?? new Set()
  }

  getCachedTokens(input: string) {
    if (!input)
      return Array.from(this.matchedTokens)

    const index = this.ensurePrefixIndex()
    if (input.length <= PREFIX_INDEX_DEPTH) {
      const bucket = index[input.length - 1].get(input)
      return bucket
        ? Array.from(bucket)
        : []
    }

    const bucket = index[PREFIX_INDEX_DEPTH - 1].get(input.slice(0, PREFIX_INDEX_DEPTH))
    if (!bucket)
      return []
    const tokens: string[] = []
    for (const token of bucket) {
      if (token.startsWith(input))
        tokens.push(token)
    }
    return tokens
  }

  getCachedAliases(token: string) {
    const target = this.cache.get(token)
    if (!target)
      return

    const index = this.ensureAliasIndex()
    const bucket = index.get(getAliasKey(target))
    return bucket
      ? Array.from(bucket)
      : []
  }

  block(tokens: Iterable<string>) {
    const blocked = (this.blocked ??= new Set())
    for (const token of tokens)
      blocked.add(token)
  }

  invalidate(token: string) {
    const existing = this.cache.get(token)
    if (existing) {
      if (this.prefixIndex) {
        const maxLen = Math.min(PREFIX_INDEX_DEPTH, token.length)
        for (let len = 1; len <= maxLen; len++) {
          const bucket = this.prefixIndex[len - 1].get(token.slice(0, len))
          bucket?.delete(token)
        }
      }
      if (this.aliasIndex) {
        const bucket = this.aliasIndex.get(getAliasKey(existing))
        bucket?.delete(token)
      }
    }
    this.cache.delete(token)
    this.matchedTokens.delete(token)
    this.blocked?.delete(token)
  }
}

/**
 * Marks the handlers of the variants of a utility, as opposed to the ones injected by its rule
 * (`symbols.parent`, `symbols.variants`, ...). Set on a copy owned by the generator, so the objects
 * of the variants are never mutated, and as an own property so that it survives cloning.
 */
const SymbolUtilityVariant: unique symbol = Symbol('unocss-utility-variant')

interface UtilityVariantHandler extends VariantHandler {
  [SymbolUtilityVariant]?: true
}

function markUtilityVariant(handler: VariantHandler): VariantHandler {
  return isUtilityVariant(handler)
    ? handler
    : { ...handler, [SymbolUtilityVariant]: true } as UtilityVariantHandler
}

function isUtilityVariant(handler: VariantHandler) {
  return (handler as UtilityVariantHandler)[SymbolUtilityVariant] === true
}

function unmarkUtilityVariant(handler: VariantHandler): VariantHandler {
  if (!isUtilityVariant(handler))
    return handler
  const { [SymbolUtilityVariant]: _, ...rest } = handler as UtilityVariantHandler
  return rest
}

class UnoGeneratorInternal<Theme extends object = object> {
  public readonly version = version
  public readonly events = createNanoEvents<{
    config: (config: ResolvedConfig<Theme>) => void
  }>()

  public config: ResolvedConfig<Theme> = undefined!
  private tokenProcessor = new TokenProcessor<Theme>()
  private propertyIndex: { source: string[], index: Map<string, number> } | undefined
  private variantIndex: { source: VariantObject<Theme>[], index: Map<VariantObject<Theme>, number> } | undefined

  protected constructor(
    public userConfig: UserConfig<Theme> = {},
    public defaults: UserConfigDefaults<Theme> = {},
  ) {}

  static async create<Theme extends object = object>(
    userConfig: UserConfig<Theme> = {},
    defaults: UserConfigDefaults<Theme> = {},
  ): Promise<UnoGeneratorInternal<Theme>> {
    const uno = new UnoGeneratorInternal(userConfig, defaults)
    uno.config = await resolveConfig(uno.userConfig, uno.defaults)
    uno.events.emit('config', uno.config)
    return uno
  }

  async setConfig(
    userConfig?: UserConfig<Theme>,
    defaults?: UserConfigDefaults<Theme>,
  ): Promise<void> {
    if (!userConfig)
      return
    if (defaults)
      this.defaults = defaults
    this.userConfig = userConfig
    this.config = await resolveConfig(userConfig, this.defaults)
    this.resetTokenProcessing()
    this.events.emit('config', this.config)
  }

  applyExtractors(
    code: string,
    id?: string,
    extracted?: Set<string>,
  ): Promise<Set<string>>
  applyExtractors(
    code: string,
    id?: string,
    extracted?: CountableSet<string>,
  ): Promise<CountableSet<string>>
  async applyExtractors(
    code: string,
    id?: string,
    extracted?: Set<string> | CountableSet<string>,
  ): Promise<Set<string> | CountableSet<string>> {
    const extractors = this.config.extractors
    const ownSet = extracted === undefined
    let target: Set<string> | CountableSet<string> = extracted ?? new Set<string>()
    const context: ExtractorContext = {
      original: code,
      code,
      id,
      extracted: target,
      envMode: this.config.envMode,
    }

    const extractedIsCountable = !ownSet && isCountableSet(target)
    for (let i = 0; i < extractors.length; i++) {
      const extractor = extractors[i]
      let result = extractor.extract?.(context)
      if (isThenable(result))
        result = await result

      if (!result)
        continue

      if (ownSet && i === 0 && target.size === 0 && Array.isArray(result)) {
        target = new Set<string>(result)
        context.extracted = target
        continue
      }

      if (extractedIsCountable && isCountableSet(result)) {
        for (const token of result)
          (target as CountableSet<string>).setCount(token, (target as CountableSet<string>).getCount(token) + result.getCount(token))
      }
      else if (Array.isArray(result)) {
        for (let j = 0; j < result.length; j++)
          target.add(result[j])
      }
      else {
        for (const token of result)
          target.add(token)
      }
    }

    return target
  }

  makeContext(raw: string, applied: VariantMatchedResult<Theme>): RuleContext<Theme> {
    const context: RuleContext<Theme> = {
      rawSelector: raw,
      currentSelector: applied[1],
      theme: this.config.theme,
      generator: this,
      symbols,
      variantHandlers: applied[2],
      constructCSS: (...args) => this.constructCustomCSS(context, ...args),
      variantMatch: applied,
    }
    return context
  }

  /** @internal */
  resetTokenProcessing() {
    this.tokenProcessor = new TokenProcessor<Theme>()
  }

  getParentOrder(parent: string) {
    return this.tokenProcessor.getParentOrder(parent)
  }

  /**
   * The order key of a parsed utility, or `undefined` when the config asks for no key.
   */
  getSortKey(util: StringifiedUtil<Theme> | undefined) {
    return util
      ? this.tokenProcessor.getSortKey(util)
      : undefined
  }

  /** @internal */
  getParentAncestries(util: StringifiedUtil<Theme>) {
    return this.tokenProcessor.getParentAncestries(util)
  }

  /** @internal */
  getPropertyIndex() {
    const order = this.config.propertyOrder
    if (!order.length)
      return undefined
    if (this.propertyIndex?.source !== order) {
      this.propertyIndex = {
        source: order,
        index: createPropertyIndex(order),
      }
    }
    return this.propertyIndex.index
  }

  /**
   * The position of a variant in `config.variants` — the registration order the emitted order uses:
   * a variant registered earlier is emitted earlier, the way Tailwind's variant mask works.
   * @internal
   */
  getVariantIndex(variant: VariantObject<Theme>) {
    const list = this.config.variants
    if (!list.length)
      return undefined
    if (this.variantIndex?.source !== list) {
      const index = new Map<VariantObject<Theme>, number>()
      for (let i = 0; i < list.length; i++)
        index.set(list[i], i)
      this.variantIndex = { source: list, index }
    }
    return this.variantIndex.index.get(variant)
  }

  /** the positions of the variants that moved this utility, the pseudo position folded in */
  private variantIndicesOf(handlers: readonly VariantHandler[] | undefined) {
    if (!handlers?.length)
      return undefined
    if (handlers.length === 1) {
      const only = this.variantPositionOf(handlers[0])
      return only === undefined
        ? undefined
        : [only]
    }
    let indices: VariantPosition[] | undefined
    for (let i = 0; i < handlers.length; i++) {
      const index = this.variantPositionOf(handlers[i])
      if (index !== undefined)
        (indices ??= []).push(index)
    }
    return indices && normalizePositions(indices)
  }

  private variantPositionOf(handler: VariantHandler): VariantPosition | undefined {
    const index = this.tokenProcessor.getVariantIndex(handler)
    if (index === undefined)
      return undefined
    const base = index * VARIANT_SORT_SCALE + (handler.sort ?? 0)
    const matched = handler.variantValue
    return matched === undefined
      ? base
      : {
          base,
          value: `${matched.kind === 'arbitrary'
            ? '1'
            : '0'}${matched.value}`,
        }
  }

  /** the order of one layer — the blocks, and the flat rules between them when a preset asks for it */
  private layerOrder() {
    return new LayerOrder<Theme>({
      variantOrder: !!this.config.variantOrder,
      leftToRight: this.config.variantApplyOrder === 'left-to-right',
      getSortKey: util => this.tokenProcessor.getSortKey(util),
      getParentOrder: parent => this.tokenProcessor.getParentOrder(parent),
      getParentAncestries: util => this.tokenProcessor.getParentAncestries(util),
      getPropertyIndex: () => this.getPropertyIndex(),
    })
  }

  getActivatedRules(): ReadonlySet<Rule<Theme>> {
    return new Set(this.tokenProcessor.getActivatedRules())
  }

  getCachedTokens(input: string) {
    return this.tokenProcessor.getCachedTokens(input)
  }

  /**
   * Get the cached result of a token without parsing it: `null` when it does not match,
   * `undefined` when it has to be parsed.
   *
   * @internal
   */
  peekToken(token: string): readonly StringifiedUtil<Theme>[] | null | undefined {
    return this.tokenProcessor.peek(token)
  }

  getCachedAliases(token: string) {
    return this.tokenProcessor.getCachedAliases(token)
  }

  blockTokens(tokens: Iterable<string>) {
    this.tokenProcessor.block(tokens)
  }

  invalidateToken(token: string) {
    this.tokenProcessor.invalidate(token)
  }

  async parseToken(
    raw: string,
    alias?: string,
  ): Promise<StringifiedUtil<Theme>[] | undefined | null> {
    return this.tokenProcessor.parseSyncOrAsync(this, raw, alias)
  }

  generate(
    input: string | Set<string> | CountableSet<string> | string[],
    options?: GenerateOptions<false>
  ): Promise<GenerateResult<Set<string>>>
  generate(
    input: string | Set<string> | CountableSet<string> | string[],
    options?: GenerateOptions<true>
  ): Promise<GenerateResult<Map<string, ExtendedTokenInfo<Theme>>>>
  async generate(
    input: string | Set<string> | CountableSet<string> | string[],
    options: GenerateOptions<boolean> = {},
  ): Promise<GenerateResult<unknown>> {
    const {
      id,
      scope,
      preflights = true,
      safelist = true,
      minify = false,
      extendedInfo = false,
    } = options

    const tokens: Readonly<Set<string> | CountableSet<string>> = isString(input)
      ? await this.applyExtractors(
          input,
          id,
          extendedInfo
            ? new CountableSet<string>()
            : new Set<string>(),
        )
      : Array.isArray(input)
        ? new Set<string>(input)
        : input

    if (safelist && this.config.safelist.length > 0) {
      const safelistContext: SafeListContext<Theme> = {
        generator: this,
        theme: this.config.theme,
      }

      this.config.safelist
        .flatMap(s => typeof s === 'function'
          ? s(safelistContext)
          : s)
        .forEach((s) => {
          // We don't want to increment count if token is already in the set
          const trimmedS = s.trim()
          if (trimmedS && !tokens.has(trimmedS))
            tokens.add(trimmedS)
        })
    }

    const nl = minify ? '' : '\n'

    const layerSet = new Set<string>([LAYER_DEFAULT])
    const matched = extendedInfo
      ? new Map<string, ExtendedTokenInfo<Theme>>()
      : new Set<string>()
    const matchedIsMap = extendedInfo
    const tokensIsCountable = matchedIsMap && isCountableSet(tokens)

    const sheet = new Map<string, StringifiedUtil<Theme>[]>()
    let preflightsMap: Record<string, string> = {}

    const recordPayload = (raw: string, payload: StringifiedUtil<Theme>[] | undefined | null) => {
      if (payload == null)
        return

      if (matchedIsMap) {
        (matched as Map<string, ExtendedTokenInfo<Theme>>).set(raw, {
          data: payload,
          count: tokensIsCountable
            ? (tokens as CountableSet<string>).getCount(raw)
            : -1,
        })
      }
      else {
        (matched as Set<string>).add(raw)
      }

      for (let i = 0; i < payload.length; i++) {
        const item = payload[i]
        const parent = item[3] || ''
        const layer = item[4]?.layer
        let list = sheet.get(parent)
        if (!list) {
          list = []
          sheet.set(parent, list)
        }
        list.push(item)
        if (layer)
          layerSet.add(layer)
      }
    }

    // Iterate tokens directly in batches of TOKEN_PARSE_BATCH_SIZE, staying 100% synchronous
    // unless a token actually returns a Promise.
    // `tokens` is always a Set / CountableSet, so each `raw` is already unique.
    let batchCount = 0
    let pendingPromises: Promise<void>[] | null = null
    for (const raw of tokens) {
      const res = this.tokenProcessor.parseSyncOrAsync(this, raw)
      if (isThenable(res)) {
        if (!pendingPromises)
          pendingPromises = []
        pendingPromises.push(Promise.resolve(res).then(payload => recordPayload(raw, payload)))
      }
      else if (res != null) {
        recordPayload(raw, res)
      }

      batchCount++
      if (batchCount === TOKEN_PARSE_BATCH_SIZE) {
        if (pendingPromises) {
          await Promise.all(pendingPromises)
          pendingPromises = null
        }
        batchCount = 0
      }
    }
    if (pendingPromises)
      await Promise.all(pendingPromises)

    if (preflights && this.config.preflights.length > 0) {
      const preflightContext: PreflightContext<Theme> = {
        generator: this,
        theme: this.config.theme,
      }

      const preflightLayerSet = new Set<string>()
      for (let i = 0; i < this.config.preflights.length; i++) {
        const layer = this.config.preflights[i].layer || LAYER_PREFLIGHTS
        layerSet.add(layer)
        preflightLayerSet.add(layer)
      }

      const entries = await Promise.all(Array.from(preflightLayerSet).map(
        async (layer) => {
          const preflightsCSS = await Promise.all(
            this.config.preflights
              .filter(i => (i.layer || LAYER_PREFLIGHTS) === layer)
              .map(i => i.getCSS(preflightContext)),
          )
          const css = preflightsCSS
            .filter(Boolean)
            .join(nl)
          return [layer, css] as const
        },
      ))
      preflightsMap = Object.fromEntries(entries)
    }

    const sortLayers = (layers: string[]) => this.config.sortLayers(layers.sort((a, b) => ((this.config.layers[a] ?? 0) - (this.config.layers[b] ?? 0)) || compare(a, b)))
    const layers = sortLayers(Array.from(layerSet))
    const rawLayerCache: Record<string, string> = {}
    const processedLayerCache: Record<string, string> = {}
    const outputCssLayers = this.config.outputToCssLayers
    const getLayerAlias = (layer: string) => {
      let alias: string | undefined | null = layer
      if (typeof outputCssLayers === 'object') {
        alias = outputCssLayers.cssLayerName?.(layer)
      }
      return alias === null
        ? null
        : alias ?? layer
    }

    // in `left-to-right` mode the at-rules are nested in the written order, so the blocks with more
    // conditions are placed after the ones with fewer (`@dark:contrast-more:` after `contrast-more:`)
    // to keep the cascade instead of relying on the alphabetical order of the parents
    const singleLayer = layers.length === 1
    const mergeSelectors = this.config.mergeSelectors

    // The parent order covers the whole sheet, so every layer reads the same sorted entries.
    let sortedSheet: [string, StringifiedUtil<Theme>[]][] | undefined
    const getSortedSheet = () => {
      if (sortedSheet)
        return sortedSheet

      const sheetEntries = Array.from(sheet)
      const ordering = this.layerOrder()
      ordering.sortBlocks(sheetEntries)
      return sortedSheet = ordering.interleave(sheetEntries)
    }

    const getRawLayer = (layer: string = LAYER_DEFAULT) => {
      if (rawLayerCache[layer] != null)
        return rawLayerCache[layer]

      const layerEntries = getSortedSheet()
      const parentBlocks: string[] = []
      for (let eIdx = 0; eIdx < layerEntries.length; eIdx++) {
        const [parent, items] = layerEntries[eIdx]
        let filtered: StringifiedUtil<Theme>[]
        if (singleLayer) {
          filtered = items.slice()
        }
        else {
          filtered = []
          for (let i = 0; i < items.length; i++) {
            const item = items[i]
            if ((item[4]?.layer || LAYER_DEFAULT) === layer)
              filtered.push(item)
          }
        }
        if (!filtered.length)
          continue

        if (filtered.length > 1) {
          const propertyIndex = this.getPropertyIndex()
          const variantOrder = !!this.config.variantOrder
          filtered.sort((a, b) => compareUtils(
            a,
            b,
            this.tokenProcessor.getSortKey(a),
            this.tokenProcessor.getSortKey(b),
            propertyIndex,
            variantOrder,
          ))
        }

        const len = filtered.length
        const sorted: PreparedRule[] = Array.from({ length: len })
        for (let i = 0; i < len; i++) {
          const item = filtered[len - 1 - i]
          const selector = item[1]
          const meta = item[4]
          const scopedSelector = (selector && !meta?.noScope)
            ? applyScope(selector, scope)
            : selector
          sorted[i] = [
            [
              [scopedSelector ?? '', variantSortOf(item) ?? 0],
            ],
            item[2],
            !!(item[6] ?? meta?.noMerge) || (!!scopedSelector && hasVendorPrefixedPseudoSelector(scopedSelector)),
          ]
        }

        let mergedRules: Set<PreparedRule> | null = null
        if (mergeSelectors && len > 1) {
          // neighbours only: a group keeps the position of its earliest rule, so merging a rule over
          // one that declares something else moves it in the cascade (`[display:none] flex hidden`
          // would put `.hidden` before `.flex` again while Tailwind emits it after)
          let candidate: PreparedRule | undefined
          for (let i = len - 1; i >= 0; i--) {
            const rule = sorted[i]
            const [selectorSortPair, body, noMerge] = rule
            if (noMerge || !candidate || candidate[1] !== body || !!candidate[0] !== !!selectorSortPair) {
              candidate = noMerge ? undefined : rule
              continue
            }

            if (selectorSortPair && candidate[0]) {
              for (let k = 0; k < selectorSortPair.length; k++)
                candidate[0].push(selectorSortPair[k])
            }
            if (!mergedRules)
              mergedRules = new Set()
            mergedRules.add(rule)
          }
        }

        const seenLines = new Set<string>()
        const dedupedLines: string[] = []
        for (let idx = 0; idx < len; idx++) {
          const rule = sorted[idx]
          if (mergedRules?.has(rule))
            continue

          const selectorSortPair = rule[0]
          const body = rule[1]
          let line: string
          if (!selectorSortPair || selectorSortPair.length === 0) {
            line = body
          }
          else if (selectorSortPair.length === 1) {
            const sel = selectorSortPair[0][0]
            line = sel
              ? `${sel}{${body}}`
              : body
          }
          else {
            selectorSortPair.sort((a, b) => {
              const sDiff = a[1] - b[1]
              if (sDiff !== 0)
                return sDiff
              return compare(a[0] || '', b[0] || '')
            })
            const selectors: string[] = []
            const seenSel = new Set<string>()
            for (let s = 0; s < selectorSortPair.length; s++) {
              const sel = selectorSortPair[s][0]
              if (sel && !seenSel.has(sel)) {
                seenSel.add(sel)
                selectors.push(sel)
              }
            }
            line = selectors.length
              ? `${selectors.join(`,${nl}`)}{${body}}`
              : body
          }

          if (line && !seenLines.has(line)) {
            seenLines.add(line)
            dedupedLines.push(line)
          }
        }

        if (!dedupedLines.length)
          continue

        dedupedLines.reverse()
        const blockCss = dedupedLines.join(nl)
        parentBlocks.push(parent
          ? wrapWithParent(parent, blockCss, nl)
          : blockCss)
      }

      let css = parentBlocks.join(nl)

      if (preflights && preflightsMap[layer]) {
        css = css
          ? `${preflightsMap[layer]}${nl}${css}`
          : preflightsMap[layer]
      }

      if (!css)
        return rawLayerCache[layer] = ''

      let alias
      if (outputCssLayers) {
        alias = getLayerAlias(layer)
        if (alias !== null) {
          css = `@layer ${alias}{${nl}${css}${nl}}`
        }
      }

      const layerMark = minify
        ? ''
        : `/* layer: ${layer}${alias && alias !== layer
          ? `, alias: ${alias}`
          : ''} */${nl}`
      css = layerMark + css

      return rawLayerCache[layer] = css
    }

    const processors = this.config.processors?.length
      ? this.config.processors.slice().sort((a, b) => (a.order || 0) - (b.order || 0))
      : []
    const processLayer = async (css: string, layer: string) => {
      let processed = css
      const context: CSSProcessorContext<Theme> = {
        layer,
        theme: this.config.theme,
        envMode: this.config.envMode || 'build',
      }
      for (const processor of processors)
        processed = await processor.process(processed, context)
      return processed
    }

    const getLayer = (layer: string = LAYER_DEFAULT) => {
      return processedLayerCache[layer] ?? getRawLayer(layer)
    }

    const getLayers = (includes = layers, excludes?: string[]) => {
      const targetLayers = excludes?.length
        ? includes.filter(i => !excludes.includes(i))
        : includes
      const css: string[] = []
      for (let i = 0; i < targetLayers.length; i++) {
        const layerCss = getLayer(targetLayers[i])
        if (layerCss)
          css.push(layerCss)
      }

      if (outputCssLayers) {
        let layerNames = targetLayers
        if (typeof outputCssLayers === 'object' && outputCssLayers.allLayers) {
          layerNames = sortLayers(Object.keys(this.config.layers))
        }
        if (layerNames.length > 0)
          css.unshift(`@layer ${layerNames.map(getLayerAlias).filter(notNull).join(', ')};`)
      }
      return css.join(nl)
    }

    const setLayer = async (layer: string, callback: (content: string) => Promise<string>) => {
      const raw = await callback(getRawLayer(layer))
      const processed = processors.length
        ? await processLayer(raw, layer)
        : raw
      rawLayerCache[layer] = raw
      processedLayerCache[layer] = processed
      return processed
    }

    if (processors.length > 0) {
      await Promise.all(layers.map(async (layer) => {
        const raw = getRawLayer(layer)
        processedLayerCache[layer] = raw
          ? await processLayer(raw, layer)
          : raw
      }))
    }

    return {
      get css() { return getLayers() },
      layers,
      matched,
      getLayers,
      getLayer,
      setLayer,
    }
  }

  /** @internal */
  findMatchingShortcut(input: string): boolean {
    const compiled = getShortcutDispatch(this.config)
    const shortcuts = this.config.shortcuts
    if (compiled && compiled.length === shortcuts.length) {
      for (let i = 0; i < compiled.length; i++) {
        const entry = compiled[i]
        if (!entry.hasPrefix) {
          if (entry.isStatic) {
            if (entry.staticKey === input)
              return true
          }
          else {
            if (entry.requiredSub && !input.includes(entry.requiredSub))
              continue
            if (entry.regex!.test(input))
              return true
          }
          continue
        }
        const s = shortcuts[i]
        const prefixes = toArray(s[2]!.prefix!)
        const prefix = prefixes.find(p => input.startsWith(p))
        if (prefix == null)
          continue
        const unprefixed = input.slice(prefix.length)
        if (entry.isStatic) {
          if (entry.staticKey === unprefixed)
            return true
        }
        else if (entry.regex!.test(unprefixed)) {
          return true
        }
      }
      return false
    }

    for (let i = 0; i < shortcuts.length; i++) {
      const s = shortcuts[i]
      let unprefixed = input
      if (s[2]?.prefix) {
        const prefixes = toArray(s[2].prefix)
        const prefix = prefixes.find(p => input.startsWith(p))
        if (prefix == null)
          continue
        unprefixed = input.slice(prefix.length)
      }
      if (isStaticShortcut(s)) {
        if (s[0] === unprefixed)
          return true
      }
      else if (s[0].test(unprefixed)) {
        return true
      }
    }
    return false
  }

  /** @internal */
  parsePlainUtilSyncOrAsync(
    raw: string,
    processed: string,
    alias: string | undefined,
  ): [(ParsedUtil | RawUtil)[], RuleContext<Theme>] | undefined | Promise<[(ParsedUtil | RawUtil)[], RuleContext<Theme>] | undefined> {
    const selectorRaw = alias || raw
    const staticMatch = this.config.rulesStaticMap[processed]
    if (staticMatch && staticMatch[1] && !staticMatch[2]?.internal) {
      const applied: VariantMatchedResult<Theme> = [
        selectorRaw,
        processed,
        [],
        new Set<Variant<Theme>>(),
      ]
      const context = this.makeContext(raw, applied)
      if (this.config.details) {
        context.variants = []
        context.rules = []
      }
      const resolved = this.resolveCSSResult(selectorRaw, staticMatch[1], staticMatch, context)
      return resolved
        ? [resolved, context]
        : undefined
    }

    const dynamicRules = this.config.rulesDynamic
    if (dynamicRules.length === 0)
      return undefined

    // For tiny rule sets (<= 4 rules), skip dispatch setup on the first few tokens
    // so single-token cold generators avoid building dispatch tables altogether.
    if (dynamicRules.length <= 4 && this.tokenProcessor.cacheSize < 4) {
      let context: RuleContext<Theme> | undefined
      for (let i = 0; i < dynamicRules.length; i++) {
        const rule = dynamicRules[i]
        const [matcher, handler, meta] = rule
        if (meta?.internal)
          continue

        let unprefixed = processed
        if (meta?.prefix) {
          const prefixes = toArray(meta.prefix)
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null)
            continue
          unprefixed = processed.slice(prefix.length)
        }

        const match = unprefixed.match(matcher)
        if (!match)
          continue

        if (!context) {
          const applied: VariantMatchedResult<Theme> = [
            selectorRaw,
            processed,
            [],
            new Set<Variant<Theme>>(),
          ]
          context = this.makeContext(raw, applied)
          if (this.config.details) {
            context.variants = []
            context.rules = []
          }
        }

        const result = handler(match, context)
        if (!result)
          continue

        if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
          const ctx = context
          return this.continueDynamicFallbackAsync(selectorRaw, processed, ctx, false, undefined, dynamicRules, i, rule, result)
            .then(resolved => resolved
              ? [resolved, ctx]
              : undefined)
        }

        let finalResult: any = result
        if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
          finalResult = Array.from(finalResult).filter(notNull)
        }

        const resolvedResult = this.resolveCSSResult(selectorRaw, finalResult, rule, context)
        if (resolvedResult)
          return [resolvedResult, context]
      }
      return undefined
    }

    const dispatch = getDynamicRuleDispatch(this.config)
    if (dispatch.smallRules) {
      const small = dispatch.smallRules
      const len = small.length
      if (len === 0)
        return undefined
      const code = processed.length > 0
        ? processed.charCodeAt(0)
        : -1
      let context: RuleContext<Theme> | undefined
      for (let i = 0; i < len; i++) {
        const entry = small[i]
        if (entry.charCode !== -1 && code !== entry.charCode)
          continue
        if (entry.prefix && !processed.startsWith(entry.prefix))
          continue
        if (entry.requiredSub && !processed.includes(entry.requiredSub))
          continue

        const rule = entry.rule
        const [matcher, handler, meta] = rule
        if (meta?.internal)
          continue

        let unprefixed = processed
        if (meta?.prefix) {
          const prefixes = toArray(meta.prefix)
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null) {
            i = skipSamePrefix(small, i)
            continue
          }
          unprefixed = processed.slice(prefix.length)
        }

        const match = unprefixed.match(matcher)
        if (!match)
          continue

        if (!context) {
          const applied: VariantMatchedResult<Theme> = [
            selectorRaw,
            processed,
            [],
            new Set<Variant<Theme>>(),
          ]
          context = this.makeContext(raw, applied)
          if (this.config.details) {
            context.variants = []
            context.rules = []
          }
        }

        const result = handler(match, context)
        if (!result)
          continue

        if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
          const ctx = context
          return this.continueDynamicCompiledAsync(selectorRaw, processed, ctx, false, small, i, rule, result)
            .then(resolved => resolved
              ? [resolved, ctx]
              : undefined)
        }

        let finalResult: any = result
        if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
          finalResult = Array.from(finalResult).filter(notNull)
        }

        const resolvedResult = this.resolveCSSResult(selectorRaw, finalResult, rule, context)
        if (resolvedResult)
          return [resolvedResult, context]
      }
      return undefined
    }

    if (dispatch) {
      const code = processed.length > 0
        ? processed.charCodeAt(0)
        : -1
      const hasDash = processed.includes('-')
      const candidates = hasDash
        ? (code >= 0 && code < 128
            ? (dispatch.asciiBuckets[code] ?? dispatch.wildcard)
            : (code >= 128
                ? (dispatch.otherBuckets?.get(code) ?? dispatch.wildcard)
                : dispatch.wildcard))
        : (code >= 0 && code < 128
            ? (dispatch.noDashAsciiBuckets[code] ?? dispatch.noDashWildcard)
            : (code >= 128
                ? (dispatch.otherBuckets?.get(code) ?? dispatch.noDashWildcard)
                : dispatch.noDashWildcard))

      const len = candidates.length
      if (len === 0)
        return undefined

      let context: RuleContext<Theme> | undefined
      for (let i = 0; i < len; i++) {
        const compiled = candidates[i]
        if (compiled.prefix && !processed.startsWith(compiled.prefix))
          continue
        if (compiled.requiredSub && !processed.includes(compiled.requiredSub))
          continue

        const rule = compiled.rule
        const [matcher, handler, meta] = rule
        if (meta?.internal)
          continue

        let unprefixed = processed
        if (meta?.prefix) {
          const prefixes = toArray(meta.prefix)
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null) {
            i = skipSamePrefix(candidates, i)
            continue
          }
          unprefixed = processed.slice(prefix.length)
        }

        const match = unprefixed.match(matcher)
        if (!match)
          continue

        if (!context) {
          const applied: VariantMatchedResult<Theme> = [
            selectorRaw,
            processed,
            [],
            new Set<Variant<Theme>>(),
          ]
          context = this.makeContext(raw, applied)
          if (this.config.details) {
            context.variants = []
            context.rules = []
          }
        }

        const result = handler(match, context)
        if (!result)
          continue

        if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
          const ctx = context
          return this.continueDynamicCompiledAsync(selectorRaw, processed, ctx, false, candidates, i, rule, result)
            .then(resolved => resolved
              ? [resolved, ctx]
              : undefined)
        }

        let finalResult: any = result
        if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
          finalResult = Array.from(finalResult).filter(notNull)
        }

        const resolvedResult = this.resolveCSSResult(selectorRaw, finalResult, rule, context)
        if (resolvedResult)
          return [resolvedResult, context]
      }
      return undefined
    }

    // Fallback when config was created without dispatch
    const applied: VariantMatchedResult<Theme> = [
      selectorRaw,
      processed,
      [],
      new Set<Variant<Theme>>(),
    ]
    const context = this.makeContext(raw, applied)
    if (this.config.details)
      context.variants = []
    const res = this.parseSingleUtil(applied, context, false)
    if (isThenable(res)) {
      return Promise.resolve(res).then(r => r
        ? [r, context]
        : undefined)
    }
    return res
      ? [res, context]
      : undefined
  }

  private finishVariantHandler(
    result: VariantMatchedResult<Theme>,
    v: VariantObject<Theme>,
    rawHandler: any,
    processed: string,
    leftToRight: boolean,
    context: VariantContext<Theme>,
  ): 'continue' | 'applied' | VariantMatchedResult<Theme>[] | Promise<VariantMatchedResult<Theme>[]> {
    if (!rawHandler)
      return 'continue'
    let handler = rawHandler
    if (isString(handler)) {
      if (handler === processed)
        return 'continue'
      handler = { matcher: handler }
    }
    handler = Array.isArray(handler)
      ? handler.map(markUtilityVariant)
      : markUtilityVariant(handler)

    // remember where the variant sits in `config.variants`, the emitted order compares it — only
    // when a preset asks for that order, since the position is a field added to every handler, and
    // only for a variant that moves the utility: one that rewrites the values alone (`-`, `!`) keeps
    // the position of the plain utility, so `-space-x-1` sorts next to `space-x-1` like `-mt-4` does
    if (this.config.variantOrder) {
      const registryIndex = this.getVariantIndex(v)
      if (registryIndex !== undefined) {
        if (Array.isArray(handler)) {
          for (let j = 0; j < handler.length; j++) {
            if (isStructuralHandler(handler[j]))
              this.tokenProcessor.setVariantIndex(handler[j], registryIndex)
          }
        }
        else if (isStructuralHandler(handler)) {
          this.tokenProcessor.setVariantIndex(handler, registryIndex)
        }
      }
    }

    const [,, handlers, variants] = result
    if (Array.isArray(handler)) {
      if (!handler.length)
        return 'continue'
      if (handler.length === 1) {
        handler = handler[0]
      }
      else {
        if (v.multiPass)
          throw new Error('multiPass can not be used together with array return variants')

        const cloneResults: (VariantMatchedResult<Theme>[] | Promise<VariantMatchedResult<Theme>[]>)[] = Array.from({ length: handler.length })
        let hasAsync = false
        for (let j = 0; j < handler.length; j++) {
          const h = handler[j]
          const _processed = h.matcher ?? processed
          const _handlers = leftToRight
            ? [...handlers, h]
            : [h, ...handlers]
          const _variants = new Set(variants)
          _variants.add(v)
          const r = this.matchVariantLoop([
            result[0],
            _processed,
            _handlers,
            _variants,
          ], leftToRight, context)
          if (isThenable(r))
            hasAsync = true
          cloneResults[j] = r
        }
        if (hasAsync)
          return Promise.all(cloneResults).then(res => res.flat())
        return (cloneResults as VariantMatchedResult<Theme>[][]).flat()
      }
    }

    result[1] = handler.matcher ?? processed
    if (leftToRight)
      handlers.push(handler)
    else
      handlers.unshift(handler)
    variants.add(v)
    return 'applied'
  }

  private async matchVariantLoopAsync(
    result: VariantMatchedResult<Theme>,
    startIndex: number,
    pendingHandler: PromiseLike<any>,
    pendingVariant: VariantObject<Theme>,
    pendingProcessed: string,
    leftToRight: boolean,
    context: VariantContext<Theme>,
  ): Promise<VariantMatchedResult<Theme>[]> {
    const variantsList = this.config.variants
    const variantsLen = variantsList.length
    const [raw,, handlers, variants] = result
    let applied = false

    const firstOutcome = this.finishVariantHandler(result, pendingVariant, await pendingHandler, pendingProcessed, leftToRight, context)
    if (firstOutcome !== 'continue' && firstOutcome !== 'applied')
      return firstOutcome
    if (firstOutcome === 'applied') {
      applied = true
      if (handlers.length > 500)
        throw new Error(`Too many variants applied to "${raw}"`)
    }

    if (!applied) {
      const processed = result[1]
      for (let i = startIndex + 1; i < variantsLen; i++) {
        const v = variantsList[i]
        if (!v.multiPass && variants.has(v))
          continue
        const rawHandler = await v.match(processed, context)
        const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
        if (outcome === 'continue')
          continue
        if (outcome !== 'applied')
          return outcome
        applied = true
        break
      }
      if (!applied)
        return [result]
      if (handlers.length > 500)
        throw new Error(`Too many variants applied to "${raw}"`)
    }

    while (applied) {
      applied = false
      const processed = result[1]
      for (let i = 0; i < variantsLen; i++) {
        const v = variantsList[i]
        if (!v.multiPass && variants.has(v))
          continue
        const rawHandler = await v.match(processed, context)
        const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
        if (outcome === 'continue')
          continue
        if (outcome !== 'applied')
          return outcome
        applied = true
        break
      }
      if (!applied)
        break
      if (handlers.length > 500)
        throw new Error(`Too many variants applied to "${raw}"`)
    }
    return [result]
  }

  private matchVariantLoop(
    result: VariantMatchedResult<Theme>,
    leftToRight: boolean,
    context: VariantContext<Theme>,
  ): VariantMatchedResult<Theme>[] | Promise<VariantMatchedResult<Theme>[]> {
    const variantsList = this.config.variants
    const variantsLen = variantsList.length
    const dispatch = variantsLen > 4
      ? getVariantDispatch(this.config)
      : undefined
    const [raw,, handlers, variants] = result

    if (dispatch?.hasHints) {
      let applied = true
      while (applied) {
        applied = false
        const processed = result[1]
        if (!processed.length)
          break
        const code = processed.charCodeAt(0)
        const hasSep = hasAnySeparator(processed, dispatch)
        const bucket = hasSep
          ? (code < 128
              ? dispatch.sepAscii[code]
              : dispatch.sepOther)
          : (code < 128
              ? dispatch.noSepAscii[code]
              : dispatch.noSepOther)

        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i]
          const v = entry.variant
          if (!v.multiPass && variants.size > 0 && variants.has(v))
            continue
          if (!matchesCompiledVariant(processed, entry))
            continue
          const rawHandler = v.match(processed, context)
          if (!rawHandler)
            continue
          if (isThenable(rawHandler)) {
            const fullIdx = this.config.variants.indexOf(v)
            return this.matchVariantLoopAsync(result, fullIdx === -1
              ? 0
              : fullIdx, rawHandler, v, processed, leftToRight, context)
          }
          const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
          if (outcome === 'continue')
            continue
          if (outcome !== 'applied')
            return outcome
          applied = true
          break
        }
        if (!applied)
          break
        if (handlers.length > 500)
          throw new Error(`Too many variants applied to "${raw}"`)
      }
      return [result]
    }

    let applied = true
    while (applied) {
      applied = false
      const processed = result[1]
      for (let i = 0; i < variantsLen; i++) {
        const v = variantsList[i]
        if (!v.multiPass && variants.size > 0 && variants.has(v))
          continue
        const rawHandler = v.match(processed, context)
        if (!rawHandler)
          continue
        if (isThenable(rawHandler))
          return this.matchVariantLoopAsync(result, i, rawHandler, v, processed, leftToRight, context)
        const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
        if (outcome === 'continue')
          continue
        if (outcome !== 'applied')
          return outcome
        applied = true
        break
      }
      if (!applied)
        break
      if (handlers.length > 500)
        throw new Error(`Too many variants applied to "${raw}"`)
    }
    return [result]
  }

  /**
   * Internal fast path: returns `null` when zero variants matched (allocating nothing).
   * @internal
   */
  matchVariantsFast(
    raw: string,
    current?: string,
  ): readonly VariantMatchedResult<Theme>[] | null | Promise<readonly VariantMatchedResult<Theme>[] | null> {
    const variantsList = this.config.variants
    const variantsLen = variantsList.length
    if (variantsLen === 0)
      return null

    const processed = current || raw
    if (!processed.length)
      return null

    const dispatch = variantsLen > 4
      ? getVariantDispatch(this.config)
      : undefined
    if (dispatch?.hasHints) {
      const code = processed.charCodeAt(0)
      const hasSep = hasAnySeparator(processed, dispatch)
      const bucket = hasSep
        ? (code < 128
            ? dispatch.sepAscii[code]
            : dispatch.sepOther)
        : (code < 128
            ? dispatch.noSepAscii[code]
            : dispatch.noSepOther)

      const bLen = bucket.length
      if (bLen === 0)
        return null

      let context: VariantContext<Theme> | undefined
      const leftToRight = this.config.variantApplyOrder === 'left-to-right'
      for (let i = 0; i < bLen; i++) {
        const entry = bucket[i]
        if (!matchesCompiledVariant(processed, entry))
          continue
        if (!context) {
          context = {
            rawSelector: raw,
            theme: this.config.theme,
            generator: this,
          }
        }
        const v = entry.variant
        const rawHandler = v.match(processed, context)
        if (!rawHandler)
          continue
        if (isThenable(rawHandler)) {
          const result: VariantMatchedResult<Theme> = [
            raw,
            processed,
            [],
            new Set<Variant<Theme>>(),
          ]
          const fullIdx = variantsList.indexOf(v)
          return this.matchVariantLoopAsync(result, fullIdx === -1
            ? 0
            : fullIdx, rawHandler, v, processed, leftToRight, context)
        }
        if (isString(rawHandler) && rawHandler === processed)
          continue

        const result: VariantMatchedResult<Theme> = [
          raw,
          processed,
          [],
          new Set<Variant<Theme>>(),
        ]
        const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
        if (outcome === 'continue')
          continue
        if (outcome !== 'applied')
          return outcome
        return this.matchVariantLoop(result, leftToRight, context)
      }
      return null
    }

    const context: VariantContext<Theme> = {
      rawSelector: raw,
      theme: this.config.theme,
      generator: this,
    }
    const leftToRight = this.config.variantApplyOrder === 'left-to-right'

    // First pass: scan variants without allocating handlers[] or variants Set until something matches
    for (let i = 0; i < variantsLen; i++) {
      const v = variantsList[i]
      const rawHandler = v.match(processed, context)
      if (!rawHandler)
        continue
      if (isThenable(rawHandler)) {
        const result: VariantMatchedResult<Theme> = [
          raw,
          processed,
          [],
          new Set<Variant<Theme>>(),
        ]
        return this.matchVariantLoopAsync(result, i, rawHandler, v, processed, leftToRight, context)
      }
      if (isString(rawHandler) && rawHandler === processed)
        continue

      const result: VariantMatchedResult<Theme> = [
        raw,
        processed,
        [],
        new Set<Variant<Theme>>(),
      ]
      const outcome = this.finishVariantHandler(result, v, rawHandler, processed, leftToRight, context)
      if (outcome === 'continue')
        continue
      if (outcome !== 'applied')
        return outcome
      return this.matchVariantLoop(result, leftToRight, context)
    }

    return null
  }

  /** @internal */
  matchVariantsSyncOrAsync(
    raw: string,
    current?: string,
  ): readonly VariantMatchedResult<Theme>[] | Promise<readonly VariantMatchedResult<Theme>[]> {
    const res = this.matchVariantsFast(raw, current)
    if (res === null) {
      return [
        [
          raw,
          current || raw,
          [],
          new Set<Variant<Theme>>(),
        ],
      ]
    }
    if (isThenable(res)) {
      return Promise.resolve(res).then(r => r ?? [
        [
          raw,
          current || raw,
          [],
          new Set<Variant<Theme>>(),
        ],
      ])
    }
    return res
  }

  async matchVariants(
    raw: string,
    current?: string,
  ): Promise<readonly VariantMatchedResult<Theme>[]> {
    return this.matchVariantsSyncOrAsync(raw, current)
  }

  private runPostprocess(obj: UtilObject): UtilObject[] {
    let utilities: UtilObject[] = [obj]
    const postprocessors = this.config.postprocess
    for (let i = 0; i < postprocessors.length; i++) {
      const p = postprocessors[i]
      const next: UtilObject[] = []
      for (let j = 0; j < utilities.length; j++) {
        const util = utilities[j]
        const processed = p(util)
        if (Array.isArray(processed)) {
          for (let k = 0; k < processed.length; k++) {
            const item = processed[k]
            if (item != null)
              next.push(item)
          }
        }
        else {
          next.push(processed || util)
        }
      }
      utilities = next
    }
    return utilities
  }

  private applyVariants(
    parsed: ParsedUtil,
    variantHandlers = parsed[4],
    raw = parsed[1],
    branchState?: { choices: number[], baseSelector: string, result?: SelectorBranchResult },
  ): UtilObject[] {
    if (variantHandlers.length === 0) {
      const obj: UtilObject = {
        selector: toEscapedSelector(raw),
        entries: parsed[2],
        parent: undefined,
        layer: undefined,
        sort: undefined,
        noMerge: undefined,
      }
      return this.config.postprocess.length === 0
        ? [obj]
        : this.runPostprocess(obj)
    }

    const leftToRight = this.config.variantApplyOrder === 'left-to-right'

    // Fast path for a single simple variant handler without a custom `handle`
    if (variantHandlers.length === 1 && !leftToRight && !variantHandlers[0].handle) {
      const v = variantHandlers[0]
      const entries = v.body?.(parsed[2]) || parsed[2]
      const baseSelector = toEscapedSelector(raw)
      const selector = v.selector?.(baseSelector, entries) || baseSelector
      const parents = Array.isArray(v.parent)
        ? v.parent
        : undefined
      const parent = parents ? parents[0] : (v.parent as string | undefined)
      const parentOrder = parents ? parents[1] : undefined
      if (parent != null && parentOrder != null)
        this.tokenProcessor.setParentOrder(parent, parentOrder)
      const obj: UtilObject = {
        selector,
        entries,
        parent,
        layer: v.layer,
        sort: v.sort,
        noMerge: undefined,
      }
      return this.config.postprocess.length === 0
        ? [obj]
        : this.runPostprocess(obj)
    }

    const handlers = !branchState && variantHandlers.length > 1
      ? variantHandlers.slice().sort((a, b) => (a.order || 0) - (b.order || 0))
      : variantHandlers

    // identifies this application of the variants for the handlers, see `VariantHandlerContext.application`
    const application = {}
    // in `left-to-right` mode the `parentOrder`, `sort` and `layer` set by the handlers injected
    // by the rule are defaults, the first variant of the utility setting them decides
    const defaults: Partial<Pick<VariantHandlerContext, 'parentOrder' | 'sort' | 'layer'>> = {}
    const decided = { parentOrder: false, sort: false, layer: false }
    // a value decided by a variant is kept even when it is `undefined`, like the one of the leftmost
    // variant in `right-to-left` mode (an arbitrary `group-[...]` or a pseudo element resets the `sort`)
    const decide = <K extends keyof typeof defaults>(input: VariantHandlerContext, key: K): (typeof defaults)[K] =>
      decided[key]
        ? input[key]
        : input[key] ?? defaults[key]
    const seed = (input: VariantHandlerContext): VariantHandlerContext => leftToRight
      ? {
          ...input,
          parentOrder: decide(input, 'parentOrder'),
          sort: decide(input, 'sort'),
          layer: decide(input, 'layer'),
        }
      : input

    let parentOrders: Map<string, number | undefined> | undefined
    let leftToRightAncestry: ParentAncestry | undefined
    let splitCursor = 0
    let branchCounts: number[] | undefined
    const recordParent = (input: VariantHandlerContext) => {
      if (input.parent != null)
        (parentOrders ??= new Map()).set(input.parent, input.parentOrder)
      return input
    }

    const handler = handlers
      .reduceRight(
        (previous, v) => (input: VariantHandlerContext) => {
          const entries = v.body?.(input.entries) || input.entries
          const parents: [string | undefined, number | undefined] = Array.isArray(v.parent)
            ? v.parent
            : [v.parent, undefined]

          const selector = v.selector?.(input.selector, entries)

          // the leftmost variant decides the position of the rule (`sort`), of its block (`parentOrder`)
          // and its layer: it is applied last by default, in `left-to-right` mode it is applied first
          // so its values are kept over the ones set by the following variants
          const next = (output: VariantHandlerContext) => {
            const sel = output.selector
            if (sel && sel !== input.selector && sel.includes(',', sel.startsWith(input.selector)
              ? input.selector.length
              : 0)) {
              const parts = splitSelectorList(sel)
              if (parts) {
                const idx = splitCursor++
                ;(branchCounts ??= [])[idx] = parts.length
                output = { ...output, selector: parts[branchState?.choices[idx] ?? 0] ?? parts[0] }
              }
            }
            if (!leftToRight) {
              recordParent(output)
              return previous({ ...output, application })
            }
            if (decided.parentOrder && output.parent != null && output.parent !== input.parent)
              (leftToRightAncestry ??= []).push(output.parentOrder)
            const keep = <K extends keyof typeof defaults>(key: K): VariantHandlerContext[K] => {
              if (!isUtilityVariant(v)) {
                // a handler injected by the rule sets the default, also when it clears it
                if (key in output)
                  defaults[key] = output[key]
                return input[key]
              }
              if (decided[key])
                return input[key]
              // a handler setting the value decides it, also when it sets it to `undefined`
              if (key in output)
                decided[key] = true
              return output[key]
            }
            return previous({
              ...output,
              application,
              parentOrder: keep('parentOrder'),
              sort: keep('sort'),
              layer: keep('layer'),
            })
          }

          // in `left-to-right` mode the handlers injected by the rule build on the defaults set before them
          const base = leftToRight && !isUtilityVariant(v)
            ? defaults
            : input
          const context: VariantHandlerContext = {
            ...input,
            entries,
            selector: selector || input.selector,
            parent: parents[0] || input.parent,
            parentOrder: parents[1] ?? (leftToRight && decided.parentOrder
              ? undefined
              : base.parentOrder),
            layer: v.layer ?? base.layer,
            sort: v.sort ?? base.sort,
          }
          // in `left-to-right` mode the values still unset are left out, so that `keep` can tell a
          // handler setting one to `undefined` from a handler passing it through
          if (leftToRight) {
            for (const key of ['parentOrder', 'layer', 'sort'] as const) {
              if (context[key] === undefined)
                delete context[key]
            }
          }

          return (v.handle ?? defaultVariantHandler)(leftToRight
            ? context
            : recordParent(context), next)
        },
        seed,
      )

    const baseSelector = branchState
      ? branchState.baseSelector
      : toEscapedSelector(raw)
    const variantContextResult = handler({
      prefix: '',
      selector: baseSelector,
      pseudo: '',
      entries: parsed[2],
      application,
    })

    const { parent, parentOrder } = variantContextResult
    if (parent != null && parentOrder != null)
      this.tokenProcessor.setParentOrder(parent, parentOrder)

    let ancestry: ParentAncestry = []
    if (parent != null) {
      if (leftToRight) {
        if (leftToRightAncestry)
          ancestry = leftToRightAncestry
      }
      else if (parentOrders) {
        let prefix = parent
        let index = prefix.lastIndexOf(' $$ ')
        while (index !== -1) {
          prefix = prefix.slice(0, index)
          ancestry.push(parentOrders.get(prefix))
          index = prefix.lastIndexOf(' $$ ')
        }
      }
    }

    const obj: UtilObject = {
      selector: `${variantContextResult.prefix}${variantContextResult.selector}${variantContextResult.pseudo}`,
      entries: variantContextResult.entries,
      parent,
      layer: variantContextResult.layer,
      sort: variantContextResult.sort,
      noMerge: variantContextResult.noMerge,
    }

    if (branchState) {
      branchState.result = { obj, ancestry, counts: branchCounts ?? [] }
      return []
    }
    if (branchCounts) {
      return expandSelectorBranches(
        raw,
        { obj, ancestry, counts: branchCounts },
        (choices) => {
          const state: { choices: number[], baseSelector: string, result?: SelectorBranchResult } = { choices, baseSelector }
          this.applyVariants(parsed, handlers, raw, state)
          return state.result!
        },
        (combined, combinedAncestry) => {
          const processed = this.config.postprocess.length === 0
            ? [combined]
            : this.runPostprocess(combined)
          if (combinedAncestry.length) {
            for (let i = 0; i < processed.length; i++) {
              this.tokenProcessor.setParentAncestries(processed[i], [
                processed[i].parent === combined.parent
                  ? combinedAncestry
                  : [],
              ])
            }
          }
          return processed
        },
      )
    }

    const utilities = this.config.postprocess.length === 0
      ? [obj]
      : this.runPostprocess(obj)
    if (ancestry.length) {
      for (let i = 0; i < utilities.length; i++) {
        this.tokenProcessor.setParentAncestries(utilities[i], [
          utilities[i].parent === parent
            ? ancestry
            : [],
        ])
      }
    }
    return utilities
  }

  constructCustomCSS(
    context: Readonly<RuleContext<Theme>>,
    body: CSSObject | CSSEntries,
    overrideSelector?: string,
  ): string {
    const normalizedBody = normalizeCSSEntries(body)
    if (isString(normalizedBody))
      return normalizedBody

    return this.applyVariants([
      0,
      overrideSelector || context.rawSelector,
      normalizedBody,
      undefined,
      context.variantHandlers,
    ])
      .map(({ selector, entries, parent }) => {
        // Rules that return their CSS as a raw string bypass the scope
        // placeholder expansion applied to normal utilities at render time,
        // so expand the `$$` slots left by prefix- and parent-based variants
        // here.
        const css = `${applyScope(selector)}{${entriesToCss(entries)}}`
        if (parent) {
          return wrapWithParent(parent, css)
        }
        return css
      })
      .join('')
  }

  /** @internal */
  parseUtilSyncOrAsync(
    input: string | VariantMatchedResult<Theme>,
    context: RuleContext<Theme>,
    internal = false,
    shortcutPrefix?: string | string[] | undefined,
  ): (ParsedUtil | RawUtil)[] | undefined | Promise<(ParsedUtil | RawUtil)[] | undefined> {
    if (isString(input)) {
      const vrOrPromise = this.matchVariantsSyncOrAsync(input)
      if (isThenable(vrOrPromise))
        return Promise.resolve(vrOrPromise).then(vr => this.parseUtilVariants(vr, context, internal, shortcutPrefix))
      return this.parseUtilVariants(vrOrPromise, context, internal, shortcutPrefix)
    }
    return this.parseSingleUtil(input, context, internal, shortcutPrefix)
  }

  private parseUtilVariants(
    variantResults: readonly VariantMatchedResult<Theme>[],
    context: RuleContext<Theme>,
    internal: boolean,
    shortcutPrefix?: string | string[] | undefined,
  ): (ParsedUtil | RawUtil)[] | undefined | Promise<(ParsedUtil | RawUtil)[] | undefined> {
    if (variantResults.length === 1)
      return this.parseSingleUtil(variantResults[0], context, internal, shortcutPrefix)

    const results: ((ParsedUtil | RawUtil)[] | undefined | Promise<(ParsedUtil | RawUtil)[] | undefined>)[] = Array.from({ length: variantResults.length })
    let hasAsync = false
    for (let i = 0; i < variantResults.length; i++) {
      const res = this.parseSingleUtil(variantResults[i], context, internal, shortcutPrefix)
      if (isThenable(res))
        hasAsync = true
      results[i] = res
    }
    if (hasAsync) {
      return Promise.all(results).then((resolved) => {
        const parsed: (ParsedUtil | RawUtil)[] = []
        for (let i = 0; i < resolved.length; i++) {
          const items = resolved[i]
          if (items) {
            for (let j = 0; j < items.length; j++) {
              if (items[j])
                parsed.push(items[j])
            }
          }
        }
        return parsed.length ? parsed : undefined
      })
    }
    const parsed: (ParsedUtil | RawUtil)[] = []
    for (let i = 0; i < results.length; i++) {
      const items = results[i] as (ParsedUtil | RawUtil)[] | undefined
      if (items) {
        for (let j = 0; j < items.length; j++) {
          if (items[j])
            parsed.push(items[j])
        }
      }
    }
    return parsed.length ? parsed : undefined
  }

  private parseSingleUtil(
    [raw, processed, variantHandlers]: VariantMatchedResult<Theme>,
    context: RuleContext<Theme>,
    internal: boolean,
    shortcutPrefix?: string | string[] | undefined,
  ): (ParsedUtil | RawUtil)[] | undefined | Promise<(ParsedUtil | RawUtil)[] | undefined> {
    if (this.config.details)
      context.rules = context.rules ?? []

    // Avoid context pollution in loop with await
    const scopeContext = {
      ...context,
      variantHandlers,
    }

    // use map for static rules
    const staticMatch = this.config.rulesStaticMap[processed]
    if (staticMatch) {
      if (staticMatch[1] && (internal || !staticMatch[2]?.internal)) {
        return this.resolveCSSResult(raw, staticMatch[1], staticMatch, scopeContext)
      }
    }

    const dispatch = (!shortcutPrefix && (this.config.rulesDynamic.length > 4 || this.tokenProcessor.cacheSize >= 4))
      ? getDynamicRuleDispatch(this.config)
      : undefined
    if (dispatch?.smallRules) {
      const small = dispatch.smallRules
      const len = small.length
      if (len === 0)
        return undefined
      const code = processed.length > 0
        ? processed.charCodeAt(0)
        : -1
      for (let i = 0; i < len; i++) {
        const entry = small[i]
        if (entry.charCode !== -1 && code !== entry.charCode)
          continue
        if (entry.prefix && !processed.startsWith(entry.prefix))
          continue
        if (entry.requiredSub && !processed.includes(entry.requiredSub))
          continue

        const rule = entry.rule
        const [matcher, handler, meta] = rule
        if (meta?.internal && !internal)
          continue

        let unprefixed = processed
        if (meta?.prefix) {
          const prefixes = toArray(meta.prefix)
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null) {
            i = skipSamePrefix(small, i)
            continue
          }
          unprefixed = processed.slice(prefix.length)
        }

        const match = unprefixed.match(matcher)
        if (!match)
          continue

        const result = handler(match, scopeContext)
        if (!result)
          continue

        if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
          return this.continueDynamicCompiledAsync(raw, processed, scopeContext, internal, small, i, rule, result)
        }

        let finalResult: any = result
        if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
          finalResult = Array.from(finalResult).filter(notNull)
        }

        const resolvedResult = this.resolveCSSResult(raw, finalResult, rule, scopeContext)
        if (resolvedResult)
          return resolvedResult
      }
      return undefined
    }

    if (dispatch) {
      const code = processed.length > 0
        ? processed.charCodeAt(0)
        : -1
      const hasDash = processed.includes('-')
      const candidates = hasDash
        ? (code >= 0 && code < 128
            ? (dispatch.asciiBuckets[code] ?? dispatch.wildcard)
            : (code >= 128
                ? (dispatch.otherBuckets?.get(code) ?? dispatch.wildcard)
                : dispatch.wildcard))
        : (code >= 0 && code < 128
            ? (dispatch.noDashAsciiBuckets[code] ?? dispatch.noDashWildcard)
            : (code >= 128
                ? (dispatch.otherBuckets?.get(code) ?? dispatch.noDashWildcard)
                : dispatch.noDashWildcard))

      const len = candidates.length
      for (let i = 0; i < len; i++) {
        const compiled = candidates[i]
        if (compiled.prefix && !processed.startsWith(compiled.prefix))
          continue
        if (compiled.requiredSub && !processed.includes(compiled.requiredSub))
          continue

        const rule = compiled.rule
        const [matcher, handler, meta] = rule
        if (meta?.internal && !internal)
          continue

        let unprefixed = processed
        if (meta?.prefix) {
          const prefixes = toArray(meta.prefix)
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null) {
            i = skipSamePrefix(candidates, i)
            continue
          }
          unprefixed = processed.slice(prefix.length)
        }

        const match = unprefixed.match(matcher)
        if (!match)
          continue

        const result = handler(match, scopeContext)
        if (!result)
          continue

        if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
          return this.continueDynamicCompiledAsync(raw, processed, scopeContext, internal, candidates, i, rule, result)
        }

        let finalResult: any = result
        if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
          finalResult = Array.from(finalResult).filter(notNull)
        }

        const resolvedResult = this.resolveCSSResult(raw, finalResult, rule, scopeContext)
        if (resolvedResult)
          return resolvedResult
      }
      return undefined
    }

    // Fallback path when shortcutPrefix is provided or config was mutated without dispatch
    const dynamicRules = this.config.rulesDynamic
    for (let i = 0; i < dynamicRules.length; i++) {
      const rule = dynamicRules[i]
      const [matcher, handler, meta] = rule
      if (meta?.internal && !internal)
        continue

      let unprefixed = processed
      if (meta?.prefix) {
        const prefixes = toArray(meta.prefix)
        if (shortcutPrefix) {
          const shortcutPrefixes = toArray(shortcutPrefix)
          if (!prefixes.some(p => shortcutPrefixes.includes(p)))
            continue
        }
        else {
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null)
            continue
          unprefixed = processed.slice(prefix.length)
        }
      }

      const match = unprefixed.match(matcher)
      if (!match)
        continue

      const result = handler(match, scopeContext)
      if (!result)
        continue

      if (isThenable(result) || (typeof result !== 'string' && Symbol.asyncIterator in result)) {
        return this.continueDynamicFallbackAsync(raw, processed, scopeContext, internal, shortcutPrefix, dynamicRules, i, rule, result)
      }

      let finalResult: any = result
      if (typeof finalResult !== 'string' && !Array.isArray(finalResult) && Symbol.iterator in finalResult) {
        finalResult = Array.from(finalResult).filter(notNull)
      }

      const resolvedResult = this.resolveCSSResult(raw, finalResult, rule, scopeContext)
      if (resolvedResult)
        return resolvedResult
    }
    return undefined
  }

  private async resolveAsyncRuleResult(
    raw: string,
    rawResult: any,
    rule: Rule<Theme>,
    scopeContext: RuleContext<Theme>,
  ): Promise<(ParsedUtil | RawUtil)[] | undefined> {
    let result = await rawResult
    if (!result)
      return undefined

    if (typeof result !== 'string') {
      if (Symbol.asyncIterator in result) {
        const entries: (CSSValueInput | string)[] = []
        for await (const r of result) {
          if (r)
            entries.push(r)
        }
        result = entries
      }
      else if (Symbol.iterator in result && !Array.isArray(result)) {
        result = Array.from(result).filter(notNull)
      }
    }

    return this.resolveCSSResult(raw, result, rule, scopeContext)
  }

  private async continueDynamicCompiledAsync(
    raw: string,
    processed: string,
    scopeContext: RuleContext<Theme>,
    internal: boolean,
    candidates: readonly { rule: any, prefix?: string }[],
    startIndex: number,
    firstRule: Rule<Theme>,
    firstResult: any,
  ): Promise<(ParsedUtil | RawUtil)[] | undefined> {
    const firstResolved = await this.resolveAsyncRuleResult(raw, firstResult, firstRule, scopeContext)
    if (firstResolved)
      return firstResolved

    for (let i = startIndex + 1; i < candidates.length; i++) {
      const compiled = candidates[i]
      if (compiled.prefix && !processed.startsWith(compiled.prefix))
        continue
      const rule = compiled.rule
      const [matcher, handler, meta] = rule
      if (meta?.internal && !internal)
        continue
      let unprefixed = processed
      if (meta?.prefix) {
        const prefixes = toArray(meta.prefix)
        const prefix = prefixes.find(p => processed.startsWith(p))
        if (prefix == null)
          continue
        unprefixed = processed.slice(prefix.length)
      }
      const match = unprefixed.match(matcher)
      if (!match)
        continue
      const resolved = await this.resolveAsyncRuleResult(raw, handler(match, scopeContext), rule, scopeContext)
      if (resolved)
        return resolved
    }
    return undefined
  }

  private async continueDynamicFallbackAsync(
    raw: string,
    processed: string,
    scopeContext: RuleContext<Theme>,
    internal: boolean,
    shortcutPrefix: string | string[] | undefined,
    dynamicRules: readonly any[],
    startIndex: number,
    firstRule: Rule<Theme>,
    firstResult: any,
  ): Promise<(ParsedUtil | RawUtil)[] | undefined> {
    const firstResolved = await this.resolveAsyncRuleResult(raw, firstResult, firstRule, scopeContext)
    if (firstResolved)
      return firstResolved

    for (let i = startIndex + 1; i < dynamicRules.length; i++) {
      const rule = dynamicRules[i]
      const [matcher, handler, meta] = rule
      if (meta?.internal && !internal)
        continue
      let unprefixed = processed
      if (meta?.prefix) {
        const prefixes = toArray(meta.prefix)
        if (shortcutPrefix) {
          const shortcutPrefixes = toArray(shortcutPrefix)
          if (!prefixes.some(p => shortcutPrefixes.includes(p)))
            continue
        }
        else {
          const prefix = prefixes.find(p => processed.startsWith(p))
          if (prefix == null)
            continue
          unprefixed = processed.slice(prefix.length)
        }
      }
      const match = unprefixed.match(matcher)
      if (!match)
        continue
      const resolved = await this.resolveAsyncRuleResult(raw, handler(match, scopeContext), rule, scopeContext)
      if (resolved)
        return resolved
    }
    return undefined
  }

  async parseUtil(
    input: string | VariantMatchedResult<Theme>,
    context: RuleContext<Theme>,
    internal = false,
    shortcutPrefix?: string | string[] | undefined,
  ): Promise<(ParsedUtil | RawUtil)[] | undefined> {
    return this.parseUtilSyncOrAsync(input, context, internal, shortcutPrefix)
  }

  private resolveCSSResult = (
    raw: string,
    result: CSSValueInput | string | (CSSValueInput | string)[],
    rule: Rule<Theme>,
    context: RuleContext<Theme>,
  ) => {
    const normalized = normalizeCSSValues(result)
    let hasNonEmpty = false
    for (let i = 0; i < normalized.length; i++) {
      if (normalized[i].length > 0) {
        hasNonEmpty = true
        break
      }
    }
    if (!hasNonEmpty)
      return undefined

    if (this.config.details)
      context.rules!.push(rule)
    this.tokenProcessor.activateRule(rule)
    const meta = rule[2]

    const out: (ParsedUtil | RawUtil)[] = []
    for (let nIdx = 0; nIdx < normalized.length; nIdx++) {
      const css = normalized[nIdx]
      if (!css.length)
        continue

      if (isString(css)) {
        out.push([meta!.__index!, css, meta])
        continue
      }

      // Fast path: check if any control symbol ($$...) exists in entries
      let hasControlSymbol = false
      for (let i = 0; i < css.length; i++) {
        const k = css[i][0]
        if (k.charCodeAt(0) === 36 && k.charCodeAt(1) === 36) {
          hasControlSymbol = true
          break
        }
      }

      if (!hasControlSymbol) {
        out.push([
          meta!.__index!,
          raw,
          css as CSSEntries,
          meta,
          context.variantHandlers,
        ])
        continue
      }

      // Extract variants from special symbols
      const utilityVariants = [...context.variantHandlers]
      let variants = context.variantHandlers
      let entryMeta = meta
      const setVariant = (variant: (typeof variants)[number]) => {
        variants = [variant, ...variants]
      }
      const setMeta = (partial: Partial<RuleMeta>) => {
        entryMeta = {
          ...entryMeta,
          ...partial,
        }
      }
      for (const entry of css as CSSEntriesInput) {
        switch (entry[0]) {
          case symbols.variants:
            if (typeof entry[1] === 'function') {
              variants = entry[1](variants, context) || variants
            }
            else {
              variants = [
                ...toArray(entry[1]),
                ...variants,
              ]
            }
            break
          case symbols.parent:
            setVariant({ parent: entry[1] })
            break
          case symbols.selector:
            setVariant({ selector: entry[1] })
            break
          case symbols.layer:
            setVariant({ layer: entry[1] })
            break
          case symbols.sort:
            setMeta({ sort: entry[1] })
            break
          case symbols.noMerge:
            setMeta({ noMerge: entry[1] })
            break
          case symbols.noScope:
            setMeta({ noScope: entry[1] })
            break
          case symbols.body:
            (entry as unknown as CSSEntry)[0] = VirtualKey
            break
        }
      }

      // the variants of the utility are the handlers matched for it and the ones a callback may
      // have cloned or rebuilt from them (a missing property and `undefined` being the same),
      // the other handlers are injected by the rule
      const sameHandler = (a: VariantHandler, b: VariantHandler) => {
        const keys = new Set([
          ...Object.keys(a),
          ...Object.keys(b),
        ])
        return keys.size > 0 && [...keys].every(key => (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key])
      }
      const isDerived = (handler: VariantHandler) => utilityVariants.some(utility => utility === handler || sameHandler(handler, utility))
      // a copy of a variant modified by a callback keeps its mark, drop it
      variants = variants.map(handler => isDerived(handler)
        ? markUtilityVariant(handler)
        : unmarkUtilityVariant(handler))

      out.push([
        meta!.__index!,
        raw,
        css as CSSEntries,
        entryMeta,
        variants,
      ])
    }
    return out
  }

  stringifyUtil(
    parsed?: ParsedUtil | RawUtil,
    context?: RuleContext<Theme>,
  ): StringifiedUtil<Theme>[] | undefined {
    if (!parsed)
      return
    if (isRawUtil(parsed)) {
      return [
        [
          parsed[0],
          undefined,
          parsed[1],
          undefined,
          parsed[2],
          this.config.details ? context : undefined,
          undefined,
        ],
      ]
    }

    const utilities = this.applyVariants(parsed)
    const parsedMeta = parsed[3]
    const detailsContext = this.config.details ? context : undefined
    const propertyIndex = this.getPropertyIndex()
    const plainSelector = toEscapedSelector(parsed[1])
    const result: StringifiedUtil<Theme>[] = []
    for (let i = 0; i < utilities.length; i++) {
      const util = utilities[i]
      const body = entriesToCss(util.entries)
      if (!body)
        continue

      let ruleMeta: RuleMeta
      if (!detailsContext && util.layer === undefined && util.sort === undefined && parsedMeta) {
        ruleMeta = parsedMeta
      }
      else if (!parsedMeta) {
        ruleMeta = {
          layer: util.layer,
        }
      }
      else {
        const { layer: metaLayer, sort: metaSort, ...meta } = parsedMeta
        ruleMeta = {
          ...meta,
          layer: util.layer ?? metaLayer,
          sort: metaSort,
        }
      }
      const output: StringifiedUtil<Theme> = [
        parsed[0],
        util.selector,
        body,
        util.parent,
        ruleMeta,
        detailsContext,
        util.noMerge,
      ]
      // `util.sort` is the variant handler's position, not the rule's sort: keep it on the util so
      // `ruleMeta.sort` stays the value the rule itself declared
      if (util.sort !== undefined)
        (output as VariantSortCarrier)[VARIANT_SORT] = util.sort
      const ancestries = this.tokenProcessor.getParentAncestries(util)
      if (ancestries.length > 1 || ancestries[0].length > 0)
        this.tokenProcessor.setParentAncestries(output, ancestries)
      if (propertyIndex || this.config.variantOrder) {
        // `-mt-1` and `!p-1` are variants too, but they only change the values: they keep their own
        // selector, so they are emitted where the plain utility would be
        const hasVariant = util.parent || util.selector !== plainSelector
          ? 1
          : 0
        const anchor = typeof ruleMeta.sort === 'string'
          ? ruleMeta.sort
          : undefined
        this.tokenProcessor.setSortKey(output, readSortKey(
          util.entries,
          propertyIndex,
          parsed[1],
          hasVariant
            ? this.variantIndicesOf(parsed[4])
            : undefined,
          anchor,
        ))
      }
      result.push(output)
    }
    return result
  }

  /** @internal */
  expandShortcutSyncOrAsync(
    input: string,
    context: RuleContext<Theme>,
    depth = 5,
    skipVariantMatch = false,
  ): [(string | ShortcutInlineValue)[], RuleMeta | undefined] | undefined | Promise<[(string | ShortcutInlineValue)[], RuleMeta | undefined] | undefined> {
    if (depth === 0)
      return undefined

    const shortcuts = this.config.shortcuts
    const shortcutsLen = shortcuts.length
    if (shortcutsLen === 0)
      return undefined

    let meta: RuleMeta | undefined
    let result: string | ShortcutValue[] | undefined
    let stringResult: string[] | undefined
    let inlineResult: ShortcutInlineValue[] | undefined
    // a second lookup can only differ after a match, or with a stateful matcher
    let retryLookup = false

    for (let i = 0; i < shortcutsLen; i++) {
      const s = shortcuts[i]
      let unprefixed = input
      if (s[2]?.prefix) {
        const prefixes = toArray(s[2].prefix)
        const prefix = prefixes.find(p => input.startsWith(p))
        if (prefix == null)
          continue
        unprefixed = input.slice(prefix.length)
      }
      if (isStaticShortcut(s)) {
        if (s[0] === unprefixed) {
          retryLookup = true
          meta = meta || s[2]
          result = s[1]
          if (this.config.details) {
            context.shortcuts = context.shortcuts ?? []
            context.shortcuts.push(s)
          }
          break
        }
      }
      else {
        const match = unprefixed.match(s[0])
        retryLookup ||= !!match || isStatefulMatcher(s[0])
        if (match)
          result = s[1](match, context)
        if (result) {
          meta = meta || s[2]
          if (this.config.details) {
            context.shortcuts = context.shortcuts ?? []
            context.shortcuts.push(s)
          }
          break
        }
      }
    }

    if (!result && skipVariantMatch)
      return undefined

    if (result) {
      stringResult = uniq(toArray(result).filter(isString).map(s => expandVariantGroup(s.trim()).split(/\s+/g)).flat())
      inlineResult = toArray(result).filter(i => !isString(i)).map(i => ({ handles: [], value: i }))
    }

    if (!result && !skipVariantMatch) {
      return this.expandShortcutAsync(input, context, retryLookup, depth, skipVariantMatch)
    }

    if (!stringResult?.length && !inlineResult?.length)
      return undefined

    return this.finishExpandShortcut(stringResult, inlineResult, meta, context, depth)
  }

  private async finishExpandShortcut(
    stringResult: string[] | undefined,
    inlineResult: ShortcutInlineValue[] | undefined,
    meta: RuleMeta | undefined,
    context: RuleContext<Theme>,
    depth: number,
  ): Promise<[(string | ShortcutInlineValue)[], RuleMeta | undefined] | undefined> {
    return [
      [
        (await Promise.all(toArray(stringResult).map(async s => ((await this.expandShortcut(s, context, depth - 1))?.[0]) || [s]))),
        inlineResult!,
      ].flat(2).filter(x => !!x),
      meta,
    ]
  }

  private async expandShortcutAsync(
    input: string,
    context: RuleContext<Theme>,
    retryLookup: boolean,
    depth = 5,
    skipVariantMatch = false,
  ): Promise<[(string | ShortcutInlineValue)[], RuleMeta | undefined] | undefined> {
    if (depth === 0)
      return

    const recordShortcut = this.config.details
      ? (s: Shortcut<Theme>) => {
          context.shortcuts = context.shortcuts ?? []
          context.shortcuts.push(s)
        }
      : noop

    let meta: RuleMeta | undefined
    let result: string | ShortcutValue[] | undefined
    let stringResult: string[] | undefined
    let inlineResult: ShortcutInlineValue[] | undefined

    for (const s of retryLookup
      ? this.config.shortcuts
      : []) {
      let unprefixed = input
      if (s[2]?.prefix) {
        const prefixes = toArray(s[2].prefix)
        const prefix = prefixes.find(i => input.startsWith(i))
        if (prefix == null)
          continue
        unprefixed = input.slice(prefix.length)
      }
      if (isStaticShortcut(s)) {
        if (s[0] === unprefixed) {
          meta = meta || s[2]
          result = s[1]
          recordShortcut(s)
          break
        }
      }
      else {
        const match = unprefixed.match(s[0])
        if (match)
          result = s[1](match, context)
        if (result) {
          meta = meta || s[2]
          recordShortcut(s)
          break
        }
      }
    }

    if (result) {
      stringResult = uniq(toArray(result).filter(isString).map(s => expandVariantGroup(s.trim()).split(/\s+/g)).flat())
      inlineResult = toArray(result).filter(i => !isString(i)).map(i => ({ handles: [], value: i }))
    }

    // expand nested shortcuts with variants
    if (!result && !skipVariantMatch) {
      const matched = isString(input)
        ? await this.matchVariants(input)
        : [input]
      for (const match of matched) {
        const [raw, inputWithoutVariant, handles] = match
        if (raw !== inputWithoutVariant) {
          const expanded = await this.expandShortcut(inputWithoutVariant, context, depth - 1)
          if (expanded) {
            // the matcher is always the last occurrence, the variants may contain
            // it as well (e.g. `[&_.btn]:btn`), so the earlier ones have to be kept
            const matcherIndex = raw.lastIndexOf(inputWithoutVariant)
            stringResult = expanded[0].filter(isString).map(item => matcherIndex === -1
              ? raw
              : raw.slice(0, matcherIndex) + item + raw.slice(matcherIndex + inputWithoutVariant.length))
            inlineResult = (expanded[0].filter(i => !isString(i)) as ShortcutInlineValue[]).map((item) => {
              // the variants of the shortcut wrap the ones of its utilities
              const shortcutFirst = this.config.variantApplyOrder === 'left-to-right'
              return {
                handles: shortcutFirst
                  ? [
                      ...handles,
                      ...item.handles,
                    ]
                  : [
                      ...item.handles,
                      ...handles,
                    ],
                value: item.value,
              }
            })
          }
        }
      }
    }

    if (!stringResult?.length && !inlineResult?.length)
      return

    return [
      [
        (await Promise.all(toArray(stringResult).map(async s => ((await this.expandShortcut(s, context, depth - 1))?.[0]) || [s]))),
        inlineResult!,
      ].flat(2).filter(x => !!x),
      meta,
    ]
  }

  async expandShortcut(
    input: string,
    context: RuleContext<Theme>,
    depth = 5,
    skipVariantMatch = false,
  ): Promise<[(string | ShortcutInlineValue)[], RuleMeta | undefined] | undefined> {
    return this.expandShortcutSyncOrAsync(input, context, depth, skipVariantMatch)
  }

  async stringifyShortcuts(
    parent: VariantMatchedResult<Theme>,
    context: RuleContext<Theme>,
    expanded: (string | ShortcutInlineValue)[],
    meta: RuleMeta = { layer: this.config.shortcutsLayer },
  ): Promise<StringifiedUtil<Theme>[] | undefined> {
    const layerMap = new BetterMap<string | undefined, TwoKeyMap<string, string | undefined, [[CSSEntries, boolean, number | undefined][], number, 0 | 1, VariantPosition[] | undefined]>>()

    const parsed = (
      await Promise.all(uniq(expanded)
        .map(async (i) => {
          const result = isString(i)
            // rule
            ? await this.parseUtil(i, context, true, meta.prefix) as ParsedUtil[]
            // inline CSS value in shortcut
            : [
                [
                  Number.POSITIVE_INFINITY,
                  '{inline}',
                  normalizeCSSEntries(i.value),
                  undefined,
                  i.handles,
                ] as ParsedUtil,
              ]

          if (!result && this.config.warn)
            warnOnce(`unmatched utility "${i}" in shortcut "${parent[1]}"`)
          return result || []
        })))
      .flat(1)
      .filter(Boolean)
      .sort((a, b) => a[0] - b[0])

    const [raw, , parentVariants] = parent
    const plainSelector = toEscapedSelector(raw)
    const rawStringifiedUtil: StringifiedUtil<Theme>[] = []
    for (const item of parsed) {
      if (isRawUtil(item)) {
        rawStringifiedUtil.push([
          item[0],
          undefined,
          item[1],
          undefined,
          item[2],
          this.config.details ? context : undefined,
          undefined,
        ])
        continue
      }

      const isNoMerge = Object.fromEntries(item[2])[symbols.shortcutsNoMerge]
      const shortcutVariants = isNoMerge
        ? []
        : parentVariants
      // the variants of the shortcut wrap the ones of its utilities, the handlers injected by
      // the rules keep being applied before all of them
      const variants = this.config.variantApplyOrder === 'left-to-right' && shortcutVariants.length
        ? [
            ...item[4].filter(h => !isUtilityVariant(h)),
            ...shortcutVariants,
            ...item[4].filter(isUtilityVariant),
          ]
        : [
            ...item[4],
            ...shortcutVariants,
          ]
      for (const util of this.applyVariants(item, variants, raw)) {
        const { selector, entries, parent, sort, noMerge, layer } = util
        // find existing layer and merge
        const selectorMap = layerMap.getFallback(layer ?? meta.layer, new TwoKeyMap())
        // find existing selector/mediaQuery pair and merge
        const mapItem = selectorMap.getFallback(selector, parent, [[], item[0], 0, undefined])
        if (parent || selector !== plainSelector) {
          mapItem[2] = 1
          mapItem[3] ??= this.variantIndicesOf(variants)
        }
        const utilAncestries = this.tokenProcessor.getParentAncestries(util)
        if (mapItem[0].length || utilAncestries.length > 1 || utilAncestries[0].length > 0) {
          this.tokenProcessor.setParentAncestries(mapItem, [
            ...(mapItem[0].length
              ? this.tokenProcessor.getParentAncestries(mapItem)
              : []),
            ...utilAncestries,
          ])
        }
        // add entries
        mapItem[0].push([entries, !!(noMerge ?? item[3]?.noMerge), sort])
      }
    }

    // A block takes the index of its lowest utility, so `active:scale` could place `.btn:active`
    // before `.btn:hover`. Keep the blocks of one parent in variant sort order, as for the same
    // utilities used directly, by raising a block to the index of the block before it.
    for (const selectorMap of layerMap.values()) {
      const blocksByParent = new BetterMap<string | undefined, { block: [unknown, number, 0 | 1, VariantPosition[] | undefined], sort: number }[]>()
      selectorMap.map((block, _, parent) => blocksByParent.getFallback(parent, []).push({
        block,
        sort: Math.max(...block[0].map(([, , sort]) => sort ?? 0)),
      }))
      for (const blocks of blocksByParent.values()) {
        let index = Number.NEGATIVE_INFINITY
        blocks
          .sort((a, b) => a.sort - b.sort || (a.block[1] < b.block[1]
            ? -1
            : a.block[1] > b.block[1]
              ? 1
              : 0))
          .forEach(({ block }) => {
            block[1] = index = Math.max(block[1], index)
          })
      }
    }

    // the blocks of one shortcut keep the order of the utilities inside it (base, hover, then active):
    // they share the property part of the key, and each block carries the variant depth of its selector
    const propertyIndex = this.getPropertyIndex()
    const wantsKey = !!propertyIndex || !!this.config.variantOrder
    const anchor = typeof meta.sort === 'string'
      ? meta.sort
      : undefined
    let shortcutOrder: number | number[] = []
    let shortcutCount = 0
    if (wantsKey) {
      const allEntries: CSSEntries = []
      for (const selectorMap of layerMap.values()) {
        const blocks = selectorMap.map(item => item[0])
        for (const block of blocks) {
          for (let i = 0; i < block.length; i++)
            allEntries.push(...block[i][0])
        }
      }
      const [order, count] = readSortKey(allEntries, propertyIndex, raw, undefined, anchor)
      shortcutOrder = order
      shortcutCount = count
    }

    return rawStringifiedUtil.concat(layerMap
      .flatMap((selectorMap, layer) =>
        selectorMap
          .map((item, selector, joinedParents) => {
            const [e, index, , variantsIndices] = item
            const itemAncestries = this.tokenProcessor.getParentAncestries(item)
            const stringify = (flatten: boolean, noMerge: boolean, entrySortPair: [CSSEntries, number | undefined][]): (StringifiedUtil<Theme> | undefined)[] => {
              const maxSort = Math.max(...entrySortPair.map(e => e[1] ?? 0))
              const hasHandlerSort = entrySortPair.some(e => e[1] !== undefined)
              const entriesList = entrySortPair.map(e => e[0])
              return (flatten
                ? [
                    entriesList.flat(1),
                  ]
                : entriesList).map((entries: CSSEntries): StringifiedUtil<Theme> | undefined => {
                const body = entriesToCss(entries)
                if (body) {
                  const output: StringifiedUtil<Theme> = [
                    index,
                    selector,
                    body,
                    joinedParents,
                    { ...meta, noMerge, layer },
                    this.config.details ? context : undefined,
                    undefined,
                  ]
                  if (hasHandlerSort)
                    (output as VariantSortCarrier)[VARIANT_SORT] = maxSort
                  if (itemAncestries.length > 1 || itemAncestries[0].length > 0)
                    this.tokenProcessor.setParentAncestries(output, itemAncestries)
                  if (wantsKey) {
                    this.tokenProcessor.setSortKey(output, [
                      shortcutOrder,
                      shortcutCount,
                      raw,
                      variantsIndices ?? [],
                    ])
                  }
                  return output
                }
                return undefined
              })
            }

            const merges = [
              [
                e.filter(([, noMerge]) => noMerge).map(([entries, , sort]) => [entries, sort]),
                true,
              ],
              [
                e.filter(([, noMerge]) => !noMerge).map(([entries, , sort]) => [entries, sort]),
                false,
              ],
            ] as [[CSSEntries, number | undefined][], boolean][]

            return merges.map(([e, noMerge]) => [
              ...stringify(false, noMerge, e.filter(([entries]) => entries.some(entry => (entry as unknown as ControlSymbolsEntry)[0] === symbols.shortcutsNoMerge))),
              ...stringify(true, noMerge, e.filter(([entries]) => entries.every(entry => (entry as unknown as ControlSymbolsEntry)[0] !== symbols.shortcutsNoMerge))),
            ])
          })
          .flat(2)
          .filter(Boolean) as StringifiedUtil<Theme>[],
      ))
  }

  isBlocked(raw: string): boolean {
    return this.tokenProcessor.isBlocked(raw, this.config.blocklist)
  }

  getBlocked(raw: string): [BlocklistValue, BlocklistMeta | undefined] | undefined {
    return this.tokenProcessor.getBlocked(raw, this.config.blocklist)
  }
}

export class UnoGenerator<Theme extends object = object> extends UnoGeneratorInternal<Theme> {
  /**
   * @deprecated `new UnoGenerator` is deprecated, please use `createGenerator()` instead
   */
  constructor(
    userConfig: UserConfig<Theme> = {},
    defaults: UserConfigDefaults<Theme> = {},
  ) {
    super(userConfig, defaults)
    console.warn('`new UnoGenerator()` is deprecated, please use `createGenerator()` instead')
  }
}

export async function createGenerator<Theme extends object = object>(
  config?: UserConfig<Theme>,
  defaults?: UserConfigDefaults<Theme>,
): Promise<UnoGenerator<Theme>> {
  return UnoGeneratorInternal.create(config, defaults)
}

export const regexScopePlaceholder = /\s\$\$\s+/g
export function hasScopePlaceholder(css: string) {
  return regexScopePlaceholder.test(css)
}

function applyScope(css: string, scope?: string) {
  if (css.includes('$$') && hasScopePlaceholder(css)) {
    return css.replace(regexScopePlaceholder, scope
      ? ` ${scope} `
      : ' ')
  }
  if (!scope)
    return css
  const parts = splitSelectorList(css)
  return parts
    ? parts.map(s => `${scope} ${s}`).join(',')
    : `${scope} ${css}`
}

interface SelectorBranchResult {
  obj: UtilObject
  ancestry: ParentAncestry
  counts: number[]
}

function expandSelectorBranches(
  raw: string,
  first: SelectorBranchResult,
  runBranch: (choices: number[]) => SelectorBranchResult,
  finalize: (obj: UtilObject, ancestry: ParentAncestry) => UtilObject[],
): UtilObject[] {
  const collected = [first]
  const explore = (prefix: number[], counts: number[]) => {
    for (let i = counts.length - 1; i >= prefix.length; i--) {
      for (let c = 1; c < counts[i]; c++) {
        if (collected.length >= 500)
          throw new Error(`Too many selector branches generated for "${raw}"`)
        const choices = prefix.slice()
        while (choices.length < i)
          choices.push(0)
        choices.push(c)
        const res = runBranch(choices)
        collected.push(res)
        if (res.counts.length > choices.length)
          explore(choices, res.counts)
      }
    }
  }
  explore([], first.counts)

  // Recombine branches with identical metadata and declarations into comma-separated selectors.
  const groups: { obj: UtilObject, selectors: string[], ancestry: ParentAncestry, css?: string }[] = []
  for (const { obj, ancestry } of collected) {
    const match = groups.find(g =>
      g.obj.parent === obj.parent && g.obj.layer === obj.layer && g.obj.sort === obj.sort && g.obj.noMerge === obj.noMerge
      && g.ancestry.length === ancestry.length && g.ancestry.every((v, i) => v === ancestry[i])
      && (g.obj.entries === obj.entries || (g.css ??= entriesToCss(g.obj.entries)) === entriesToCss(obj.entries)),
    )
    if (match) {
      match.selectors.push(obj.selector)
    }
    else {
      groups.push({
        obj,
        selectors: [obj.selector],
        ancestry,
      })
    }
  }

  const utilities: UtilObject[] = []
  for (const { obj, selectors, ancestry } of groups) {
    utilities.push(...finalize(selectors.length === 1
      ? obj
      : {
          ...obj,
          selector: selectors.join(','),
        }, ancestry))
  }
  return utilities
}

function splitSelectorList(selector: string): string[] | undefined {
  if (!selector.includes(','))
    return undefined
  let paren = 0
  let bracket = 0
  let quote = 0
  let start = 0
  let parts: string[] | undefined
  for (let i = 0; i < selector.length; i++) {
    const ch = selector.charCodeAt(i)
    if (ch === 92 /* \ */) {
      i++
    }
    else if (quote) {
      if (ch === quote)
        quote = 0
    }
    else if (ch === 39 /* ' */ || ch === 34 /* " */) {
      quote = ch
    }
    else if (ch === 40 /* ( */) {
      paren++
    }
    else if (ch === 41 /* ) */ && paren > 0) {
      paren--
    }
    else if (ch === 91 /* [ */) {
      bracket++
    }
    else if (ch === 93 /* ] */ && bracket > 0) {
      bracket--
    }
    else if (ch === 44 /* , */ && !paren && !bracket) {
      const part = selector.slice(start, i).trim()
      if (!part)
        return undefined
      parts ??= []
      parts.push(part)
      start = i + 1
    }
  }
  if (!parts)
    return undefined
  const last = selector.slice(start).trim()
  if (!last)
    return undefined
  parts.push(last)
  return parts
}

function wrapWithParent(parent: string, css: string, nl = '') {
  const parents = parent.split(' $$ ')
  return `${parents.join('{')}{${nl}${css}${nl}${'}'.repeat(parents.length)}`
}

const attributifyRe = /^\[(.+?)(~?=)"(.*)"\]$/

export function toEscapedSelector(raw: string) {
  if (raw.charCodeAt(0) === 91 && attributifyRe.test(raw))
    return raw.replace(attributifyRe, (_, n, s, i) => `[${e(n)}${s}"${e(i)}"]`)
  return `.${e(raw)}`
}

function defaultVariantHandler(input: VariantHandlerContext, next: (input: VariantHandlerContext) => VariantHandlerContext) {
  return next(input)
}
