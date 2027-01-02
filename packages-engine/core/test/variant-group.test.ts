import { collapseVariantGroup, expandVariantGroup, parseVariantGroup } from '@unocss/core'
import MagicString from 'magic-string'
import { describe, expect, it } from 'vitest'

const expanders = {
  string: (s: string) => expandVariantGroup(s),
  MagicString: (s: string) => expandVariantGroup(new MagicString(s)).toString(),
}

describe('variant-group', () => {
  it('basic', async () => {
    expect(expandVariantGroup('')).toEqual('')
    expect(expandVariantGroup('a b c')).toEqual('a b c')
    expect(expandVariantGroup('a:b:c')).toEqual('a:b:c')
    expect(expandVariantGroup('hello a:(b c) c:(a:b d)')).toEqual('hello a:b a:c c:a:b c:d')
  })

  it('hoist-important', async () => {
    expect(expandVariantGroup('b:c:d:(!a z)')).toEqual('!b:c:d:a b:c:d:z')
  })

  it('dash separator', async () => {
    expect(expandVariantGroup('a-(b c) c-(a:b d)')).toEqual('a-b a-c c-a:b c-d')
  })

  it('tilde symbol', () => {
    expect(expandVariantGroup('a-(~ b c)')).toEqual('a a-b a-c')
  })

  it('nested', () => {
    expect(expandVariantGroup('a-(b c-(d e f))')).toEqual('a-b a-c-d a-c-e a-c-f')
  })

  it('nested group followed by a sibling group', () => {
    // A nested group is matched on an earlier pass than the group containing
    // it, so the outer group is recorded after a sibling that starts later in
    // the string (issue: #4791).
    expect(expandVariantGroup('a-(b-(c d) e) f-(g h)'))
      .toEqual('a-b-c a-b-d a-e f-g f-h')
    expect(expandVariantGroup('[&_p]:(text-(16px #9f4021) lh-18px) [&_img]:(w-full h-auto)'))
      .toEqual('[&_p]:text-16px [&_p]:text-#9f4021 [&_p]:lh-18px [&_img]:w-full [&_img]:h-auto')
  })

  it('spaces', () => {
    expect(expandVariantGroup('a-( ~ b c )')).toEqual('a a-b a-c')
  })

  it('square bracket', async () => {
    expect(expandVariantGroup('b:[&:not(c)]:d:(!a z)')).toEqual('!b:[&:not(c)]:d:a b:[&:not(c)]:d:z')
  })

  it('container and children variants inside a group body', () => {
    // These are valid as a group prefix, so they must also be valid inside one.
    expect(expandVariantGroup('hover:(@sm:text-red bg-blue)'))
      .toEqual('hover:@sm:text-red hover:bg-blue')
    expect(expandVariantGroup('hover:(*:text-red bg-blue)'))
      .toEqual('hover:*:text-red hover:bg-blue')
    expect(expandVariantGroup('hover:(**:text-red bg-blue)'))
      .toEqual('hover:**:text-red hover:bg-blue')
  })

  it('group nested inside an arbitrary variant', () => {
    expect(expandVariantGroup('[&>a]:([&>b]:(p-1 p-2))'))
      .toEqual('[&>a]:[&>b]:p-1 [&>a]:[&>b]:p-2')
    expect(expandVariantGroup('[&:nth-child(2)]:([&:nth-child(3)]:(text-red p-1))'))
      .toEqual('[&:nth-child(2)]:[&:nth-child(3)]:text-red [&:nth-child(2)]:[&:nth-child(3)]:p-1')
    expect(expandVariantGroup('[&[aria-selected=true]]:(bg-accent/9/oklab text-accent-strong/oklab)'))
      .toEqual('[&[aria-selected=true]]:bg-accent/9/oklab [&[aria-selected=true]]:text-accent-strong/oklab')
  })

  it('square bracket case2', async () => {
    expect(expandVariantGroup('[&]:(a-b c-d)')).toEqual('[&]:a-b [&]:c-d')
  })

  it.each(Object.entries(expanders))('attribute selectors inside a group body (%s)', (_name, expand) => {
    const cases = [
      ['hover:([&[aria-selected=true]]:bg-accent text-accent)', 'hover:[&[aria-selected=true]]:bg-accent hover:text-accent'],
      ['[&[open]]:(hover:([&[disabled]]:p-1 p-2)) focus:(m-1 m-2)', '[&[open]]:hover:[&[disabled]]:p-1 [&[open]]:hover:p-2 focus:m-1 focus:m-2'],
      ['hover:(content-[\'[\'] p-2)', 'hover:content-[\'[\'] hover:p-2'],
      ['hover:(content-["["] p-2)', 'hover:content-["["] hover:p-2'],
      ['hover:(grid-cols-[1fr_2fr] p-2)', 'hover:grid-cols-[1fr_2fr] hover:p-2'],
      ['hover:(shadow-[0_0_0_1px_red] p-2)', 'hover:shadow-[0_0_0_1px_red] hover:p-2'],
      ['hover:(content-[\'a_b\'] p-2)', 'hover:content-[\'a_b\'] hover:p-2'],
      ['hover:(content-["a_b"] p-2)', 'hover:content-["a_b"] hover:p-2'],
      ['hover:(content-[\'a\\\'_b\'] p-2)', 'hover:content-[\'a\\\'_b\'] hover:p-2'],
      ['hover:(content-["a\\"_b"] p-2)', 'hover:content-["a\\"_b"] hover:p-2'],
      ['hover:(content-[\'[ a ]\'] p-2)', 'hover:content-[\'[ a ]\'] hover:p-2'],
      ['hover:(focus:(content-[\'a_b\'] p-2) m-1) active:(p-3 m-2)', 'hover:focus:content-[\'a_b\'] hover:focus:p-2 hover:m-1 active:p-3 active:m-2'],
    ]
    for (const [input, expected] of cases)
      expect(expand(input)).toEqual(expected)
  })

  it.each(Object.entries(expanders))('leaves deeper prefix brackets unexpanded (%s)', (_name, expand) => {
    // Prefix matching supports one inner bracket level; deeper nesting remains untouched.
    const input = '[&[[data-a=b]]]:(p-1 p-2)'
    expect(expand(input)).toBe(input)
  })

  it.each([
    '[&[data-a=b]]:',
    '[&foo]:',
    '[>foo]:',
    '[:foo]:',
  ])('repeated arbitrary variant prefixes: %s', (variant) => {
    // Optional prefix markers used to multiply backtracking paths at each bracket.
    const prefix = variant.repeat(32)
    const cases = [
      [`${prefix}text-red`, `${prefix}text-red`],
      [`${prefix}(p-1 p-2`, `${prefix}(p-1 p-2`],
      [`${prefix}(p-1 p-2)`, `${prefix}p-1 ${prefix}p-2`],
    ]
    for (const [input, expected] of cases) {
      expect(expanders.string(input)).toBe(expected)
      expect(expanders.MagicString(input)).toBe(expected)
    }
  })

  it('asterisk with tilde', async () => {
    // `*` is the children variant shorthand (issue: #5099)
    expect(expandVariantGroup('*:(~ a-b)')).toEqual('*:~ *:a-b')
  })

  it('expand with space', async () => {
    const shortcut = '  a:(b:(c-d d-c)) '
    expect(expandVariantGroup(shortcut)).toEqual('  a:b:c-d a:b:d-c ')
    expect(expandVariantGroup(shortcut.trim()).split(/\s+/g)).toMatchInlineSnapshot(`
      [
        "a:b:c-d",
        "a:b:d-c",
      ]
    `)
  })

  it('expand @', async () => {
    expect(expandVariantGroup('@a:(c-d d-c)')).toEqual('@a:c-d @a:d-c')
    expect(expandVariantGroup('!@a:(c-d d-c)')).toEqual('!@a:c-d !@a:d-c')
  })

  it('inlucde ?', async () => {
    expect(expandVariantGroup('a:(b?c d)')).toEqual('a:b?c a:d')
  })

  it('include []', async () => {
    expect(expandVariantGroup('a:(b-[c] d)')).toEqual('a:b-[c] a:d')
    expect(expandVariantGroup('a:(b-[c] d-[e])')).toEqual('a:b-[c] a:d-[e]')
    expect(expandVariantGroup('a:(b-[c]=d)')).toEqual('a:(b-[c]=d)')
    expect(expandVariantGroup('a:(b-[c]=d e[f])')).toEqual('a:(b-[c]=d e[f])')
  })

  const shorthandExpanders = {
    string: (s: string) => expandVariantGroup(s, undefined, undefined, { cssVarShorthand: true }),
    MagicString: (s: string) => expandVariantGroup(new MagicString(s), undefined, undefined, { cssVarShorthand: true }).toString(),
  }

  it.each(Object.entries(shorthandExpanders))('keeps tailwind v4 css variable shorthand (%s)', (_, expand) => {
    expect(expand('bg-(--primary)')).toEqual('bg-(--primary)')
    expect(expand('w-30 bg-(--brand-color) text-(--primary)/50')).toEqual('w-30 bg-(--brand-color) text-(--primary)/50')
    expect(expand('hover:bg-(--primary)')).toEqual('hover:bg-(--primary)')
    expect(expand('hover:(bg-(--primary) text-red)')).toEqual('hover:bg-(--primary) hover:text-red')
    expect(expand('hover:(text-(--primary)/50 !bg-(--x))')).toEqual('hover:text-(--primary)/50 !hover:bg-(--x)')
    expect(expand('dark:(hover:(bg-(--primary)))')).toEqual('dark:hover:bg-(--primary)')
    expect(expand('a-(--b c)')).toEqual('a---b a-c')
    expect(expand('hover:(bg-(--primary)/(--opacity) underline)')).toEqual('hover:bg-(--primary)/(--opacity) hover:underline')
    expect(expand('hover:(group-hover/card:bg-(--primary) underline)')).toEqual('hover:group-hover/card:bg-(--primary) hover:underline')
  })

  it('keeps tailwind v4 css variable shorthand with `:` separator only', () => {
    expect(expandVariantGroup('hover:(bg-(--primary) underline)', [':'], undefined, { cssVarShorthand: true }))
      .toEqual('hover:bg-(--primary) hover:underline')
    expect(expandVariantGroup('bg-(--primary)', [':'], undefined, { cssVarShorthand: true }))
      .toEqual('bg-(--primary)')
  })

  it('does not touch a standalone css variable shorthand', () => {
    const s = new MagicString('w-30 bg-(--primary)')
    const result = parseVariantGroup(s, undefined, undefined, { cssVarShorthand: true })
    expect(s.hasChanged()).toBe(false)
    expect(result.groupsByOffset.size).toBe(0)
  })

  it.each(Object.entries(expanders))('expands dash groups starting with `--` by default (%s)', (_, expand) => {
    expect(expand('foo-(--bar)')).toEqual('foo---bar')
    expect(expand('hover:(foo-(--bar) text-red)')).toEqual('hover:foo---bar hover:text-red')
  })

  it.each(Object.entries(expanders))('ignores minified ternary operators (#4388) (%s)', (_, expand) => {
    const unchanged = [
      'const result = cond ? successMsg:(errorMsg)',
      'time=time?time:(new Date).getTime()',
      'a?b:(c)',
      'a?1:(2)',
      'a?.5:(b)',
      'a?.b?c:(d)',
      'a?.(x) ? b:(c)',
      'a?.[0] ? b:(c)',
      'a?b.c:(d)',
      'a?b.delete:(d)',
      'a?b[0]:(d)',
      'a?b[i]:(d)',
      'a?!b:(c)',
      'a?-b:(c)',
      'a?+b:(c)',
      'a?~b:(c)',
      'a?b++:(c)',
      'a?b!:(c)',
      'a?b+c:(d)',
      'a?b<c:(d)',
      'a?b&&c:(d)',
      'a?b??c:(d)',
      'a ? new Foo:(bar)',
      'a ? typeof x:(y)',
      'a ? await x:(y)',
      'a ? x instanceof Foo:(bar)',
      'a ? x as Foo:(bar)',
      'return a?b:(c)',
      'a?b?c:d:(e)',
      'a?b:(c?d:(e))',
      'a?b:c?d:(e)',
      'a === \'x\' ? b:(c)',
      'a === "x" ? b:(c)',
      'cond ? `a$' + '{x}` + bar:(baz)',
      'cond ? tag`x`.bar:(baz)',
      'cond ? tag`x`.bar:(foo(), bar())',
      'cond ? tag`x` + a:(b c)',
      'cond ? tag`x`:(bar)',
      'cond ? obj.tag`a$' + '{y}`:(bar)',
      'type X<T, U> = T extends U ? keyof T:(typeof foo)',
      'type X<T, U> = T extends U ? readonly T[]:(U)',
      'type X<T, U> = T extends U ? keyof typeof obj:(U)',
      'type X<T, U> = T extends U ? keyof (A | B):(C)',
      'type X<T, U> = T extends U ? readonly [string, number]:(C)',
      'const x = readonly ? a:(b)',
      'const x = cond ? readonly:(b)',
      '/a?b/.test(x) ? c:(d)',
      'a / b ? c:(d)',
      'a < b && c > d ? e:(f)',
      'cond\n  ? successMsg:(errorMsg)',
      // Vue / JSX / mustache dynamic bindings
      '<div :class="type === \'primary\' ? primary:(fallback)" />',
      '<div :class=\'type === "primary" ? primary:(fallback)\' />',
      '<div :class="cond ? \'a\' + foo:(bar)" />',
      '<div :class="cond ? activeClass:(fallbackClass)" />',
      '<div v-bind:class="a < b ? c:(d)" />',
      '<div :class="a > b ? c:(d)" />',
      '<div @click="ok ? run:(noop)" />',
      '<div @click.prevent="ok ? run:(noop)" />',
      '<div :[attr]="cond ? a:(b)" />',
      '<p>Don\'t worry?</p><div :class="type === \'primary\' ? primary:(fallback)" />',
      '<a href=https://example.com?a=1 :class="cond ? x:(y)" />',
      '<p>Click here\n  <span\n    :class="cond ? a:(b)"\n  >x</span></p>',
      'function f(){return\'foo`bar\'} const z = cond ? a:(b)',
      'function f(){return\'a"b\'} const z = cond ? x:(y)',
      'import x from\'a"b\'; const z = cond ? a:(b)',
      'export default\'a"b\'; const z = cond ? a:(b)',
      'const x = a as Foo<Bar | Baz> ? b:(c)',
      'const x = a as Foo<Bar<Baz>> ? b:(c)',
      'const x = cond ? a as Foo<Bar | Baz>:(c)',
      'const x = cond ? a as Foo<Bar<Baz>>:(c)',
      '<div>hello <span :class="type === \'primary\' ? primary:(fallback)" /></div>',
      '<div>{{ cond ? yes:(no) }}</div>',
      '<div className={cond ? active:(fallback)} />',
      '<div class="{ok ? active:(fallback)}"></div>',
      '<div class=\'{ok ? active:(fallback)}\'></div>',
    ]
    for (const input of unchanged)
      expect(expand(input), input).toBe(input)
  })

  it.each(Object.entries(expanders))('preserves variant-group expansion alongside ternaries and static attributes (#4388) (%s)', (_, expand) => {
    const cases: [string, string][] = [
      ['a?b hover:(p-1 p-2)', 'a?b hover:p-1 hover:p-2'],
      ['a?b tag`x` hover:(p-1 p-2)', 'a?b tag`x` hover:p-1 hover:p-2'],
      ['<sm:hover:(p-1 p-2) a?b:(c)', '<sm:hover:p-1 <sm:hover:p-2 a?b:(c)'],
      ['const r = /a?b/; const s = \'hover:(p-1 p-2)\'', 'const r = /a?b/; const s = \'hover:p-1 hover:p-2\''],
      ['const s = cond ? \'hover:(text-red bg-blue)\' : \'focus:(p-2)\'', 'const s = cond ? \'hover:text-red hover:bg-blue\' : \'focus:p-2\''],
      ['const s = `hover:(text-red) $' + '{cond ? active:(fallback)}`', 'const s = `hover:text-red $' + '{cond ? active:(fallback)}`'],
      // Static HTML attributes with `?` must never suppress variant groups
      ['<div title="Are you sure?" class="hover:(text-red bg-blue)" />', '<div title="Are you sure?" class="hover:text-red hover:bg-blue" />'],
      ['<a href="https://example.com?id=1" class="hover:(text-red bg-blue)" />', '<a href="https://example.com?id=1" class="hover:text-red hover:bg-blue" />'],
      ['<div class="foo ? hover:(p-1 p-2)" />', '<div class="foo ? hover:p-1 hover:p-2" />'],
      ['<div class="a?b -hover:(p-1 p-2)" />', '<div class="a?b -hover:p-1 -hover:p-2" />'],
      ['<div class="bg-[url(?v=1)] hover:(p-1 p-2)" />', '<div class="bg-[url(?v=1)] hover:p-1 hover:p-2" />'],
      ['<!-- Is this needed? -->\n<div class="hover:(p-1 p-2)" />', '<!-- Is this needed? -->\n<div class="hover:p-1 hover:p-2" />'],
      ['<p>Are you sure?</p><div class="hover:(p-1 p-2)" />', '<p>Are you sure?</p><div class="hover:p-1 hover:p-2" />'],
      // Mixed Vue bindings & JSX expressions with variant groups
      ['<div :class="[cond ? active:(fallback), \'hover:(text-red bg-blue)\']" />', '<div :class="[cond ? active:(fallback), \'hover:text-red hover:bg-blue\']" />'],
      ['<div :class="{ \'hover:(text-red)\': isActive, active: cond ? a:(b) }" />', '<div :class="{ \'hover:text-red\': isActive, active: cond ? a:(b) }" />'],
      ['<div :class="cond ? \'hover:(text-red)\' : (fallback)" />', '<div :class="cond ? \'hover:text-red\' : (fallback)" />'],
      ['<div :class="`hover:(text-red) $' + '{cond ? active:(fallback)}`" />', '<div :class="`hover:text-red $' + '{cond ? active:(fallback)}`" />'],
      ['<div className={cond ? active:(fallback)} class="a?b hover:(p-1 p-2)" />', '<div className={cond ? active:(fallback)} class="a?b hover:p-1 hover:p-2" />'],
      // Quoted Svelte `{...}` interpolations alongside static variant groups
      ['<div class="{ok ? active:(fallback)} hover:(p-1 m-1)"></div>', '<div class="{ok ? active:(fallback)} hover:p-1 hover:m-1"></div>'],
      ['<div class="hover:(p-1 m-1) {ok ? active:(fallback)}"></div>', '<div class="hover:p-1 hover:m-1 {ok ? active:(fallback)}"></div>'],
      ['<div class="a?b {ok ? active:(fallback)} {other ? x:(y)} hover:(p-1 m-1)"></div>', '<div class="a?b {ok ? active:(fallback)} {other ? x:(y)} hover:p-1 hover:m-1"></div>'],
      ['<div class="{ok ? \'active:(p-1 m-1)\' : (fallback)} hover:(p-1 m-1)"></div>', '<div class="{ok ? \'active:p-1 active:m-1\' : (fallback)} hover:p-1 hover:m-1"></div>'],
      ['<div class="{ok ? ({ a: 1 }).b:(fallback)} hover:(p-1 m-1)"></div>', '<div class="{ok ? ({ a: 1 }).b:(fallback)} hover:p-1 hover:m-1"></div>'],
      ['<div class="{ok ? `a$' + '{x}`.b:(fallback)} hover:(p-1 m-1)"></div>', '<div class="{ok ? `a$' + '{x}`.b:(fallback)} hover:p-1 hover:m-1"></div>'],
      ['<div class="{ok ? (\'a}b\').c:(fallback)} hover:(p-1 m-1)"></div>', '<div class="{ok ? (\'a}b\').c:(fallback)} hover:p-1 hover:m-1"></div>'],
      ['<div class="{ok ? active:(fallback)}" data-x="hover:(p-1 m-1)"></div>', '<div class="{ok ? active:(fallback)}" data-x="hover:p-1 hover:m-1"></div>'],
      ['<div data-x="{" class="hover:(p-1 m-1)"></div>', '<div data-x="{" class="hover:p-1 hover:m-1"></div>'],
      // Generic type arguments with commas inside ternary consequents
      ['const x = ok ? lookup<A,B>().value:(new Date)', 'const x = ok ? lookup<A,B>().value:(new Date)'],
      ['const x = ok ? lookup<Record<string, (x: number) => void>, B>().value:(new Date); hover:(p-1 m-1)', 'const x = ok ? lookup<Record<string, (x: number) => void>, B>().value:(new Date); hover:p-1 hover:m-1'],
      ['const x = ok ? a < b, c > d : e', 'const x = ok ? a < b, c > d : e'],
      ['const x = ok ? a < b, c > d:(foo) hover:(p-1 m-1)', 'const x = ok ? a < b, c > d:foo hover:p-1 hover:m-1'],
      // Single-parameter async arrow heads inside ternary consequents
      ['const x = ok ? async item => item.label:(new Date)', 'const x = ok ? async item => item.label:(new Date)'],
      ['const x = ok ? async item => item.label:(new Date); hover:(p-1 m-1)', 'const x = ok ? async item => item.label:(new Date); hover:p-1 hover:m-1'],
      ['const x = ok ? async hover:(p-1 m-1)', 'const x = ok ? async hover:p-1 hover:m-1'],
    ]
    for (const [input, expected] of cases)
      expect(expand(input), input).toBe(expected)
  })

  it('does not mark MagicString changed for standalone minified ternaries', () => {
    const s = new MagicString('time=time?time:(new Date).getTime()')
    const result = parseVariantGroup(s)
    expect(s.hasChanged()).toBe(false)
    expect(result.groupsByOffset.size).toBe(0)
  })

  it('scans large single-line minified inputs in linear time', () => {
    const chunk = 'a==="x"?b:(c);'
    const small = chunk.repeat(400)
    const large = chunk.repeat(4000)
    // Warm up JIT
    expandVariantGroup(small)
    const t0 = performance.now()
    const expanded = expandVariantGroup(large)
    const elapsed = performance.now() - t0
    expect(expanded === large).toBe(true)
    expect(elapsed).toBeLessThan(500)

    const manyInterps = `<div class="${'{}'.repeat(20000)} {ok ? a:(b)}">`
    const t1 = performance.now()
    const manyExpanded = expandVariantGroup(manyInterps)
    const manyElapsed = performance.now() - t1
    expect(manyExpanded === manyInterps).toBe(true)
    expect(manyElapsed).toBeLessThan(500)
  })
})

describe('collapse-variant-group', () => {
  it('basic', async () => {
    expect(collapseVariantGroup('', [])).toEqual('')
    expect(collapseVariantGroup('a:b:c a:c:b', [])).toEqual('a:b:c a:c:b')
    expect(collapseVariantGroup('hello a:b a:c middle c:a:b c:d a:d', ['a:', 'c:'])).toEqual('hello a:(b c d) middle c:(a:b d)')
  })

  it('does not collapse a css variable shorthand into a bare group item', () => {
    expect(collapseVariantGroup('bg-(--primary) bg-red-500', ['bg-'])).toEqual('bg-(--primary) bg-(red-500)')
    expect(collapseVariantGroup('hover:bg-(--primary) hover:p-4', ['hover:', 'hover:bg-'])).toEqual('hover:(bg-(--primary) p-4)')
  })

  it.each([
    'content-[\'a b\']',
    'content-["a b"]',
    'content-[\'a\\\' b\']',
    'content-["a\\" b"]',
    'content-[\'[ a ]\']',
    'grid-cols-[1fr 2fr]',
    '[&[data-label="a b"]]:p-1',
  ])('preserves arbitrary values when collapsing %s', (utility) => {
    const expanded = `hover:${utility} hover:p-2`
    const collapsed = collapseVariantGroup(expanded, ['hover:'])
    expect(collapsed).toBe(`hover:(${utility} p-2)`)
    expect(expandVariantGroup(collapsed)).toBe(expanded)
  })

  it.each([
    ['', ''],
    [' \t\n ', ' '],
    [' \thover:p-1 hover:p-2\n ', ' hover:(p-1 p-2) '],
    ['\thover:p-1 hover:p-2', ' hover:(p-1 p-2)'],
    ['hover:p-1 hover:p-2\n', 'hover:(p-1 p-2) '],
    ['foo\t\nhover:p-1   hover:p-2', 'foo hover:(p-1 p-2)'],
  ])('preserves whitespace normalization for %j', (input, expected) => {
    expect(collapseVariantGroup(input, ['hover:'])).toBe(expected)
  })

  it('treats quotes outside brackets as literal characters', () => {
    expect(collapseVariantGroup('don\'t hover:p-1 hover:p-2', ['hover:'])).toBe('don\'t hover:(p-1 p-2)')
  })
})
