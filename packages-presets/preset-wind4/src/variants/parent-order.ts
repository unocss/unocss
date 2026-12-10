/**
 * Positions of the variant blocks tailwind emits behind its width breakpoints (`3000 + i`). A block
 * without one sorts as `0`, in front of all of them; `ltr`, `rtl` and the class-based `dark` are
 * selector prefixes rather than blocks, so they cannot carry one.
 */
export const variantParentOrder = {
  portrait: 3040,
  landscape: 3041,
  colorScheme: 3050,
  starting: 3060,
  print: 3100,
  forcedColors: 3200,
  invertedColors: 3210,
  pointerNone: 3220,
  pointerCoarse: 3221,
  pointerFine: 3222,
  anyPointerNone: 3223,
  anyPointerCoarse: 3224,
  anyPointerFine: 3225,
  noscript: 3230,
} as const
