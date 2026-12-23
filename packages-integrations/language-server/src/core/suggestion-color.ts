import type { ResolvedConfig, UnoGenerator } from '@unocss/core'
import { defaultSortLayers } from '@unocss/core'
import { getColorString } from '../utils/color'
import { getCSS } from '../utils/css'

const MAX_COLORS_PER_CONFIG = 5000

// `setConfig` replaces the config object, so a config change starts with no colors.
const colorsByConfig = new WeakMap<ResolvedConfig<any>, Map<string, string | undefined>>()

/** These hooks run on each generation and can return different results for the same suggestion. */
function hasGenerationHooks({ processors, sortLayers, outputToCssLayers }: ResolvedConfig<any>) {
  return !!processors?.length
    || sortLayers !== defaultSortLayers
    || (typeof outputToCssLayers === 'object' && !!outputToCssLayers.cssLayerName)
}

async function generateColor(uno: UnoGenerator, config: ResolvedConfig<any>, value: string) {
  const isAttributify = config.presets.some(p => p.name === '@unocss/preset-attributify')
  return getColorString(await getCSS(uno, isAttributify
    ? [value, `[${value}=""]`]
    : value))
}

/** Get the color of a suggestion, or `undefined` when it has none. Repeated calls reuse the result when it is safe. */
export async function getSuggestionColor(uno: UnoGenerator, value: string): Promise<string | undefined> {
  // Read once: the config can change while the CSS is generated.
  const config = uno.config
  if (hasGenerationHooks(config))
    return generateColor(uno, config, value)

  let colors = colorsByConfig.get(config)
  if (!colors) {
    colors = new Map()
    colorsByConfig.set(config, colors)
  }

  if (colors.has(value))
    return colors.get(value)

  const color = await generateColor(uno, config, value)

  // Removing single entries in insertion order is slow in V8, so a full map starts over.
  if (colors.size >= MAX_COLORS_PER_CONFIG)
    colors.clear()
  colors.set(value, color)

  return color
}
