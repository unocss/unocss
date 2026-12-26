import type { ResolvedConfig, UnoGenerator } from '@unocss/core'
import { defaultSortLayers } from '@unocss/core'
import { getColorString } from '../utils/color'

const MAX_COLORS_PER_CONFIG = 5000

type TokenResult = Awaited<ReturnType<UnoGenerator['parseToken']>>

interface SuggestionColor {
  color: string | undefined
  /** The token results that the color was generated from, `undefined` for a token without a match. */
  results: TokenResult[]
}

// `setConfig` replaces the config object, so a config change starts with no colors.
const colorsByConfig = new WeakMap<ResolvedConfig<any>, Map<string, SuggestionColor>>()

/** These hooks run on each generation and can return different results for the same suggestion. */
function hasGenerationHooks({ processors, sortLayers, outputToCssLayers }: ResolvedConfig<any>) {
  return !!processors?.length
    || sortLayers !== defaultSortLayers
    || (!!outputToCssLayers && typeof outputToCssLayers === 'object' && !!outputToCssLayers.cssLayerName)
}

async function generateColor(uno: UnoGenerator, tokens: string[]): Promise<SuggestionColor> {
  const { css, matched } = await uno.generate(new Set(tokens), {
    preflights: false,
    safelist: false,
    extendedInfo: true,
  })
  return {
    color: getColorString(css),
    results: tokens.map(token => matched.get(token)?.data),
  }
}

/**
 * The generator returns the same result object for a token until it drops that result,
 * for example in `invalidateToken`.
 */
async function isCurrent(uno: UnoGenerator, tokens: string[], { results }: SuggestionColor) {
  for (let i = 0; i < tokens.length; i++) {
    if ((await uno.parseToken(tokens[i]) ?? undefined) !== results[i])
      return false
  }
  return true
}

/** Get the color of a suggestion, or `undefined` when it has none. Repeated calls reuse the result when it is safe. */
export async function getSuggestionColor(uno: UnoGenerator, value: string): Promise<string | undefined> {
  // Read once: the config can change while the CSS is generated.
  const config = uno.config
  const tokens = config.presets.some(p => p.name === '@unocss/preset-attributify')
    ? [value, `[${value}=""]`]
    : [value]
  if (hasGenerationHooks(config))
    return (await generateColor(uno, tokens)).color

  let colors = colorsByConfig.get(config)
  if (!colors) {
    colors = new Map()
    colorsByConfig.set(config, colors)
  }

  const cached = colors.get(value)
  if (cached && await isCurrent(uno, tokens, cached))
    return cached.color

  const generated = await generateColor(uno, tokens)

  // Removing single entries in insertion order is slow in V8, so a full map starts over.
  if (colors.size >= MAX_COLORS_PER_CONFIG)
    colors.clear()
  colors.set(value, generated)

  return generated.color
}
