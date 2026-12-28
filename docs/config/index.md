---
title: Configuring UnoCSS
description: Configurations are what make UnoCSS powerful.
outline: deep
---

# Configuring UnoCSS

## Configuration

Configurations are what make UnoCSS powerful.

- [Rules](/config/rules) - Define atomic CSS utilities
- [Shortcuts](/config/shortcuts) - Combine multiple rules into a single shorthand.
- [Theme](/config/theme) - Define theme variables.
- [Variants](/config/variants) - Apply custom conventions to rules.
- [Extractors](/config/extractors) - Define where and how the usage of utilities are extracted.
- [Preflights](/config/preflights) - Define global raw CSS.
- [Layers](/config/layers) - Define the order of each utilities layer.
- [Presets](/config/presets) - Predefined configurations for common use cases.
- [Transformers](/config/transformers) - Code transformers to user sources code to support conventions.
- [Processors](/config/processors) - Transform generated CSS before it is exposed.
- [Autocomplete](/config/autocomplete) - Define customized autocomplete suggestions.

## Options

### rules

- **Type:** `Rule<Theme>[]`

Rules to generate CSS utilities. Later entries have higher priority.

### shortcuts

- **Type:** `UserShortcuts<Theme>`

Similar to Windi CSS's shortcuts, allows you to create new utilities by combining existing ones. Later entries have higher priority.

### theme

- **Type:** `Theme`

Theme object for shared configuration between rules.

### extendTheme

- **Type:** `Arrayable<ThemeExtender<Theme>>`
  Custom functions mutate the theme object.

It's also possible to return a new theme object to completely replace the original one.

### variants

- **Type:** `Variant<Theme>[]`

Variants that preprocess the selectors, having the ability to rewrite the CSS object.

### extractors

- **Type:** `Extractor[]`

Extractors to handle the source file and output possible classes/selectors. Can be language-aware.

### preflights

- **Type:** `Preflight<Theme>[]`

Raw CSS injections.

### layers

- **Type:** `Record<string, number>`

Layer orders. Default to 0.

### outputToCssLayers

- **Type:** `boolean | UseCssLayersOptions`
- **Default:** `false`

Outputs the layers to CSS Cascade Layers.

#### cssLayerName

- **Type:** `(internalLayer: string) => string | undefined | null`

Specifies the name of the CSS layer the internal layer should be output to (can be a sublayer e.g. "mylayer.mysublayer").

If `undefined` is returned, the internal layer name will be used as the CSS layer name.
If `null` is returned, the internal layer will not be output to a CSS layer.

#### allLayers

- **Type:** `boolean`

Force output all css layers, even if they are not used.

For example:

```css
@layer theme, preflights, [unused-layer], default;
```

### sortLayers

- **Type:** `(layers: string[]) => string[]`

Custom function to sort layers.

### propertyOrder

- **Type:** `string[]`
- **Default:** `[]`

Order of CSS properties used to sort the generated CSS. A utility is placed by the properties it declares, not by where its rule is defined; a property missing from the list adds no position, and a utility that declares only unlisted properties is emitted last. Utilities that end up at the same position are separated by the token as written, as Tailwind compares candidates, and the rule order only separates the entries one shortcut emits.

A rule can place itself anywhere in that order with [`symbols.sort`](/config/rules#css-object) and a property name, which is emitted as if the rule declared that property; a number only breaks a remaining tie between the utilities of the same rule, after the token and the rule index have been compared.

Empty by default: [`@unocss/preset-wind4`](/presets/wind4) sets a table that follows Tailwind CSS v4's property order, other presets keep the rule order alone. It may be set by a preset or the user config, the user config takes precedence.

### variantOrder

- **Type:** `boolean`
- **Default:** `undefined`

Sort utilities by the position of their variants in `variants`. Utilities without a variant come first, a stacked set comes after any of its members, and an earlier-registered variant comes before a later one — so `[&>*]:my-0` lands after `my-4` and wins the cascade. At-rule blocks follow the same positions, except those with an explicit `order` (the breakpoints keep their size order).

Only a variant that changes **where** a utility applies — its selector or its at-rule — counts. `-mt-1` and `!p-1` are variants internally but keep their own selector, so they stay next to `mt-1` and `p-1`, as they do in Tailwind.

Unset by default: [`@unocss/preset-wind4`](/presets/wind4) sets it to `true`; set it to `false` to keep that preset's rule order. It may be set by a preset or the user config, the user config takes precedence.

### presets

- **Type:** `(PresetOrFactory<Theme> | PresetOrFactory<Theme>[])[]`

Predefined configurations for common use cases.

### transformers

- **Type:** `SourceCodeTransformer[]`

Custom transformers to the source code.

### processors

- **Type:** `CSSProcessor<Theme>[]`

Custom processors that transform generated CSS layers. See [Processors](/config/processors) for execution details.

### blocklist

- **Type:** `BlocklistRule[]`

Rules to exclude the selectors for your design system (to narrow down the possibilities). Combining `warnExcluded` options can also help you identify wrong usages.

### safelist

- **Type:** `string[]`

Utilities that are always included.

### preprocess

- **Type:** `Arrayable<Preprocessor>`

Preprocess the incoming utilities, return falsy value to exclude.

### postprocess

- **Type:** `Arrayable<Postprocessor>`

Postprocess the generate utils object.

### separators

- **Type:** `Arrayable<string>`
- **Default:** `[':', '-']`

Variant separator.

### variantApplyOrder

- **Type:** `'right-to-left' | 'left-to-right'`
- **Default:** `'right-to-left'`

The order in which stacked variants are applied to a utility.

- `'right-to-left'`: the rightmost variant is applied to the selector first, e.g. `hover:*:p-2` generates `.hover\:\*\:p-2 > *:hover`.
- `'left-to-right'`: variants are applied in the order they are written, like Tailwind CSS v4, e.g. `hover:*:p-2` generates `.hover\:\*\:p-2:hover > *`.

The handlers injected by the rules (`symbols.parent`, `symbols.variants`, ...) are applied before the variants of the utility in both orders. The presets are built around their default order: `presetWind4` sets `'left-to-right'`, `presetMini` and `presetWind3` expect `'right-to-left'`.

It may be set by a preset or the user config, the user config takes precedence. [`@unocss/preset-wind4`](/presets/wind4#variant-stacking-order) sets it to `'left-to-right'`.

### extractorDefault

- **Type:** `Extractor | null | false`
- **Default:** `import('@unocss/core').defaultExtractor`

Default extractor that are always applied. By default it split the source code by whitespace and quotes.

It maybe be replaced by preset or user config, only one default extractor can be presented, later one will override the previous one.

Pass `null` or `false` to disable the default extractor.

### autocomplete

Additional options for auto complete.

#### templates

- **Type:** `Arrayable<AutoCompleteFunction | AutoCompleteTemplate>`

Custom functions / templates to provide autocomplete suggestions.

#### extractors

- **Type:** `Arrayable<AutoCompleteExtractor>`

Custom extractors to pickup possible classes and transform class-name style suggestions to the correct format.

#### shorthands

- **Type:** `Record<string, string | string[]>`

Custom shorthands to provide autocomplete suggestions. if values is an array, it will be joined with `|` and wrapped with `()`.

### content

Options for sources to be extracted as utilities usages.

Supported sources:

- `filesystem` - extract from file system
- `inline` - extract from plain inline text
- `pipeline` - extract from build tools' transformation pipeline, such as Vite and Webpack

The usage extracted from each source will be **merged** together.

#### filesystem

- **Type:** `string[]`
- **Default:** `[]`

Glob patterns to extract from the file system, in addition to other content sources. `node_modules` are ignored by default, but unocss will scan from it when you specify the path includes `node_modules`.

In dev mode, the files will be watched and trigger HMR.

#### inline

- **Type:** `string | { code: string; id?: string } | (() => Awaitable<string | { code: string; id?: string }>)) []`

Inline text to be extracted.

#### pipeline

Filters to determine whether to extract certain modules from the build tools' transformation pipeline.

Currently only works for Vite and Webpack integration.

Set `false` to disable.

##### include

- **Type:** `FilterPattern`
- **Default:** `[/\.(vue|svelte|[jt]sx|vine.ts|mdx?|astro|elm|php|phtml|html)($|\?)/]`

Patterns that filter the files being extracted. Supports regular expressions and `picomatch` glob patterns.

By default, `.ts` and `.js` files are NOT extracted.

##### exclude

- **Type:** `FilterPattern`
- **Default:** `[/\.(css|postcss|sass|scss|less|stylus|styl)($|\?)/]`

Patterns that filter the files NOT being extracted. Supports regular expressions and `picomatch` glob patterns.

By default, `node_modules` and `dist` are also extracted.

### configResolved

- **Type:** `(config: ResolvedConfig) => void`

Hook to modify the resolved config.

First presets runs first and the user config.

### configFile

- **Type:** `string | false`

Load from configs files.

Set `false` to disable.

### configDeps

- **Type:** `string[]`

List of files that will also trigger config reloads.

### cli

UnoCSS CLI options.

#### entry

- **Type:** `Arrayable<CliEntryItem>`

UnoCSS cli entry points.

##### patterns

- **Type:** `string[]`

Glob patterns to extract from the file system.

##### outFile

- **Type:** `string`

Output file path.

### shortcutsLayer

- **Type:** `string`
- **Default:** `'shortcuts'`

Layout name of shortcuts.

### envMode

- **Type:** `'dev' | 'build'`
- **Default:** `'build'`

Environment mode.

### details

- **Type:** `boolean`

Expose internal details for debugging / inspecting.

### warn

- **Type:** `boolean`
- **Default:** `true`

Emit warning when matched selectors are presented in blocklist.
