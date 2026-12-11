---
title: UnoCSS VS Code Extension
description: UnoCSS for VS Code.
---

# VS Code Extension

[Install in Marketplace](https://marketplace.visualstudio.com/items?itemName=antfu.unocss)

- Decoration and tooltip for matched utilities
- Auto loading configs
- Count of matched utilities

## Commands

<!-- commands -->

| Command                         | Title                                           |
| ------------------------------- | ----------------------------------------------- |
| `unocss.reload`                 | UnoCSS: Reload UnoCSS                           |
| `unocss.insert-skip-annotation` | UnoCSS: Insert `@unocss-skip` for the selection |

<!-- commands -->

## Configurations

<!-- configs -->

| Key                                   | Description                                                                                                                                                                          | Type           | Default    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ---------- |
| `unocss.disable`                      | Disable the UnoCSS extension                                                                                                                                                         | `boolean`      | `false`    |
| `unocss.languageIds`                  |                                                                                                                                                                                      | `array`        | ``         |
| `unocss.root`                         | Project root that contains the UnoCSS configuration file                                                                                                                             | `array,string` | ``         |
| `unocss.include`                      | Glob patterns, file names, or directories to include (e.g. `src/**`, `*.vue`). Bare entries match at any depth; paths with `/` or `./` are root-relative; prefix with `!` to negate. | `array,string` | ``         |
| `unocss.exclude`                      | Glob patterns, file names, or directories to exclude (e.g. `*.scss`, `*.css`). Bare entries match at any depth; paths with `/` or `./` are root-relative; prefix with `!` to negate. | `array,string` | ``         |
| `unocss.underline`                    | Enable/disable underline decoration for class names                                                                                                                                  | `boolean`      | `true`     |
| `unocss.colorPreview`                 | Enable/disable color preview decorations                                                                                                                                             | `boolean`      | `true`     |
| `unocss.colorPreviewRadius`           | Radius for color preview                                                                                                                                                             | `string`       | `"50%"`    |
| `unocss.remToPxPreview`               | Enable/disable rem to px preview in hover                                                                                                                                            | `boolean`      | `true`     |
| `unocss.remToPxRatio`                 | Ratio of rem to px                                                                                                                                                                   | `number`       | `16`       |
| `unocss.selectionStyle`               | Enable/disable selection style decorations                                                                                                                                           | `boolean`      | `true`     |
| `unocss.strictAnnotationMatch`        | Be strict about where to show annotations                                                                                                                                            | `boolean`      | `false`    |
| `unocss.autocomplete.matchType`       | The matching type for autocomplete                                                                                                                                                   | `string`       | `"prefix"` |
| `unocss.autocomplete.strict`          | Be strict about where to show autocomplete                                                                                                                                           | `boolean`      | `false`    |
| `unocss.autocomplete.maxItems`        | The maximum number of items to show in autocomplete                                                                                                                                  | `number`       | `1000`     |
| `unocss.autocomplete.classAttributes` | Extra attributes completed as class lists                                                                                                                                            | `array`        | `[]`       |

<!-- configs -->

### Include & Exclude

`unocss.include` and `unocss.exclude` accept glob patterns, file names, or directories (as a string or string array). For example:

```json
{
  "unocss.include": ["src/**", "!src/generated/**"],
  "unocss.exclude": ["*.scss", "*.css"]
}
```

- Bare globs (`*.scss`), file names (`global.css`), and directory names (`legacy`) match at any depth within the project root.
- Paths containing `/` or starting with `./` (such as `src/styles` or `./legacy`) are resolved relative to the project root.
- Prefix an entry with `!` to subtract it from that list. `unocss.exclude` takes precedence over `unocss.include`.

## Config

To get the best IDE experience, we recommend you to [use a separate `uno.config.ts` file](/guide/config-file) for configuring your UnoCSS.

The extension will try to find the UnoCSS configurations under your project. When there is no config found, the extension will be disabled.

## Class Attributes

Autocomplete suggests utilities inside `class`, `className` and `@apply`. To get them in other attributes too, list their names in `unocss.autocomplete.classAttributes`:

```json [.vscode/settings.json]
{
  "unocss.autocomplete.classAttributes": ["classes", ":classes", "[ngClass]"]
}
```

Names are added alongside `class` and `className` and are matched exactly, so a binding such as `:classes` or `[ngClass]` has to be listed as written. Whitespace around `=` and values wrapped in `{}` or nested quotes, like `classes={"p-4"}` or `[ngClass]="'p-4'"`, are supported. With [Attributify](/presets/attributify), the listed attributes are completed as class lists instead of attribute values.

## Icons Preset

If you're using the [Icons Preset](/presets/icons), you can also install [Iconify IntelliSense](https://marketplace.visualstudio.com/items?itemName=antfu.iconify) to get inlay preview, auto-completion, and hover information for your icons.
