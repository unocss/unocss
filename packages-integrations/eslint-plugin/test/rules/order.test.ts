import { fileURLToPath } from 'node:url'
import { $ as html, run } from 'eslint-vitest-rule-tester'
import svelteParser from 'svelte-eslint-parser'
import { expect } from 'vitest'
import * as vueParser from 'vue-eslint-parser'
import rule from '../../src/rules/order'

run({
  name: 'order',
  rule,
  languageOptions: {
    parser: vueParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },

  valid: [
    {
      code: '<template><div class="mx1 mr-1\n  m1"></div></template>',
      options: [{ sortByLine: true }],
    },
    {
      code: '<template><div class="hover:(mx1\n  m1 mr-1)"></div></template>',
      options: [{ sortByLine: true }],
    },
    html`
      <template>
        <div class="m1 mx1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <div class="m-class f-class"></div>
      </template>
    `,
    html`
      <template>
        <div un-before="m1 mx1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <div title="mx1 m1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <MyComponent class-name="mx1 m1 mr-1" className="mx1 m1 mr-1" />
      </template>
    `,
  ],
  invalid: [
    {
      code: '<template><div class="\n  mr-1 mx1\n\n  pr1 pl1\n"></div></template>',
      options: [{ sortByLine: true }],
      output: '<template><div class="\n  mx1 mr-1\n\n  pl1 pr1\n"></div></template>',
      errors: [{ messageId: 'invalid-order' }],
    },
    {
      code: '<template><div class="mx1\n  m1"></div></template>',
      output: '<template><div class="m1 mx1"></div></template>',
      errors: [{ messageId: 'invalid-order' }],
    },
    {
      code: html`
        <template>
          <div class="mx1 m1 mr-1"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div class="m1 mx1 mr-1"></div>
        </template>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <template>
          <div un-before="mx1 m1 mr-1"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div un-before="m1 mx1 mr-1"></div>
        </template>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <template>
          <Transition enter-active-class="mx1 m1 mr-1" leave-to-class="mr-1 m1">
            <div />
          </Transition>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <Transition enter-active-class="m1 mx1 mr-1" leave-to-class="m1 mr-1">
            <div />
          </Transition>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-attributify-prefix',
  rule,
  languageOptions: {
    parser: vueParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno-attributify.config.ts', import.meta.url)),
    },
  },
  valid: [
    html`
      <template>
        <div un-before="mx1 m1 mr-1" title="mx1 m1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <div uno-before="m1 mx1 mr-1" uno-after :class="classes"></div>
      </template>
    `,
  ],
  invalid: [
    {
      code: html`
        <template>
          <div uno-before="mx1 m1 mr-1" uno-after="mx1 m1 mr-1"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div uno-before="m1 mx1 mr-1" uno-after="m1 mx1 mr-1"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: html`
        <template>
          <div text="lg center" p="y-2 x-4" title="mx1 m1 mr-1"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div text="center lg" p="x-4 y-2" title="mx1 m1 mr-1"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-attributify-empty-prefix',
  rule,
  languageOptions: {
    parser: vueParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno-attributify-empty-prefix.config.ts', import.meta.url)),
    },
  },
  valid: [
    html`
      <template>
        <div title="mx1 m1 mr-1" un-before="mx1 m1 mr-1"></div>
      </template>
    `,
  ],
  invalid: [
    {
      code: html`
        <template>
          <div class="mx1 m1 mr-1" title="mx1 m1 mr-1"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div class="m1 mx1 mr-1" title="mx1 m1 mr-1"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: html`
        <template>
          <div before="mx1 m1 mr-1" text="lg center"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div before="m1 mx1 mr-1" text="center lg"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-attributify-default-prefix',
  rule,
  languageOptions: {
    parser: vueParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno-attributify-default.config.ts', import.meta.url)),
    },
  },
  valid: [
    {
      code: '<template><div p="y-2 x-4\n  unknown-value"></div></template>',
      options: [{ sortByLine: true }],
    },
    html`
      <template>
        <div un-before="m1 mx1 mr-1" text="center lg" title="mx1 m1 mr-1"></div>
      </template>
    `,
    html`
      <template>
        <div title="flex block"></div>
      </template>
    `,
  ],
  invalid: [
    {
      code: '<template><div p="y-2 x-4\n  y-1 x-2"></div></template>',
      options: [{ sortByLine: true }],
      output: '<template><div p="x-4 y-2\n  x-2 y-1"></div></template>',
      errors: [{ messageId: 'invalid-order' }],
    },
    {
      code: html`
        <template>
          <div un-before="mx1 m1 mr-1" text="lg center"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div un-before="m1 mx1 mr-1" text="center lg"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: html`
        <template>
          <div p="y-2 x-4" bg="hover:blue-500 blue-400"></div>
        </template>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<template>
          <div p="x-4 y-2" bg="blue-400 hover:blue-500"></div>
        </template>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-jsx',
  rule,
  languageOptions: {
    parserOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      ecmaFeatures: {
        jsx: true,
      },
    },
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    {
      code: '<div className={"mx1 m1\\npr1 pl1"}></div>',
      options: [{ sortByLine: true }],
    },
    html`
      <div className="m1 mx1 mr-1"></div>
    `,
    html`
      <div className="m-class f-class"></div>
    `,
    html`
      <div className={"m1 mx1 mr-1"}></div>
    `,
    html`
      <div className={\`m1 mx1 mr-1\`}></div>
    `,
    html`
      <div className={\`m1 mx1 mr-1 \${more}\`}></div>
    `,
  ],
  invalid: [
    {
      code: `<div className={\`\n  mx1 m1\n  \${more}\n  pr1 pl1\n\`}></div>`,
      options: [{ sortByLine: true }],
      output: `<div className={\`\n  m1 mx1\n  \${more}\n  pl1 pr1\n\`}></div>`,
      errors: [{ messageId: 'invalid-order' }, { messageId: 'invalid-order' }],
    },
    {
      code: html`
        <div className="mx1 m1 mr-1"></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
          "<div className="m1 mx1 mr-1"></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <div className={"mx1 m1 mr-1"}></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
          "<div className={"m1 mx1 mr-1"}></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <div className={\`mx1 m1 mr-1\`}></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
       "<div className={\`m1 mx1 mr-1\`}></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <div className={\`mx1 m1 mr-1 \${more}\`}></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
       "<div className={\`m1 mx1 mr-1 \${more}\`}></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <Transition enter-active-class="mx1 m1 mr-1" />
      `,
      output: output => expect(output).toMatchInlineSnapshot(`"<Transition enter-active-class="m1 mx1 mr-1" />"`),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <Transition enterActiveClass="mx1 m1 mr-1" leaveToClass="pr1 pl1" />
      `,
      output: output => expect(output).toMatchInlineSnapshot(`"<Transition enterActiveClass="m1 mx1 mr-1" leaveToClass="pl1 pr1" />"`),
      errors: [
        {
          messageId: 'invalid-order',
        },
        {
          messageId: 'invalid-order',
        },
      ],
    },
  ],
})

run({
  name: 'order-svelte',
  rule,
  languageOptions: {
    parser: svelteParser,
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    html`
      <div class="ml-1 mr-1"></div>
    `,
    html`
      <div class="pl1 pr1 {test ? 'ml-1 mr-1' : 'left-1 right-1'}"></div>
    `,
  ],
  invalid: [
    {
      code: html`
        <div class="mr-1 ml-1"></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
          "<div class="ml-1 mr-1"></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: html`
        <div class="pr1 pl1{test ? 'mr-1 ml-1' : 'right-1 left-1'}top-1 bottom-1"></div>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
          "<div class="pl1 pr1 {test ? 'ml-1 mr-1' : 'left-1 right-1'} bottom-1 top-1"></div>"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
        {
          messageId: 'invalid-order',
        },
        {
          messageId: 'invalid-order',
        },
        {
          messageId: 'invalid-order',
        },
      ],
    },
  ],
})

run({
  name: 'order-unoFunctions',
  rule,
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    `clsx('ml-1 mr-1')`,
    `clsx('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', 'bottom-1 top-1')`,
    `clsx('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', test && 'bottom-1 top-1', { 'bottom-1 top-1': test })`,
    'clsx(`pl1 pr1`, test ? `ml-1 mr-1` : `left-1 right-1`, test && `bottom-1 top-1`, { [`bottom-1 top-1`]: test })',
    'clsx(String.raw`pl1 pr1`, test ? String.raw`ml-1 mr-1` : String.raw`left-1 right-1`, test && String.raw`bottom-1 top-1`, { [String.raw`bottom-1 top-1`]: test })',
    'clsx(String.raw`bg-[var(--some\_variable\_with\_underscore)] pl1 pr1`)',
    {
      code: `superclass('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', 'bottom-1 top-1')`,
      options: [
        {
          unoFunctions: ['superclass'],
        },
      ],
    },
    {
      code: `abc('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', test && 'bottom-1 top-1', { 'bottom-1 top-1': test })`,
      options: [
        {
          unoFunctions: ['abc'],
        },
      ],
    },
    {
      code: `cva({ variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })`,
      options: [
        {
          unoFunctions: ['cva'],
        },
      ],
    },
    {
      code: `cva('bottom-1 top-1', { variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })`,
      options: [
        {
          unoFunctions: ['cva'],
        },
      ],
    },
    {
      code: `tv({ base: 'bottom-1 top-1', variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })`,
      options: [
        {
          unoFunctions: ['tv'],
        },
      ],
    },
    // eslint-disable-next-line no-template-curly-in-string
    'clsx(`pl1 pr1 ${more}`, test ? `ml-1 mr-1 ${more}` : `left-1 right-1 ${more}`, test && `bottom-1 top-1 ${more}`, { [`bottom-1 top-1 ${more}`]: test })',
    `clsx(['ml-1 mr-1'])`,
    `clsx(['flex flex-col'], ['bottom-1 top-1'])`,
    `notSorted('mr-1 ml-1')`,
    {
      code: `defuFn({ slots: { base: () => 'ml-1 mr-1' } }, {})`,
      options: [
        {
          unoFunctions: ['defuFn'],
        },
      ],
    },
    `defuFn({ slots: { base: () => 'mr-1 ml-1' } }, {})`,
  ],
  invalid: [
    {
      code: `clsx('mr-1 ml-1')`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "clsx('ml-1 mr-1')"
      `),
      errors: [
        {
          messageId: 'invalid-order',
        },
      ],
    },
    {
      code: `clsx('pr1 pl1', test ? 'mr-1 ml-1' : 'right-1 left-1', test && 'top-1 bottom-1', { 'top-1 bottom-1': test })`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "clsx('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', test && 'bottom-1 top-1', { 'bottom-1 top-1': test })"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: 'clsx(`pr1 pl1`, test ? `mr-1 ml-1` : `right-1 left-1`, test && `top-1 bottom-1`, { [`top-1 bottom-1`]: test })',
      output: output => expect(output).toMatchInlineSnapshot(
        '   "clsx(`pl1 pr1`, test ? `ml-1 mr-1` : `left-1 right-1`, test && `bottom-1 top-1`, { [`bottom-1 top-1`]: test })"',
      ),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: 'clsx(String.raw`pr1 pl1`, test ? String.raw`mr-1 ml-1` : String.raw`right-1 left-1`, test && String.raw`top-1 bottom-1`, { [String.raw`top-1 bottom-1`]: test })',
      output: output => expect(output).toMatchInlineSnapshot(
        '   "clsx(String.raw`pl1 pr1`, test ? String.raw`ml-1 mr-1` : String.raw`left-1 right-1`, test && String.raw`bottom-1 top-1`, { [String.raw`bottom-1 top-1`]: test })"',
      ),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['superclass'],
        },
      ],
      code: `superclass('pr1 pl1', test ? 'mr-1 ml-1' : 'right-1 left-1', test && 'top-1 bottom-1', { 'top-1 bottom-1': test })`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "superclass('pl1 pr1', test ? 'ml-1 mr-1' : 'left-1 right-1', test && 'bottom-1 top-1', { 'bottom-1 top-1': test })"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['cva'],
        },
      ],
      code: `cva({ variants: { size: { small: 'px-2 text-sm py-1', medium: 'px-4 text-base py-2' } } })`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "cva({ variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['cva'],
        },
      ],
      code: `cva('top-1 bottom-1', { variants: { size: { small: 'px-2 text-sm py-1', medium: 'px-4 text-base py-2' } } })`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "cva('bottom-1 top-1', { variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['tv'],
        },
      ],
      code: `tv({ base: 'top-1 bottom-1', variants: { size: { small: 'px-2 text-sm py-1', medium: 'px-4 text-base py-2' } } })`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "tv({ base: 'bottom-1 top-1', variants: { size: { small: 'text-sm px-2 py-1', medium: 'text-base px-4 py-2' } } })"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      // eslint-disable-next-line no-template-curly-in-string
      code: 'clsx(`pr1 pl1 ${more}`, test ? `mr-1 ml-1 ${more}` : `right-1 left-1 ${more}`, test && `top-1 bottom-1 ${more}`, { [`top-1 bottom-1 ${more}`]: test })',
      output: output => expect(output).toMatchInlineSnapshot(
        // eslint-disable-next-line no-template-curly-in-string
        '   "clsx(`pl1 pr1 ${more}`, test ? `ml-1 mr-1 ${more}` : `left-1 right-1 ${more}`, test && `bottom-1 top-1 ${more}`, { [`bottom-1 top-1 ${more}`]: test })"',
      ),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      // eslint-disable-next-line no-template-curly-in-string
      code: 'clsx(`pr1 pl1 ${more} none-uno-class mr-1 ml-1 ${more} none-uno-class2`)',
      output: output => expect(output).toMatchInlineSnapshot(
        // eslint-disable-next-line no-template-curly-in-string
        '   "clsx(`pl1 pr1 ${more} none-uno-class ml-1 mr-1 ${more} none-uno-class2`)"',
      ),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: `clsx(['mr-1 ml-1'])`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "clsx(['ml-1 mr-1'])"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: `clsx(['mr-1 ml-1'], ['top-1 bottom-1'])`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "clsx(['ml-1 mr-1'], ['bottom-1 top-1'])"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: `clsx(['flex-col flex'], className)`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "clsx(['flex flex-col'], className)"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['defuFn'],
        },
      ],
      code: `defuFn({ slots: { base: () => 'mr-1 ml-1' } }, {})`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "defuFn({ slots: { base: () => 'ml-1 mr-1' } }, {})"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoFunctions: ['defuFn'],
        },
      ],
      code: `defuFn({ slots: { base: () => { return 'mr-1 ml-1' } } }, {})`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "defuFn({ slots: { base: () => { return 'ml-1 mr-1' } } }, {})"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-unoVariables',
  rule,
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    `const clsButton = 'ml-1 mr-1'`,
    // eslint-disable-next-line no-template-curly-in-string
    'const clsButton = `ml-1 mr-1 ${more}`',
    `const notSorted = 'mr-1 ml-1'`,
    `const buttonClassNames = { default: 'pl1 pr1', variants: { light: 'ml-1 mr-1', dark: 'left-1 right-1' } }`,
    {
      code: `const CLS_BUTTON = 'ml-1 mr-1'`,
      options: [
        {
          unoVariables: ['^CLS_'],
        },
      ],
    },
    {
      code: `const CLS_BUTTON = { default: 'pl1 pr1', variants: { light: 'ml-1 mr-1', dark: 'left-1 right-1' } }`,
      options: [
        {
          unoVariables: ['^CLS_'],
        },
      ],
    },
    `const themeSelect = defuFn({ slots: { base: () => 'mr-1 ml-1' } }, {})`,
    {
      code: `const themeSelect = defuFn({ slots: { base: () => 'ml-1 mr-1' } }, {})`,
      options: [
        {
          unoVariables: ['^theme'],
        },
      ],
    },
  ],
  invalid: [
    {
      code: `const clsButton = 'mr-1 ml-1'`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const clsButton = 'ml-1 mr-1'"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      // eslint-disable-next-line no-template-curly-in-string
      code: 'const clsButton = `mr-1 ml-1 ${more}`',
      output: output => expect(output).toMatchInlineSnapshot(
        // eslint-disable-next-line no-template-curly-in-string
        '   "const clsButton = `ml-1 mr-1 ${more}`"   ',
      ),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      // eslint-disable-next-line no-template-curly-in-string
      code: 'const clsButton = `pr1 pl1 ${more} none-uno-class mr-1 ml-1 ${more} none-uno-class2`',
      output: output => expect(output).toMatchInlineSnapshot(
        // eslint-disable-next-line no-template-curly-in-string
        '   "const clsButton = `pl1 pr1 ${more} none-uno-class ml-1 mr-1 ${more} none-uno-class2`"  ',
      ),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: `const buttonClassNames = { default: 'pr1 pl1', variants: { light: 'mr-1 ml-1', dark: 'right-1 left-1' } }`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const buttonClassNames = { default: 'pl1 pr1', variants: { light: 'ml-1 mr-1', dark: 'left-1 right-1' } }"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^CLS_'],
        },
      ],
      code: `const CLS_BUTTON = 'mr-1 ml-1'`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const CLS_BUTTON = 'ml-1 mr-1'"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^CLS_'],
        },
      ],
      code: `const CLS_BUTTON = { default: 'pr1 pl1', variants: { light: 'mr-1 ml-1', dark: 'right-1 left-1' } }`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const CLS_BUTTON = { default: 'pl1 pr1', variants: { light: 'ml-1 mr-1', dark: 'left-1 right-1' } }"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
        },
      ],
      code: `const themeSelect = defuFn({ slots: { base: () => 'mr-1 ml-1' } }, {})`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const themeSelect = defuFn({ slots: { base: () => 'ml-1 mr-1' } }, {})"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
        },
      ],
      code: `const themeSelect = defuFn({ slots: { base: () => 'hover:(pt-2 p-4) hover:text-red' } }, {})`,
      output: output => expect(output).toMatchInlineSnapshot(`
            "const themeSelect = defuFn({ slots: { base: () => 'hover:text-red hover:(p-4 pt-2)' } }, {})"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
  ],
})

run({
  name: 'order-unoVariables-satisfies',
  rule,
  languageOptions: {
    parser: vueParser,
    parserOptions: {
      parser: '@typescript-eslint/parser',
    },
  },
  settings: {
    unocss: {
      configPath: fileURLToPath(new URL('./fixtures/uno.config.ts', import.meta.url)),
    },
  },
  valid: [
    html`
      <script lang="ts">
      const clsButton = 'ml-1 mr-1' satisfies string
      </script>
    `,
    html`
      <script lang="ts">
      const buttonClassNames = { default: 'pl1 pr1' } satisfies object
      </script>
    `,
    html`
      <script lang="ts">
      const notSorted = 'mr-1 ml-1' satisfies string
      </script>
    `,
    {
      options: [
        {
          unoVariables: ['^theme'],
          unoFunctions: ['defu'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeSelect = { slots: { base: defu('ml-1 mr-1', {}) } }
        </script>
      `,
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeSelect = { slots: { base: defu('mr-1 ml-1', {}) } }
        </script>
      `,
    },
  ],
  invalid: [
    {
      code: html`
        <script lang="ts">
        const clsButton = 'mr-1 ml-1' satisfies string
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const clsButton = 'ml-1 mr-1' satisfies string
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: html`
        <script lang="ts">
        const clsButton = 'mr-1 ml-1' as const satisfies string
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const clsButton = 'ml-1 mr-1' as const satisfies string
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      code: html`
        <script lang="ts">
        const buttonClassNames = { default: 'pr1 pl1', variants: { light: 'mr-1 ml-1' } } satisfies object
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const buttonClassNames = { default: 'pl1 pr1', variants: { light: 'ml-1 mr-1' } } satisfies object
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeDashboard = { slots: { root: 'mr-1 ml-1' } } satisfies object
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const themeDashboard = { slots: { root: 'ml-1 mr-1' } } satisfies object
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
          unoFunctions: ['defu'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeSelect = { slots: { base: defu('mr-1 ml-1', {}) } }
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const themeSelect = { slots: { base: defu('ml-1 mr-1', {}) } }
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
          unoFunctions: ['defu'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeSelect = defu({ slots: { base: () => 'mr-1 ml-1' } }, {})
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const themeSelect = defu({ slots: { base: () => 'ml-1 mr-1' } }, {})
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
    {
      options: [
        {
          unoVariables: ['^theme'],
          unoFunctions: ['defu'],
        },
      ],
      code: html`
        <script lang="ts">
        const themeTable = defu({ slots: { root: 'mr-1 ml-1' } }, {})
        </script>
      `,
      output: output => expect(output).toMatchInlineSnapshot(`
        "<script lang="ts">
        const themeTable = defu({ slots: { root: 'ml-1 mr-1' } }, {})
        </script>"
      `),
      errors: [
        { messageId: 'invalid-order' },
      ],
    },
  ],
})
