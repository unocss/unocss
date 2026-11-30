import { collapseVariantGroup, expandVariantGroup } from '@unocss/core'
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

  it.each(['[&[data-a=b]]:', '[&foo]:', '[>foo]:', '[:foo]:'])('repeated arbitrary variant prefixes: %s', (variant) => {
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

  it.each(Object.entries(expanders))('ignores minified ternary operators (#4388) (%s)', (_name, expand) => {
    const cases = [
      'const result = cond ? successMsg:(errorMsg)',
      'time=time?time:(new Date).getTime()',
      'const result = cond ? visible:(errorMsg)',
      'a?b:(c)',
      'a?b:(c,d)',
      'cond ? a.b:(c)',
      'cond ? a?.b:(c)',
      'cond ? a ?? b:(c)',
      'cond ? a && b:(c)',
      'cond ? a + b:(c)',
      'cond ? !a:(b)',
      'cond ? -1:(2)',
      'cond ? (a)+b:(c)',
      'cond ? $val:(fallback)',
      'cond ? arr[0]:(fallback)',
      'cond ? typeof x:(y)',
      'cond ? fn(x).prop:(fallback)',
      'a?b?c:d:(e)',
      'a ? b ? c : d:(e)',
      'a?b:c?d:(e)',
      'cond1?cond2?(a):b:(c)',
      'cond ? (a ? b : c) + d:(e)',
      'cond ? \'foo\'+bar:(baz)',
      'cond ? "don\'t" + a:(b)',
      // eslint-disable-next-line no-template-curly-in-string
      'cond ? `a ${b}` + c:(d)',
      'cond ? \'a?\' + bar:(baz)',
      'const x = "a" ? b:(c)',
      'a?.5:(b)',
      'cond ? 1.5:(2)',
      'cond ?\n  successMsg:(errorMsg)',
      // eslint-disable-next-line no-template-curly-in-string
      '`${a?b:(c)}`',
    ]
    for (const input of cases)
      expect(expand(input)).toBe(input)
  })

  it('does not mutate MagicString for minified ternary operators', () => {
    const s = new MagicString('time=time?time:(new Date).getTime()')
    expandVariantGroup(s)
    expect(s.hasChanged()).toBe(false)
    expect(s.toString()).toBe('time=time?time:(new Date).getTime()')
  })

  it.each(Object.entries(expanders))('expands valid variant groups around ternaries and question marks (%s)', (_name, expand) => {
    const cases = [
      ['sm:(p-1 p-2)', 'sm:p-1 sm:p-2'],
      ['dark:lg:(p-1 p-2)', 'dark:lg:p-1 dark:lg:p-2'],
      ['[&]:(w-4 h-4)', '[&]:w-4 [&]:h-4'],
      ['font-(light mono)', 'font-light font-mono'],
      ['const cls = cond ? \'hover:(text-red bg-blue)\' : \'focus:(text-blue)\'', 'const cls = cond ? \'hover:text-red hover:bg-blue\' : \'focus:text-blue\''],
      ['const cls = cond ? "sm:(p-1 p-2)" : "lg:(p-3 p-4)"', 'const cls = cond ? "sm:p-1 sm:p-2" : "lg:p-3 lg:p-4"'],
      // eslint-disable-next-line no-template-curly-in-string
      ['const cls = `${a ? \'hover:(text-red)\' : \'focus:(text-blue)\'}`', 'const cls = `${a ? \'hover:text-red\' : \'focus:text-blue\'}`'],
      // eslint-disable-next-line no-template-curly-in-string
      ['const cls = `${a ? `hover:(text-red)` : `focus:(text-blue)`}`', 'const cls = `${a ? `hover:text-red` : `focus:text-blue`}`'],
      ['const cls = cond ? \'p-2 hover:(text-red bg-blue)\' : \'m-2 focus:(text-blue)\'', 'const cls = cond ? \'p-2 hover:text-red hover:bg-blue\' : \'m-2 focus:text-blue\''],
      ['const cls = cond ? \'new hover:(text-red)\' : \'focus:(text-blue)\'', 'const cls = cond ? \'new hover:text-red\' : \'focus:text-blue\''],
      ['const cls = cond ? \'p-1\' : \'*:(p-1 p-2)\'', 'const cls = cond ? \'p-1\' : \'*:p-1 *:p-2\''],
      ['const cls = cond ? \'p-1\' : \'<sm:(p-1 p-2)\'', 'const cls = cond ? \'p-1\' : \'<sm:p-1 <sm:p-2\''],
      ['const cls = cond ? \'p-1\' : \'[&]:(w-4 h-4)\'', 'const cls = cond ? \'p-1\' : \'[&]:w-4 [&]:h-4\''],
      ['const a = \'x\', cls = cond ? \'?\' : \'*:(p-1 p-2)\'', 'const a = \'x\', cls = cond ? \'?\' : \'*:p-1 *:p-2\''],
      ['const a = \'x\', cls = cond ? \'a?\' : \'<sm:(p-1 p-2)\'', 'const a = \'x\', cls = cond ? \'a?\' : \'<sm:p-1 <sm:p-2\''],
      ['const cls = cond ? \'a?\' : \'[&]:(w-4 h-4)\'', 'const cls = cond ? \'a?\' : \'[&]:w-4 [&]:h-4\''],
      // eslint-disable-next-line no-template-curly-in-string
      ['const cls = `${cond ? \'a?\' : \'*:(p-1 p-2)\'}`', 'const cls = `${cond ? \'a?\' : \'*:p-1 *:p-2\'}`'],
      ['const a = \'x\', cls = "? sm:(p-1 p-2)"', 'const a = \'x\', cls = "? sm:p-1 sm:p-2"'],
      ['<div :class="cond ? \'hover:(text-red bg-blue)\' : \'focus:(text-blue)\'">', '<div :class="cond ? \'hover:text-red hover:bg-blue\' : \'focus:text-blue\'">'],
      ['<div :class="cond ? \'a?\' : \'*:(p-1 p-2)\'">', '<div :class="cond ? \'a?\' : \'*:p-1 *:p-2\'">'],
      ['<a href="https://example.com?a=1&b=2" class="hover:(text-red bg-blue)">', '<a href="https://example.com?a=1&b=2" class="hover:text-red hover:bg-blue">'],
      ['bg-[url(https://example.com/a.png?v=1)] hover:(text-red bg-blue)', 'bg-[url(https://example.com/a.png?v=1)] hover:text-red hover:bg-blue'],
      ['a:(b?c d:(e f))', 'a:b?c a:d:e a:d:f'],
      ['const x = cond ? a:(b), cls = cond ? \'hover:(text-red bg-blue)\' : \'focus:(text-blue)\'', 'const x = cond ? a:(b), cls = cond ? \'hover:text-red hover:bg-blue\' : \'focus:text-blue\''],
    ]
    for (const [input, expected] of cases)
      expect(expand(input)).toBe(expected)
  })
})

describe('collapse-variant-group', () => {
  it('basic', async () => {
    expect(collapseVariantGroup('', [])).toEqual('')
    expect(collapseVariantGroup('a:b:c a:c:b', [])).toEqual('a:b:c a:c:b')
    expect(collapseVariantGroup('hello a:b a:c middle c:a:b c:d a:d', ['a:', 'c:'])).toEqual('hello a:(b c d) middle c:(a:b d)')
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
