import type { Variant } from '@unocss/core'
import type { PresetWind4Options } from '..'
import type { Theme } from '../theme'
import { variantAria, variantTaggedAriaAttributes } from './aria'
import { variantBreakpoints } from './breakpoints'
import { variantChildren } from './children'
import { variantCombinators, variantSvgCombinators } from './combinators'
import { variantContainerQuery } from './container'
import { variantColorsMediaOrClass, variantColorsScheme } from './dark'
import { variantDataAttribute, variantTaggedDataAttributes } from './data'
import { variantLanguageDirections } from './directions'
import { variantImportant } from './important'
import { variantInert } from './inert'
import { variantContrasts, variantCustomMedia, variantForcedColors, variantInvertedColors, variantMotions, variantNoscript, variantOrientations, variantPointers, variantPrint, variantScripting } from './media'
import {
  variantCssLayer,
  variantImplicitGroup,
  variantInternalLayer,
  variantScope,
  variantSelector,
  variantStickyHover,
  variantTheme,
  variantVariables,
} from './misc'
import { variantNegative } from './negative'
import { placeholderModifier } from './placeholder'
import { variantPartClasses, variantPseudoClassesAndElements, variantPseudoClassFunctions, variantTaggedPseudoClasses } from './pseudo'
import { variantStartingStyle } from './startingstyle'
import { variantSupports } from './supports'

export function variants(options: PresetWind4Options): Variant<Theme>[] {
  // The array order is the registration order the emitted order sorts by (`variantOrder: 'index'`),
  // and it also decides which variant claims a token first, so it follows Tailwind's own order:
  // child selectors, then the group/peer pseudo classes, the plain ones, `supports`, the media
  // queries, the breakpoints, the directions, the color schemes, and `print` last.
  return [
    variantAria,
    variantDataAttribute,
    variantCssLayer,

    variantSelector,
    variantInternalLayer,
    variantNegative,
    variantStartingStyle,
    variantImportant(),
    ...variantChildren,

    placeholderModifier,
    ...variantTaggedPseudoClasses(options),
    ...variantPseudoClassesAndElements(),
    variantPseudoClassFunctions(),

    variantSupports,
    variantNoscript,
    variantScripting,
    variantCustomMedia,
    ...variantContrasts,
    ...variantMotions,
    ...variantOrientations,
    ...variantForcedColors,
    ...variantInvertedColors,
    ...variantPointers,
    variantContainerQuery,
    variantBreakpoints(),
    ...variantCombinators,
    ...variantSvgCombinators,

    variantPartClasses,
    ...variantLanguageDirections,
    ...variantColorsMediaOrClass(options),
    ...variantColorsScheme,
    variantScope,
    variantInert,

    variantVariables,
    ...variantTaggedDataAttributes,
    ...variantTaggedAriaAttributes,

    variantTheme,

    // variantSpaceAndDivide,
    ...variantStickyHover,
    variantImplicitGroup,
    variantPrint,
  ].flat()
}
