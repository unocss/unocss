import { fileURLToPath } from 'node:url'
import { run } from 'eslint-vitest-rule-tester'
import rule from '../../src/rules/order-attributify'

run({
  name: 'order-attributify-jsx',
  rule,
  languageOptions: {
    parserOptions: {
      ecmaFeatures: {
        jsx: true,
      },
    },
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno-attributify.config.ts', import.meta.url)),
    },
  },
  valid: [
    '<div w-8 text-red-300 />',
    '<div text-red-300 {...props} w-8 />',
    '<div text-red-300 title={title} w-8 />',
    '<div className="text-red-300 w-8" disabled />',
  ],
  invalid: [
    {
      code: '<div text-red-300 disabled w-8 />',
      output: '<div w-8 disabled text-red-300 />',
      errors: [{ messageId: 'invalid-order' }],
    },
    {
      code: '<div text-red-300 w-8 {...props} text-blue-300 w-4 />',
      output: '<div w-8 text-red-300 {...props} w-4 text-blue-300 />',
      errors: [{ messageId: 'invalid-order' }, { messageId: 'invalid-order' }],
    },
    {
      code: '<div hover:text-red-300 uno-w-8 />',
      output: '<div uno-w-8 hover:text-red-300 />',
      errors: [{ messageId: 'invalid-order' }],
    },
  ],
})
