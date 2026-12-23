export const numberWithUnitRE = /^(-?\d*(?:\.\d+)?)(px|pt|pc|%|r?(?:em|ex|lh|cap|ch|ic)|(?:[sld]?v|cq)(?:[whib]|min|max)|in|cm|mm|rpx)?$/i
export const numberRE = /^(-?\d*(?:\.\d+)?)$/
export const unitOnlyRE = /^(px|lh|[sld]?v[wh])$/i
export const unitOnlyMap: Record<string, number> = {
  px: 1,
  lh: 1,
  vw: 100,
  vh: 100,
  svw: 100,
  svh: 100,
  dvw: 100,
  dvh: 100,
  lvh: 100,
  lvw: 100,
}
export const bracketTypeRe = /^\[(color|image|length|size|width|position|quoted|string|number|family):/i
// `[length:3px]` and its Tailwind v4 shorthand `(length:--foo)`
export const sizeTypeHintRE = /^[[(](?:length|size|width):/i
export const splitComma = /,(?![^()]*\))/g
export const remRE = /(-?[.\d]+)rem/g
// After an operand, `---name` is a subtraction followed by `--name`, as in
// `calc(100%---spacing(50))`, so the match starts at the second dash.
export const cssVarsRE = /(?!(?<=[\w%)\]])---)(?<!var\()--([\w.-]+)(\([^)]+\)|,[#.\s\w]+)?/g
//                                                          ^ There may not have been any other special cases matched; this needs further improvement.
