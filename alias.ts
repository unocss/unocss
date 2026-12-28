import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

function r(p: string) {
  return resolve(fileURLToPath(new URL('.', import.meta.url)), p)
}

// @keep-sorted
export const aliasEngine: Record<string, string> = {
  '@unocss/autocomplete': r('./packages-engine/autocomplete/src/'),
  '@unocss/cli': r('./packages-engine/cli/src/'),
  '@unocss/config': r('./packages-engine/config/src/'),
  '@unocss/core': r('./packages-engine/core/src/'),
}

// @keep-sorted
export const aliasIntegrations: Record<string, string> = {
  '@unocss/astro': r('./packages-integrations/astro/src/'),
  '@unocss/eslint-config': r('./packages-integrations/eslint-config/src/'),
  '@unocss/eslint-plugin': r('./packages-integrations/eslint-plugin/src/'),
  '@unocss/inspector': r('./packages-integrations/inspector/src/'),
  '@unocss/language-server': r('./packages-integrations/language-server/src/'),
  '@unocss/nuxt': r('./packages-integrations/nuxt/src/'),
  '@unocss/postcss': r('./packages-integrations/postcss/src/'),
  '@unocss/postcss/esm': r('./packages-integrations/postcss/src/esm.ts'),
  '@unocss/rollup': r('./packages-integrations/rollup/src/'),
  '@unocss/runtime': r('./packages-integrations/runtime/src/'),
  '@unocss/scope': r('./packages-integrations/scope/src/'),
  '@unocss/svelte-scoped': r('./packages-integrations/svelte-scoped/src/'),
  '@unocss/twoslash': r('./packages-integrations/twoslash/src/'),
  '@unocss/vite': r('./packages-integrations/vite/src/'),
  '@unocss/vscode': r('./packages-integrations/vscode/src/'),
  '@unocss/webpack': r('./packages-integrations/webpack/src/'),
}

// @keep-sorted
export const aliasVirtual: Record<string, string> = {
  '#docs': r('./virtual-shared/docs/src/'),
  '#docs/composables/usePrettify': r('./virtual-shared/docs/src/composables/usePrettify.ts'),
  '#docs/packages': r('./virtual-shared/docs/src/packages.ts'),
  '#docs/unocss-bundle': r('./virtual-shared/docs/src/unocss-bundle.ts'),
  '#integration/constants': r('./virtual-shared/integration/src/constants.ts'),
  '#integration/content': r('./virtual-shared/integration/src/content.ts'),
  '#integration/context': r('./virtual-shared/integration/src/context.ts'),
  '#integration/defaults-ide': r('./virtual-shared/integration/src/defaults-ide.ts'),
  '#integration/defaults': r('./virtual-shared/integration/src/defaults.ts'),
  '#integration/env': r('./virtual-shared/integration/src/env.ts'),
  '#integration/glob': r('./virtual-shared/integration/src/glob.ts'),
  '#integration/hash': r('./virtual-shared/integration/src/hash.ts'),
  '#integration/layers': r('./virtual-shared/integration/src/layers.ts'),
  '#integration/match-positions': r('./virtual-shared/integration/src/match-positions.ts'),
  '#integration/nuxt-options': r('./virtual-shared/integration/src/nuxt-options.ts'),
  '#integration/pure-extract': r('./virtual-shared/integration/src/pure-extract.ts'),
  '#integration/transformers': r('./virtual-shared/integration/src/transformers.ts'),
  '#integration/utils': r('./virtual-shared/integration/src/utils.ts'),
  '#integration/vite/global/dev': r('./virtual-shared/integration/src/vite/global/dev.ts'),
  '#integration/vite/sveltekit': r('./virtual-shared/integration/src/vite/sveltekit.ts'),
  '#integration/vite/types': r('./virtual-shared/integration/src/vite/types.ts'),
  '#integration/vite/virtual': r('./virtual-shared/integration/src/vite/virtual.ts'),
}

// @keep-sorted
export const aliasPresets: Record<string, string> = {
  '@unocss/extractor-arbitrary-variants': r('./packages-presets/extractor-arbitrary-variants/src/'),
  '@unocss/extractor-mdc': r('./packages-presets/extractor-mdc/src/'),
  '@unocss/extractor-pug': r('./packages-presets/extractor-pug/src/'),
  '@unocss/extractor-svelte': r('./packages-presets/extractor-svelte/src/'),
  '@unocss/preset-attributify': r('./packages-presets/preset-attributify/src/'),
  '@unocss/preset-icons': r('./packages-presets/preset-icons/src/'),
  '@unocss/preset-legacy-compat': r('./packages-presets/preset-legacy-compat/src/'),
  '@unocss/preset-mini': r('./packages-presets/preset-mini/src/'),
  '@unocss/preset-rem-to-px': r('./packages-presets/preset-rem-to-px/src/'),
  '@unocss/preset-tagify': r('./packages-presets/preset-tagify/src/'),
  '@unocss/preset-typography': r('./packages-presets/preset-typography/src/'),
  '@unocss/preset-web-fonts': r('./packages-presets/preset-web-fonts/src/'),
  '@unocss/preset-wind3': r('./packages-presets/preset-wind3/src/'),
  '@unocss/preset-wind4': r('./packages-presets/preset-wind4/src/'),
  '@unocss/processor-lightningcss': r('./packages-presets/processor-lightningcss/src/'),
  '@unocss/rule-utils': r('./packages-presets/rule-utils/src/'),
  '@unocss/transformer-attributify-jsx': r('./packages-presets/transformer-attributify-jsx/src/'),
  '@unocss/transformer-compile-class': r('./packages-presets/transformer-compile-class/src/'),
  '@unocss/transformer-directives': r('./packages-presets/transformer-directives/src/'),
  '@unocss/transformer-variant-group': r('./packages-presets/transformer-variant-group/src/'),
  'unocss': r('./packages-presets/unocss/src/'),
  'unocss/vite': r('./packages-presets/unocss/src/vite.ts'),
}

export const aliasDeprecated: Record<string, string> = {
  '@unocss/preset-uno': r('./packages-deprecated/preset-uno/src/'),
  '@unocss/preset-wind': r('./packages-deprecated/preset-wind/src/'),
}

export const alias: Record<string, string> = {
  // ...aliasEngine,
  // ...aliasIntegrations,
  ...aliasVirtual,
  // ...aliasPresets,
  // ...aliasDeprecated,
}

/**
 * Resolve workspace packages directly from source. Used by tests and the
 * typecheck config so no workspace package needs to be installed at the root.
 * Longer keys come first so subpath aliases (`unocss/vite`) win over the
 * package root (`unocss`).
 */
export const aliasSource: Record<string, string> = Object.fromEntries(
  Object.entries({
    ...aliasDeprecated,
    ...aliasEngine,
    ...aliasIntegrations,
    ...aliasPresets,
  }).sort(([a], [b]) => b.length - a.length),
)
