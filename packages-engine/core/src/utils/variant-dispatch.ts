import type { ResolvedConfig, VariantObject } from '../types'

export const VARIANT_HINT_SYMBOL = Symbol.for('unocss.variant.hint')

export interface VariantHint {
  startChars?: string
  prefix?: string
  includes?: string
  includesAny?: string[]
  requiresSeparator?: boolean
}

export interface CompiledVariant<Theme extends object = object> {
  variant: VariantObject<Theme>
  prefix?: string
  includes?: string
  includesAny?: string[]
}

export interface VariantDispatch<Theme extends object = object> {
  hasHints: boolean
  hasDefaultSeparators: boolean
  separators: readonly string[]
  sepAscii: CompiledVariant<Theme>[][]
  noSepAscii: CompiledVariant<Theme>[][]
  sepOther: CompiledVariant<Theme>[]
  noSepOther: CompiledVariant<Theme>[]
}

const variantDispatchMap = new WeakMap<ResolvedConfig<any>, VariantDispatch<any>>()

const NO_HINTS_DISPATCH: VariantDispatch<any> = {
  hasHints: false,
  hasDefaultSeparators: true,
  separators: [':', '-'],
  sepAscii: [],
  noSepAscii: [],
  sepOther: [],
  noSepOther: [],
}

export function setVariantDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
  dispatch: VariantDispatch<Theme>,
) {
  variantDispatchMap.set(config, dispatch)
}

export function getVariantDispatch<Theme extends object>(
  config: ResolvedConfig<Theme>,
): VariantDispatch<Theme> {
  let dispatch = variantDispatchMap.get(config)
  if (!dispatch) {
    dispatch = createVariantDispatch(config.variants, config.separators)
    variantDispatchMap.set(config, dispatch)
  }
  return dispatch
}

export function createVariantDispatch<Theme extends object>(
  variants: readonly VariantObject<Theme>[],
  separators: readonly string[],
): VariantDispatch<Theme> {
  let hasHints = false
  for (let i = 0; i < variants.length; i++) {
    if ((variants[i] as any)[VARIANT_HINT_SYMBOL]) {
      hasHints = true
      break
    }
  }

  if (!hasHints)
    return NO_HINTS_DISPATCH

  const hasDefaultSeparators = separators.length === 2
    && ((separators[0] === ':' && separators[1] === '-') || (separators[0] === '-' && separators[1] === ':'))

  const sepAscii: CompiledVariant<Theme>[][] = Array.from({ length: 128 }, () => [])
  const noSepAscii: CompiledVariant<Theme>[][] = Array.from({ length: 128 }, () => [])
  const sepOther: CompiledVariant<Theme>[] = []
  const noSepOther: CompiledVariant<Theme>[] = []

  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i]
    const hint = (variant as any)[VARIANT_HINT_SYMBOL] as VariantHint | undefined
    if (!hint) {
      const entry: CompiledVariant<Theme> = { variant }
      for (let c = 0; c < 128; c++) {
        sepAscii[c].push(entry)
        noSepAscii[c].push(entry)
      }
      sepOther.push(entry)
      noSepOther.push(entry)
      continue
    }

    const entry: CompiledVariant<Theme> = {
      variant,
      prefix: hint.prefix,
      includes: hint.includes,
      includesAny: hint.includesAny,
    }

    let restrictedAscii: number[] | null = null
    let restrictedOther = false
    if (hint.prefix && hint.prefix.length > 0) {
      const code = hint.prefix.charCodeAt(0)
      if (code < 128)
        restrictedAscii = [code]
      else
        restrictedOther = true
    }
    else if (hint.startChars && hint.startChars.length > 0) {
      restrictedAscii = []
      for (let j = 0; j < hint.startChars.length; j++) {
        const code = hint.startChars.charCodeAt(j)
        if (code < 128) {
          if (!restrictedAscii.includes(code))
            restrictedAscii.push(code)
        }
        else {
          restrictedOther = true
        }
      }
    }

    if (restrictedAscii !== null || restrictedOther) {
      if (restrictedAscii) {
        for (let j = 0; j < restrictedAscii.length; j++) {
          const c = restrictedAscii[j]
          sepAscii[c].push(entry)
          if (!hint.requiresSeparator)
            noSepAscii[c].push(entry)
        }
      }
      if (restrictedOther) {
        sepOther.push(entry)
        if (!hint.requiresSeparator)
          noSepOther.push(entry)
      }
    }
    else {
      for (let c = 0; c < 128; c++) {
        sepAscii[c].push(entry)
        if (!hint.requiresSeparator)
          noSepAscii[c].push(entry)
      }
      sepOther.push(entry)
      if (!hint.requiresSeparator)
        noSepOther.push(entry)
    }
  }

  return {
    hasHints: true,
    hasDefaultSeparators,
    separators,
    sepAscii,
    noSepAscii,
    sepOther,
    noSepOther,
  }
}

export function hasAnySeparator(
  input: string,
  dispatch: VariantDispatch<any>,
): boolean {
  if (dispatch.hasDefaultSeparators)
    return input.includes(':') || input.includes('-')
  const seps = dispatch.separators
  for (let i = 0; i < seps.length; i++) {
    if (input.includes(seps[i]))
      return true
  }
  return false
}

export function matchesCompiledVariant(
  processed: string,
  entry: CompiledVariant<any>,
): boolean {
  if (entry.prefix && !processed.startsWith(entry.prefix))
    return false
  if (entry.includes && !processed.includes(entry.includes))
    return false
  if (entry.includesAny) {
    const any = entry.includesAny
    for (let i = 0; i < any.length; i++) {
      if (processed.includes(any[i]))
        return true
    }
    return false
  }
  return true
}
