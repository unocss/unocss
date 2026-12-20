import { defineConfig } from 'tsdown'
import { aliasVirtual } from '../../alias'

export default defineConfig([
  {
    entry: [
      'src/index.ts',
    ],
    clean: true,
    dts: true,
    format: ['esm', 'cjs'],
    alias: aliasVirtual,
    outputOptions: {
      exports: 'named',
    },
    exports: true,
    failOnWarn: true,
    publint: 'ci-only',
    attw: 'ci-only',
  },
  {
    // ESM only: the CJS interop breaks default imports of ESM-only deps like magic-string
    entry: [
      'src/loader-css.ts',
      'src/loader-source.ts',
    ],
    dts: true,
    alias: aliasVirtual,
    exports: true,
    failOnWarn: true,
  },
])
