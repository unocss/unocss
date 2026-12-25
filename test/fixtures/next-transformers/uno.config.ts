import { defineConfig, presetMini, transformerCompileClass, transformerVariantGroup } from 'unocss'

export default defineConfig({
  content: { filesystem: ['**/*.tsx'] },
  presets: [presetMini({ preflight: false })],
  transformers: [transformerVariantGroup(), transformerCompileClass()],
})
