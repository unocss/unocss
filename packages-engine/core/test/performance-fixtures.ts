import type { DynamicRule, Rule, Shortcut, UserConfig, Variant } from '@unocss/core'

const matchedToken = (index: number) => `matched-${index}`

function createTokens(size: number) {
  const matchedCount = Math.max(1, Math.floor(size * 0.1))
  return Array.from(
    { length: size },
    (_, index) => index < matchedCount
      ? matchedToken(index)
      : `candidate-${index}`,
  )
}

const dynamicRule: DynamicRule = [
  /^matched-(\d+)$/,
  ([, index]) => ({ '--matched': index }),
]

export const workloads = {
  typical: createTokens(2_000),
  large: createTokens(25_000),
}

export const extractionSource = workloads.typical.join(' ')

export const markupExtractionSource = Array.from({ length: 250 }, (_, index) =>
  `<div class="flex items-center px-4 py-2 matched-${index % 100} hover:matched-${index % 50} w-[342px] [&>span]:matched-${index % 20}" data-id="item-${index}">content-${index}</div>`).join('\n')

export const defaultProfile: UserConfig = {
  rules: [
    [
      'static-token',
      { color: 'red' },
    ],
    dynamicRule,
  ],
  preflights: [
    {
      getCSS: () => '*,::before{box-sizing:border-box}',
    },
  ],
}

export const variantProfile: UserConfig = {
  ...defaultProfile,
  variants: [
    {
      match: (matcher) => {
        if (!matcher.startsWith('hover:'))
          return
        return {
          matcher: matcher.slice('hover:'.length),
          selector: selector => `${selector}:hover`,
        }
      },
    },
  ],
}

export const customRuleProfile: UserConfig = {
  ...defaultProfile,
  rules: [
    dynamicRule,
    [
      /^value-(\d+)$/,
      ([, index]: RegExpMatchArray) => ({ '--value': index }),
    ],
  ],
}

export const variantToken = 'hover:matched-1'
export const customRuleToken = 'value-1'

// Synthetic preset-scale profile modeling real presets (~400 static rules, ~180 dynamic rules, 36 variants, shortcuts).
const presetScaleStaticRules: Rule[] = Array.from({ length: 400 }, (_, i) => [
  `s-${i}`,
  {
    '--s': String(i),
  },
])

const presetScaleDynamicRules: DynamicRule[] = Array.from({ length: 180 }, (_, i) => [
  new RegExp(`^d${i}-(\\d+)$`),
  ([, value]: RegExpMatchArray) => ({ [`--d${i}`]: value }),
])

const presetScaleVariants: Variant[] = Array.from({ length: 36 }, (_, i) => {
  const prefix = `v${i}:`
  const isMedia = i % 3 === 0
  return {
    name: `v${i}`,
    matchHint: { prefix, requiresSeparator: true },
    match(matcher: string) {
      if (!matcher.startsWith(prefix))
        return
      const rest = matcher.slice(prefix.length)
      return isMedia
        ? { matcher: rest, parent: `@media (min-width: ${400 + i * 20}px)` }
        : {
            matcher: rest,
            selector: (s: string) => `${s}:is(.v${i})`,
          }
    },
  }
})

const presetScaleShortcuts: Shortcut[] = [
  ['btn', 's-0 d0-4'],
  ['card', 's-1 d1-8'],
  [
    /^badge-(\d+)$/,
    ([, n]: RegExpMatchArray) => `s-2 d2-${n}`,
  ],
]

export const presetScaleProfile: UserConfig = {
  rules: [
    ...presetScaleStaticRules,
    ...presetScaleDynamicRules,
  ],
  variants: presetScaleVariants,
  shortcuts: presetScaleShortcuts,
}

export const presetScaleTokens: string[] = Array.from({ length: 4_000 }, (_, i) => {
  if (i < 300)
    return `s-${i}`
  if (i < 600)
    return `d${i % 180}-${i}`
  if (i < 900)
    return `v${i % 36}:v${(i + 5) % 36}:d${i % 180}-${i}`
  if (i < 1_000) {
    return i % 3 === 0
      ? 'btn'
      : i % 3 === 1
        ? 'card'
        : `badge-${i}`
  }
  return i % 2 === 0
    ? `componentPropName${i}`
    : `handleClickEvent_${i}`
})

export const cssSerializationProfile: UserConfig = {
  layers: {
    base: 0,
    default: 1,
    utilities: 2,
  },
  rules: [
    // Intentionally produces duplicate CSS bodies across tokens to exercise selector merging.
    [
      /^merge-(\d+)$/,
      ([, n]: RegExpMatchArray) => ({ color: `var(--c-${Number(n) % 40})` }),
      { layer: 'utilities' },
    ],
    [
      /^base-(\d+)$/,
      ([, n]: RegExpMatchArray) => ({ padding: `${Number(n) % 20}px` }),
      { layer: 'base' },
    ],
    [
      /^util-(\d+)$/,
      ([, n]: RegExpMatchArray) => ({ margin: `${n}px` }),
    ],
  ],
  variants: [
    {
      name: 'md',
      matchHint: { prefix: 'md:', requiresSeparator: true },
      match(matcher: string) {
        if (!matcher.startsWith('md:'))
          return
        return {
          matcher: matcher.slice(3),
          parent: '@media (min-width: 768px)',
        }
      },
    },
    {
      name: 'lg',
      matchHint: { prefix: 'lg:', requiresSeparator: true },
      match(matcher: string) {
        if (!matcher.startsWith('lg:'))
          return
        return {
          matcher: matcher.slice(3),
          parent: '@media (min-width: 1024px)',
        }
      },
    },
  ],
}

export const cssSerializationTokens: string[] = Array.from({ length: 1_500 }, (_, i) => {
  const variant = i % 3 === 0
    ? ''
    : i % 3 === 1
      ? 'md:'
      : 'lg:'
  if (i % 5 === 0)
    return `${variant}base-${i}`
  if (i % 2 === 0)
    return `${variant}merge-${i}`
  return `${variant}util-${i}`
})

export const shortcutProfile: UserConfig = {
  rules: [
    [
      'px-4',
      { 'padding-left': '1rem', 'padding-right': '1rem' },
    ],
    [
      'py-2',
      { 'padding-top': '0.5rem', 'padding-bottom': '0.5rem' },
    ],
    [
      'rounded',
      { 'border-radius': '0.25rem' },
    ],
    [
      /^tone-(\d+)$/,
      ([, n]: RegExpMatchArray) => ({ '--tone': n }),
    ],
  ],
  variants: variantProfile.variants,
  shortcuts: [
    ['btn-base', 'px-4 py-2 rounded'],
    ['btn-primary', 'btn-base tone-1'],
    [
      /^pill-(\d+)$/,
      ([, n]: RegExpMatchArray) => `btn-base tone-${n}`,
    ],
  ],
}

export const shortcutTokens: string[] = [
  'btn-base',
  'btn-primary',
  'hover:btn-primary',
  ...Array.from({ length: 400 }, (_, i) => i % 2 === 0
    ? `pill-${i}`
    : `hover:pill-${i}`),
  ...Array.from({ length: 1_200 }, (_, i) => `candidate-${i}`),
]

export const mixedAsyncProfile: UserConfig = {
  rules: [
    [
      /^sync-(\d+)$/,
      ([, n]: RegExpMatchArray) => ({ '--sync': n }),
    ],
    [
      /^async-(\d+)$/,
      async ([, n]: RegExpMatchArray) => ({ '--async': n }),
    ],
  ],
}

export const mixedAsyncTokens: string[] = Array.from({ length: 2_000 }, (_, i) => {
  if (i < 150)
    return `sync-${i}`
  if (i < 200)
    return `async-${i}`
  return `candidate-${i}`
})

// Ordering profile: utilities over ten properties, six variants (selectors and at-rule blocks) and a
// property order that covers them, so a benchmark measures the ordering work itself rather than the
// size of a preset. The tokens are fixed, the variants are registered in a fixed order.
const orderingFamilies: [prefix: string, property: string][] = [
  ['p', 'padding'],
  ['m', 'margin'],
  ['w', 'width'],
  ['h', 'height'],
  ['gap', 'gap'],
  ['rounded', 'border-radius'],
  ['opacity', 'opacity'],
  ['shadow', 'box-shadow'],
  ['border', 'border-width'],
  ['text', 'color'],
]

const orderingValues = 30

function prefixVariant(prefix: string, selector: (input: string) => string): Variant {
  return {
    match: (matcher: string) => {
      if (!matcher.startsWith(prefix))
        return
      return {
        matcher: matcher.slice(prefix.length),
        selector,
      }
    },
  }
}

function mediaVariant(prefix: string, parent: string): Variant {
  return {
    match: (matcher: string) => {
      if (!matcher.startsWith(prefix))
        return
      return {
        matcher: matcher.slice(prefix.length),
        parent,
      }
    },
  }
}

export const orderingProfile: UserConfig = {
  rules: orderingFamilies.map(([prefix, property]) => [
    new RegExp(`^${prefix}-(\\d+)$`),
    ([, value]: RegExpMatchArray) => ({ [property]: `${value}px` }),
  ]),
  variants: [
    prefixVariant('hover:', selector => `${selector}:hover`),
    prefixVariant('focus:', selector => `${selector}:focus`),
    mediaVariant('dark:', '@media (prefers-color-scheme: dark)'),
    mediaVariant('sm:', '@media (min-width: 40rem)'),
    mediaVariant('print:', '@media print'),
  ],
  propertyOrder: orderingFamilies.map(([, property]) => property),
  variantOrder: true,
}

export const orderingTokens: string[] = [
  '',
  'hover:',
  'focus:',
  'dark:',
  'sm:',
  'print:',
].flatMap(variant =>
  orderingFamilies.flatMap(([prefix]) =>
    Array.from({ length: orderingValues }, (_, value) => `${variant}${prefix}-${value}`),
  ),
)
