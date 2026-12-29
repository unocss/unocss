import type { Variant } from '@unocss/core'
import type { PresetWind4Options } from '..'
import type { Theme } from '../theme'
import { variantAria, variantNotAria, variantTaggedAriaAttributes } from './aria'
import { variantBreakpoints } from './breakpoints'
import { variantChildren } from './children'
import { variantCombinators, variantSvgCombinators } from './combinators'
import { variantContainerQuery } from './container'
import { variantColorsMediaOrClass, variantColorsScheme, variantNotDark } from './dark'
import { variantDataAttribute, variantNotDataAttribute, variantTaggedDataAttributes } from './data'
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
import { variantNotSupports, variantSupports } from './supports'

export function variants(options: PresetWind4Options): Variant<Theme>[] {
  // The array order is the position the emitted order sorts by (`variantOrder: true`) and the order
  // a token is matched in, so it follows tailwind's registration order; the variants tailwind does
  // not have stay behind that chain.
  return [
    ...variantChildren,

    variantPseudoClassFunctions(['not', 'is', 'where']),
    // compound `not-*` variants sort at the `not` position, as Tailwind's compound root does
    variantNotAria,
    variantNotDataAttribute,
    variantNotSupports,
    variantNotDark,
    ...variantTaggedPseudoClasses(options),
    placeholderModifier,
    ...variantPseudoClassesAndElements(key => !key.startsWith('nth')),
    variantInert,

    // claim `in-data-*` and `in-aria-*` before the generic `in-` below does
    ...variantTaggedDataAttributes,
    ...variantTaggedAriaAttributes,

    variantImplicitGroup,
    variantPseudoClassFunctions(['has']),
    variantAria,
    variantDataAttribute,
    ...variantPseudoClassesAndElements(key => key.startsWith('nth')),
    variantSupports,

    ...variantMotions,
    ...variantContrasts,
    variantContainerQuery,
    variantBreakpoints(),

    ...variantOrientations,
    ...variantLanguageDirections,
    ...variantColorsMediaOrClass(options),
    ...variantColorsScheme,
    variantStartingStyle,

    variantPrint,
    ...variantForcedColors,
    ...variantInvertedColors,
    ...variantPointers,
    variantNoscript,

    variantSelector,

    variantCssLayer,
    variantInternalLayer,
    variantNegative,
    variantImportant(),
    ...variantCombinators,
    ...variantSvgCombinators,
    variantPartClasses,
    variantScope,
    variantVariables,
    variantTheme,
    ...variantStickyHover,
    variantScripting,
    variantCustomMedia,
  ].flat()
}
