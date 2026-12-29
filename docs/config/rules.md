---
title: Rules
description: Writing custom rules for UnoCSS is super easy.
---

# Rules

Rules define utility classes and the resulting CSS. UnoCSS has many built-in rules but also allows for easily adding custom rules.

## Static rules

With this example:

```ts
rules: [
  [
    'm-1',
    { margin: '0.25rem' }
  ],
]
```

The following CSS will be generated whenever `m-1` is detected in users' codebase:

```css
.m-1 {
  margin: 0.25rem;
}
```

> **Note**: The body syntax follows CSS property syntax, eg. `font-weight` instead of `fontWeight`. If there is a hyphen `-` in the property name it should be quoted.
>
> ```ts
> rules: [
>   [
>     'font-bold',
>     { 'font-weight': 700 }
>   ],
> ]
> ```

## Dynamic rules

To make it smarter, change the matcher to a `RegExp` and the body to a function:

```ts
rules: [
  [
    /^m-(\d+)$/,
    ([, d]) => ({ margin: `${d / 4}rem` })
  ],
  // You can get rich context information from the second argument, such as `theme`, `symbols`, etc.
  [
    /^p-(\d+)$/,
    (match, ctx) => ({ padding: `${match[1] / 4}rem` })
  ],
]
```

The first argument of the body function is the `RegExp` match result that can be destructured to get the matched groups.

For example, with the following usage:

```html
<div class="m-100">
  <button class="m-3">
    <icon class="p-5" />
    My Button
  </button>
</div>
```

the corresponding CSS will be generated:

<!-- eslint-skip -->

```css
.m-100 { margin: 25rem; }
.m-3 { margin: 0.75rem; }
.p-5 { padding: 1.25rem; }
```

Congratulations! Now you've got your own powerful atomic CSS utilities. Enjoy!

## CSS Rules Fallback

In cases you might want to leverage CSS rules fallback to use new CSS features while also able to fallback to support old browsers, you can optionally return a 2D-array as the CSS representation for rules with the same keys. For example:

```ts
rules: [
  [
    /^h-(\d+)dvh$/,
    ([_, d]) => {
      return [
        ['height', `${d}vh`],
        ['height', `${d}dvh`],
      ]
    }
  ],
]
```

Which will make `h-100dvh` generates:

<!-- eslint-skip -->

```css
.h-100dvh { height: 100vh; height: 100dvh; }
```

## Special symbols

Since v0.61, UnoCSS supports special symbols to define additional meta information for your generated CSS. You can access the symbols from the `symbols` object from `@unocss/core` or the second argument of the dynamic rule matcher function.

For example:

::: code-group

```ts [Static Rules]
import { symbols } from '@unocss/core'

rules: [
  [
    'grid',
    {
      [symbols.parent]: '@supports (display: grid)',
      display: 'grid',
    }
  ],
]
```

```ts [Dynamic Rules]
rules: [
  [
    /^grid$/,
    ([, d], { symbols }) => {
      return {
        [symbols.parent]: '@supports (display: grid)',
        display: 'grid',
      }
    }
  ],
]
```

:::

:::info
The two snippets above are only equivalent when no static rule for `grid` already exists. Presets such as `preset-mini` ship `grid` as a static rule, and static rules are matched first, so with the default presets the dynamic version never runs for `grid`; see [Static rules are matched first](#static-rules-are-matched-first).
:::

Will generate:

```css
@supports (display: grid) {
  .grid {
    display: grid;
  }
}
```

:::tip
If you know exactly how a rule is generated, we recommend using **static rules** to improve UnoCSS performance.
:::

### Available symbols

| Symbols                    | Description                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `symbols.parent`           | The parent wrapper of the generated CSS rule (e.g., `@supports`, `@media`, etc.)                                                            |
| `symbols.selector`         | A function to modify the selector of the generated CSS rule (see example below)                                                             |
| `symbols.layer`            | Sets the UnoCSS layer of the generated CSS rule (can be string, function, or regex match)                                                   |
| `symbols.variants`         | An array of variant handlers applied to the current CSS object                                                                              |
| `symbols.shortcutsNoMerge` | Boolean to disable merging of the current rule in shortcuts                                                                                 |
| `symbols.noMerge`          | Boolean to disable merging of the current rule                                                                                              |
| `symbols.sort`             | Number to order between the utilities of the same rule, or a property name to [anchor](/config/#propertyorder) the utility to that property |
| `symbols.body`             | Fully control the body of the generated CSS rule (see [#4889](https://github.com/unocss/unocss/pull/4889))                                  |

`symbols.sort` places a utility in the [property order](/config/#propertyorder), it does not touch the variant order: a property name makes the utility sort where that property sorts, as if the rule declared it (a name the order does not know falls back to the properties the rule declares), and a number only breaks a remaining tie between the utilities one rule emits, after the token and the rule index have been compared.

```ts
rules: [
  // sorts with `display`, wherever the property order puts it
  [
    'my-display',
    { display: 'contents' },
    { sort: 'display' }
  ],
]
```

A rule that needs its utilities to carry a variant attaches the handlers with [`symbols.variants`](#available-symbols); those variants then take part in the [variant order](/config/#variantorder) like any other.

## Multi-selector rules

Since v0.61, UnoCSS supports multi-selector via [JavaScript Generator functions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Generator). And generates _multiple_ CSS rules from a _single_ rule.

For example:

::: code-group

```ts [Static Rules]
rules: [
  [
    'button-red',
    [
      { background: 'red' },
      {
        [symbols.selector]: selector => `${selector}:hover`,
        // https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix
        background: `color-mix(in srgb, red 90%, black)`
      },
    ]
  ],
]
```

```ts [Dynamic Rules]
rules: [
  [
    /^button-(.*)$/,
    function* ([, color], { symbols }) {
      yield {
        background: color
      }
      yield {
        [symbols.selector]: selector => `${selector}:hover`,
        // https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix
        background: `color-mix(in srgb, ${color} 90%, black)`
      }
    }
  ],
]
```

:::

Will generate multiple CSS rules:

```css
.button-red {
  background: red;
}
.button-red:hover {
  background: color-mix(in srgb, red 90%, black);
}
```

## Fully controlled rules

::: tip
This is an advanced feature, in most situations it won't be needed.
:::

When you really need some advanced rules that aren't covered by the combination of [Dynamic Rules](#dynamic-rules) and [Variants](/config/variants), UnoCSS also provides a way to give you full control to generate the CSS.

It allows you to return a string from the dynamic rule's body function which will be **directly** passed to the generated CSS (this also means you need to take care of things like CSS escaping, variant applying, CSS constructing, and so on).

```ts [uno.config.ts]
import { defineConfig, toEscapedSelector as e } from 'unocss'

export default defineConfig({
  rules: [
    [
      /^custom-(.+)$/,
      ([, name], { rawSelector, currentSelector, variantHandlers, theme }) => {
      // discard mismatched rules
        if (name.includes('something'))
          return

        // if you want, you can disable the variants for this rule
        if (variantHandlers.length)
          return
        const selector = e(rawSelector)
        // return a string instead of an object
        return `
${selector} {
  font-size: ${theme.fontSize.sm};
}
/* you can have multiple rules */
${selector}::after {
  content: 'after';
}
.foo > ${selector} {
  color: red;
}
/* or media queries */
@media (min-width: ${theme.breakpoints.sm}) {
  ${selector} {
    font-size: ${theme.fontSize.sm};
  }
}
`
      }
    ],
  ],
})
```

::: warning
The above method can fully control the generated CSS, but it cannot be extended through `variants`, losing the flexibility brought by its variant.

e.g. `hover:custom-xxx` -> The `hover` variant won't work.
:::

So if you want to fully customize the output while still enjoying the convenience of variants, you can consider using `symbols.body` to achieve this.

::: code-group

```ts [Static Rules]
import { symbols } from '@unocss/core'

rules: [
  [
    'custom-red',
    {
    // symbols.body doesn't need `{}` wrapping the styles
      [symbols.body]: `
      font-size: 1rem;
      &::after {
        content: 'after';
      }
      & > .bar {
        color: red;
      }
    `,
      [symbols.selector]: selector => `:is(${selector})`,
    }
  ]
]
```

```ts [Dynamic Rules]
rules: [
  [
    /^custom-(.+)$/,
    ([_, c], { symbols }) => {
      return {
        [symbols.body]: `
        font-size: 1rem;
        &::after {
          content: 'after';
        }
        & > .bar {
          color: ${c};
        }
      `,
        [symbols.selector]: selector => `:is(${selector})`,
      }
    }
  ]
]
```

:::

Will generate fully CSS rules from `hover:custom-red`:

```css
:is(.hover\:custom-red):hover {
  font-size: 1rem;
  &::after {
    content: 'after';
  }
  & > .bar {
    color: red;
  }
}
```

## Ordering

UnoCSS respects the order of the rules you defined in the generated CSS. Latter ones come with higher priority.

When using dynamic rules, it may match multiple tokens. The output of those matched under a single dynamic rule is sorted by code unit, with runs of digits compared as numbers: `p-2` comes before `p-10`, and arbitrary values come after literal ones. The order never depends on the host's locale or its ICU build. With neither `propertyOrder` nor `variantOrder` enabled, a numeric `symbols.sort` on the rule orders its utilities before that comparison; once either option builds a key, the token is compared first and the number only breaks ties left by it.

A preset may also define a [`propertyOrder`](/config/#propertyorder): utilities are then placed by the properties they declare, then by the token as written, the way Tailwind compares candidates. The rule order only separates the entries one shortcut emits, and a numeric `symbols.sort` on a rule only breaks ties left by the token comparison between its own utilities. `@unocss/preset-wind4` follows the order Tailwind CSS v4 uses, so `ring-1` lands after `shadow` and a border color after its width.

It may also define a [`variantOrder`](/config/#variantorder): utilities are then placed by where their variants sit in the preset's `variants`, and by the property order only when they carry the same variants. So `[&>*]:my-0` lands after `my-4` and wins on the child, and two different variants are emitted in the order the preset registers them.

### Static rules are matched first

For fast lookup, static rules (including the built-in rules provided by presets) are matched before dynamic rules. When a static rule already matches a token, the dynamic rules are not consulted.

This means a custom dynamic (regex) rule does **not** take over an existing built-in static rule. The built-in `grid` token is still served by its static rule; the dynamic rule only applies to tokens that have no static rule, such as `grid2`.

```ts
rules: [
  [
    /^grid(\d*)$/,
    ([, d], { symbols }) => {
      return {
        [symbols.parent]: '@supports (display: grid)',
        display: 'grid',
      }
    }
  ],
]
```

To replace a built-in static rule, remove that static rule from the merged configuration before adding your own (for example, by filtering the rules provided by the preset that includes it, or by omitting that preset).

## Rules merging

By default, UnoCSS will merge CSS rules with the same body to minimize the CSS size.

For example, `<div class="m-2 hover:m2">` will generate:

```css
.hover\:m2:hover,
.m-2 {
  margin: 0.5rem;
}
```

Instead of two separate rules:

```css
.hover\:m2:hover {
  margin: 0.5rem;
}
.m-2 {
  margin: 0.5rem;
}
```
