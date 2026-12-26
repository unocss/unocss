import { createGenerator } from '@unocss/core'
import presetIcons from '@unocss/preset-icons'
import presetWind3 from '@unocss/preset-wind3'

import { format as prettier } from 'prettier'
import prettierSvelte from 'prettier-plugin-svelte'
import { describe, expect, it } from 'vitest'
import { UnocssSveltePreprocess } from '../../src/_preprocess'

describe('transform', async () => {
  const safelistClassToSkip = 'mr-7'
  const uno = await createGenerator({
    presets: [
      presetWind3(),
      presetIcons({
        prefix: 'i-',
        extraProperties: {
          'display': 'inline-block',
          'vertical-align': 'middle',
        },
      }),
    ],
    shortcuts: [
      { shortcut: 'w-5' },
      { logo: 'i-logos:svelte-icon w-6em' },
    ],
    safelist: [safelistClassToSkip],
  })

  async function transform(content: string, { combine = true, format = true, hashSafelistClasses }: { combine?: boolean, format?: boolean, hashSafelistClasses?: boolean } = {}) {
    const { markup } = UnocssSveltePreprocess({
      combine,
      classPrefix: 'uno-',
      hashSafelistClasses,
    }, {
      ready: Promise.resolve(null as never),
      uno,
    })

    let { code = '' } = await markup!({ content, filename: 'Foo.svelte' }) ?? {}

    if (!code || code === content)
      return

    if (format) {
      code = await prettier(code, {
        parser: 'svelte',
        plugins: [prettierSvelte],
      })
    }

    return code
  }

  it('simple', async () => {
    const code = '<div class="bg-red-500" />'
    expect(await transform(code)).toMatchInlineSnapshot(`
      "<div class="uno-orrz3z" />

      <style>
        :global(.uno-orrz3z) {
          --un-bg-opacity: 1;
          background-color: rgb(239 68 68 / var(--un-bg-opacity));
        }
      </style>
      "
    `)
    expect(await transform(code, { combine: false })).toMatchInlineSnapshot(`
      "<div class="_bg-red-500_7dkb0w" />

      <style>
        :global(._bg-red-500_7dkb0w) {
          --un-bg-opacity: 1;
          background-color: rgb(239 68 68 / var(--un-bg-opacity));
        }
      </style>
      "
    `)
  })

  it('also hashes shortcut names', async () => {
    const code = `
    <div class="shortcut mb-1 foo" />
    <div class:shortcut />
    `.trim()
    expect(await transform(code)).toMatchInlineSnapshot(`
      "<div class="uno-azh9r1 foo" />
      <div class:uno-4cfcv2={shortcut} />

      <style>
        :global(.uno-azh9r1) {
          margin-bottom: 0.25rem;
          width: 1.25rem;
        }
        :global(.uno-4cfcv2) {
          width: 1.25rem;
        }
      </style>
      "
    `)
    expect(await transform(code, { combine: false })).toMatchInlineSnapshot(`
      "<div class="_shortcut_7dkb0w _mb-1_7dkb0w foo" />
      <div class:_shortcut_7dkb0w={shortcut} />

      <style>
        :global(._mb-1_7dkb0w) {
          margin-bottom: 0.25rem;
        }
        :global(._shortcut_7dkb0w) {
          width: 1.25rem;
        }
      </style>
      "
    `)
  })

  it('wraps parent and child dependent classes like rtl: and space-x-1 with :global() wrapper', async () => {
    const code = '<div class="mb-1 text-sm rtl:right-0 space-x-1" />'
    expect(await transform(code)).toMatchInlineSnapshot(`
      "<div class="uno-tlm2ul" />

      <style>
        :global([dir="rtl"] .uno-tlm2ul) {
          right: 0;
        }
        :global(.uno-tlm2ul) {
          margin-bottom: 0.25rem;
          font-size: 0.875rem;
          line-height: 1.25rem;
        }
        :global(.uno-tlm2ul > :not([hidden]) ~ :not([hidden])) {
          --un-space-x-reverse: 0;
          margin-left: calc(0.25rem * calc(1 - var(--un-space-x-reverse)));
          margin-right: calc(0.25rem * var(--un-space-x-reverse));
        }
      </style>
      "
    `)
    expect(await transform(code, { combine: false })).toMatchInlineSnapshot(`
      "<div
        class="_mb-1_7dkb0w _text-sm_7dkb0w _rtl:right-0_7dkb0w _space-x-1_7dkb0w"
      />

      <style>
        :global([dir="rtl"] ._rtl\\:right-0_7dkb0w) {
          right: 0;
        }
        :global(._mb-1_7dkb0w) {
          margin-bottom: 0.25rem;
        }
        :global(._space-x-1_7dkb0w > :not([hidden]) ~ :not([hidden])) {
          --un-space-x-reverse: 0;
          margin-left: calc(0.25rem * calc(1 - var(--un-space-x-reverse)));
          margin-right: calc(0.25rem * var(--un-space-x-reverse));
        }
        :global(._text-sm_7dkb0w) {
          font-size: 0.875rem;
          line-height: 1.25rem;
        }
      </style>
      "
    `)
  })

  it('handles class directives, including shorthand syntax; uses same hash for multiple occurrences of same class(es)', async () => {
    const result = await transform(`
    <div class="flex"/>
    <div class:flex={bar} />
    <div class:flex />
    <div class:flex />
    <div class:flex />
    <div class:flex class="bar" />
    `.trim(), { format: false })
    expect(result).toMatchInlineSnapshot(`
      "<div class="uno-oo7fkj"/>
          <div class:uno-oo7fkj={bar} />
          <div class:uno-oo7fkj={flex} />
          <div class:uno-oo7fkj={flex} />
          <div class:uno-oo7fkj={flex} />
          <div class:uno-oo7fkj={flex} class="bar" />
      <style>:global(.uno-oo7fkj){display:flex;}</style>"
    `)
  })

  it('order of utility classes does not styles output (though hash will be different)', async () => {
    const order1 = await transform('<div class="flex bg-blue-400 my-awesome-class font-bold"></div>')
    const order2 = await transform('<div class="my-awesome-class bg-blue-400  font-bold flex"></div>')
    const extractCss = (css: string) => css.match(/\{([^}]*)\}/)![1]
    expect(extractCss(order1!)).toEqual(extractCss(order2!))
  })

  it(':global() properly handles @media queries', async () => {
    const result = await transform(`
    <div class="dark:hover:sm:space-x-1" />`.trim())
    expect(result).toMatchInlineSnapshot(`
      "<div class="uno-1eyzu3" />

      <style>
        @media (min-width: 640px) {
          :global(.dark .uno-1eyzu3:hover > :not([hidden]) ~ :not([hidden])) {
            --un-space-x-reverse: 0;
            margin-left: calc(0.25rem * calc(1 - var(--un-space-x-reverse)));
            margin-right: calc(0.25rem * var(--un-space-x-reverse));
          }
        }
      </style>
      "
    `)
  })

  it('does not place :global() around animate-bounce keyframe digits', async () => {
    const result = await transform('<div class="animate-bounce" />')
    expect(result).toMatchInlineSnapshot(`
      "<div class="uno-swfyci" />

      <style>
        :global(.uno-swfyci) {
          animation: bounce 1s linear infinite;
        }
        @keyframes bounce {
          0%,
          100% {
            transform: translateY(-25%);
            animation-timing-function: cubic-bezier(0.8, 0, 1, 1);
          }
          50% {
            transform: translateY(0);
            animation-timing-function: cubic-bezier(0, 0, 0.2, 1);
          }
        }
      </style>
      "
    `)
  })

  it('shortcut with icon', async () => {
    const result = await transform('<span class="logo" />')
    await expect(result).toMatchFileSnapshot('./test-outputs/ShortcutWithIcon.svelte')
  })

  it('handles backticks and single quotes', async () => {
    const backticks = await transform('<span class=`font-bold` />', { format: false })
    expect(backticks).toMatchInlineSnapshot(`
      "<span class=\`uno-k2ufqh\` />
      <style>:global(.uno-k2ufqh){font-weight:700;}</style>"
    `)
    const singleQuotes = await transform(`
    <span class='font-bold' />`.trim())
    expect(singleQuotes).toMatchInlineSnapshot(`
      "<span class="uno-k2ufqh" />

      <style>
        :global(.uno-k2ufqh) {
          font-weight: 700;
        }
      </style>
      "
    `)
  })

  it('handles classes in inline conditionals', async () => {
    // writing `class:text-red-600={err} class:text-green-600={!err}` is best practice but people commonly use inline conditionals as demoed in this test and supporting them makes for an easier migration from a normal global Uno stylesheet usage or other Tailwind based tools.
    const result = await transform(`
    <span class="font-bold {bar ? 'text-red-600' : 'text-(green-500 blue-400) font-semibold boo'} underline foo {baz ? 'italic ' : ''}">Hello</span>`.trim())
    expect(result).toMatchInlineSnapshot(`
      "<span
        class="uno-r4l94t foo {bar ? 'uno-ffvc5a' : 'uno-3h14cd boo'} {baz
          ? 'uno-br1nw8'
          : ''}"
      >
        Hello
      </span>

      <style>
        :global(.uno-3h14cd) {
          --un-text-opacity: 1;
          color: rgb(34 197 94 / var(--un-text-opacity));
          color: rgb(96 165 250 / var(--un-text-opacity));
          font-weight: 600;
        }
        :global(.uno-ffvc5a) {
          --un-text-opacity: 1;
          color: rgb(220 38 38 / var(--un-text-opacity));
        }
        :global(.uno-r4l94t) {
          font-weight: 700;
          text-decoration-line: underline;
        }
        :global(.uno-br1nw8) {
          font-style: italic;
        }
      </style>
      "
    `)
  })

  it('no tokens found returns undefined', async () => {
    const result = await transform(`
    <div class="foo" />
    <style global>
      .foo {
        color: red;
      }
    </style>`.trim())
    expect(result).toBe(undefined)
  })

  it('in dev, when it only hashes but does not combine, handles classes that fail when coming at the beginning of a shortcut name', async () => {
    const code = '<div class="mb-1 !mt-2 md:mr-3 space-x-1" />'
    expect(await transform(code)).toMatchInlineSnapshot(`
      "<div class="uno-83is87" />

      <style>
        :global(.uno-83is87) {
          margin-bottom: 0.25rem;
          margin-top: 0.5rem !important;
        }
        :global(.uno-83is87 > :not([hidden]) ~ :not([hidden])) {
          --un-space-x-reverse: 0;
          margin-left: calc(0.25rem * calc(1 - var(--un-space-x-reverse)));
          margin-right: calc(0.25rem * var(--un-space-x-reverse));
        }
        @media (min-width: 768px) {
          :global(.uno-83is87) {
            margin-right: 0.75rem;
          }
        }
      </style>
      "
    `)
    expect(await transform(code, { combine: false })).toMatchInlineSnapshot(`
      "<div class="_mb-1_7dkb0w _!mt-2_7dkb0w _md:mr-3_7dkb0w _space-x-1_7dkb0w" />

      <style>
        :global(._\\!mt-2_7dkb0w) {
          margin-top: 0.5rem !important;
        }
        :global(._mb-1_7dkb0w) {
          margin-bottom: 0.25rem;
        }
        :global(._space-x-1_7dkb0w > :not([hidden]) ~ :not([hidden])) {
          --un-space-x-reverse: 0;
          margin-left: calc(0.25rem * calc(1 - var(--un-space-x-reverse)));
          margin-right: calc(0.25rem * var(--un-space-x-reverse));
        }
        @media (min-width: 768px) {
          :global(._md\\:mr-3_7dkb0w) {
            margin-right: 0.75rem;
          }
        }
      </style>
      "
    `)
  })

  it('skips generation for classes in safelist as they are set globally and compilation would remove them', async () => {
    const code = `<div class="bg-red-500 ${safelistClassToSkip}" />`
    const output = await transform(code)
    expect(output).toContain(safelistClassToSkip)
    expect(output).toMatchInlineSnapshot(`
      "<div class="uno-orrz3z mr-7" />

      <style>
        :global(.uno-orrz3z) {
          --un-bg-opacity: 1;
          background-color: rgb(239 68 68 / var(--un-bg-opacity));
        }
      </style>
      "
    `)
  })

  it('does not add styles to a commented out style tag', async () => {
    const code = `<div class="hidden" />
      <!-- <style></style> -->`
    const output = await transform(code)
    expect(output).toMatchInlineSnapshot(`
      "<div class="uno-ssrvwc" />

      <!-- <style></style> -->
      <style>
        :global(.uno-ssrvwc) {
          display: none;
        }
      </style>
      "
    `)
  })

  it('everything', async () => {
    const code = `
<div class="bg-red-500 sm:text-xl dark:hover:bg-green-500 transform scale-5" />
<div class:logo class="foo bar" />
<div class:text-orange-400={foo} class="shortcut" />

<div class="text-center sm:text-left rtl:sm:text-right space-x-1 rtl:space-x-reverse foo">
  <div class="text-sm hover:text-red" />
  <Button class="hover:text-red text-sm" />
</div>
    `.trim()
    await expect(await transform(code)).toMatchFileSnapshot('./test-outputs/EverythingProd.svelte')
    await expect(await transform(code, { combine: false })).toMatchFileSnapshot('./test-outputs/EverythingDev.svelte')
  })

  // BUG: When this plugin is run on a component library first, and then in a project second, make sure to use different hashing prefixes because when `uno.parseToken()` checks a previously hashed class like `.uno-ssrvwc` it will add it to uno's cache of non-matches, then when `uno.generate()` runs it will not output the result of that shortcut. I don't know the proper solution to this and I don't think clearing uno's cache of non-matches is right. To see this bug run the following test:
  it.skip('bUG: when a hashed style already exists (from an imported component library that was already processed), and style is found again it will not be output', async () => {
    const result = await transform(`
    <div class="uno-ssrvwc hidden" />`.trim())
    expect(result).toMatchInlineSnapshot(`
      "<div class=\\"uno-ssrvwc\\" />

      <style>
        :global(.uno-ssrvwc) {
          display: none;
        }
      </style>
      "
    `)
  })
})

describe('safelist shortcut handling', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    shortcuts: [
      { btn: 'px-4 py-2 font-bold' },
    ],
    safelist: ['btn', 'mr-7'],
  })

  async function transform(content: string, { combine = true, hashSafelistClasses }: { combine?: boolean, format?: boolean, hashSafelistClasses?: boolean } = {}) {
    const { markup } = UnocssSveltePreprocess({
      combine,
      classPrefix: 'uno-',
      hashSafelistClasses,
    }, {
      ready: Promise.resolve(null as never),
      uno,
    })

    const { code = '' } = await markup!({ content, filename: 'Foo.svelte' }) ?? {}

    if (!code || code === content)
      return

    return code
  }

  it('does not hash shortcut classes in safelist by default', async () => {
    const code = '<div class="btn mb-1" />'
    const output = await transform(code)
    // btn is passed through as-is, only mb-1 gets hashed
    expect(output).toContain('btn')
    expect(output).toMatch(/class="[^ ]+ btn"/)
  })

  it('does not hash utility classes in safelist by default', async () => {
    const code = '<div class="bg-red-500 mr-7" />'
    const output = await transform(code)
    expect(output).toContain('mr-7')
  })

  it('does not hash shortcut classes in safelist in dev mode (combine: false)', async () => {
    const code = '<div class="btn mb-1" />'
    const output = await transform(code, { combine: false })
    // btn is passed through as-is, mb-1 gets its own hashed class
    expect(output).toContain('btn')
    expect(output).toMatch(/_mb-1_\w+/)
    expect(output).not.toMatch(/_btn_\w+/)
  })

  it('hashes shortcut classes in safelist when hashSafelistClasses is true', async () => {
    const code = '<div class="btn mb-1" />'
    const output = await transform(code, { hashSafelistClasses: true })
    // btn should be hashed along with mb-1
    expect(output).not.toMatch(/\bbtn\b/)
  })

  it('hashes shortcut classes in safelist in dev mode when hashSafelistClasses is true', async () => {
    const code = '<div class="btn mb-1" />'
    const output = await transform(code, { combine: false, hashSafelistClasses: true })
    // btn should get its own hashed class
    expect(output).toMatch(/_btn_\w+/)
    expect(output).not.toMatch(/\bbtn\b/)
  })
})
