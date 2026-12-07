# Presets

Presets are partial configurations that will be merged into the main configuration.

When authoring a preset, we usually export a constructor function that you could ask for some preset-specific options. For example:

```ts [my-preset.ts]
import { definePreset, Preset } from 'unocss'

export default definePreset((options?: MyPresetOptions) => {
  return {
    name: 'my-preset',
    rules: [
      // ...
    ],
    variants: [
      // ...
    ],
    // it supports most of the configuration you could have in the root config
  }
})
```

Then the user can use it like this:

```ts [uno.config.ts]
import { defineConfig } from 'unocss'
import myPreset from './my-preset'

export default defineConfig({
  presets: [
    myPreset({ /* preset options */ }),
  ],
})
```

You can check [official presets](/presets/) and [community presets](/presets/community) for more examples.

## Bundling your preset as a package

If you publish your preset as a standalone package and build it with Vite or Rollup, leave UnoCSS's parser dependencies external instead of bundling them. The [Attributify JSX transformer](/transformers/attributify-jsx) depends on `oxc-parser`, which loads optional platform-specific native bindings; bundling those into your library can make Rollup fail to resolve the native binding.

Add `oxc-parser` to `build.rollupOptions.external` so it is resolved by the consuming application at runtime:

```ts [vite.config.ts]
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      external: ['oxc-parser'],
    },
  },
})
```

