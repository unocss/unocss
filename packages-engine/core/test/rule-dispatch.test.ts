import type { DynamicRule, UserConfig } from '@unocss/core'
import { createGenerator } from '@unocss/core'
import { describe, expect, it } from 'vitest'

const unrelatedTokens = Array.from({ length: 6 }, (_, i) => `unknown${i}`)

async function match(config: UserConfig, token: string) {
  const uno = await createGenerator(config)
  // The first tokens of a small rule set are matched without the dispatch.
  await uno.generate(unrelatedTokens, { preflights: false })
  const { matched } = await uno.generate([token], { preflights: false })
  return [...matched]
}

describe('dynamic matcher dispatch', () => {
  const cases: { name: string, source: string, flags?: string, token: string }[] = [
    { name: 'counted class', source: '^[a-z]{10,20}$', token: 'abcdefghijkl' },
    { name: 'counted digits after an alternation', source: String.raw`^(?:z|zi)\d{1,3}$`, token: 'z12' },
    {
      name: 'counted group',
      source: '^(?:ab|cd){12}$',
      token: 'ab'.repeat(12),
    },
    { name: 'zero-counted group', source: '^(a|b-c){0}z$', token: 'z' },
    { name: 'brace that is not a quantifier', source: '^x{,5}y$', token: 'x{,5}y' },
    { name: 'literal brace before a class', source: '^m{1,[^},]+}$', token: 'm{1,auto}' },
    { name: 'literal brace after a class', source: '^[a-z]{1,[^};]+}$', token: 'x{1,abc}' },
    { name: 'literal brace before a group', source: '^[a-z]{1,(foo}bar|qux)baz$', token: 'x{1,quxbaz' },
    { name: 'optional group with a dash', source: String.raw`^[wh](?:-(\$.+))?$`, token: 'w' },
    { name: 'alternative with a dash and variable', source: String.raw`^[wh](?:-(\$.+)|\d+)$`, token: 'w1' },
    { name: 'hexadecimal escape', source: String.raw`^[a-z]\x41+$`, token: 'qA' },
    { name: 'unicode escape', source: String.raw`^[a-z]\u0041\u0042$`, token: 'qAB' },
    {
      name: 'code point escape',
      source: String.raw`^[a-z]\u{1F600}$`,
      flags: 'u',
      token: 'q😀',
    },
    { name: 'control escape', source: String.raw`^[a-z]\cJbc$`, token: 'q\nbc' },
    {
      name: 'unicode property',
      source: String.raw`^[a-z]\p{Lu}+$`,
      flags: 'u',
      token: 'qAB',
    },
    { name: 'named backreference', source: String.raw`^(?<name>ab|cd)\k<name>$`, token: 'abab' },
    { name: 'two-digit backreference', source: String.raw`^${'([ab])'.repeat(10)}\10-x$`, token: 'aaaaaaaaaaa-x' },
    {
      name: 'optional astral character',
      source: '^x😀?$',
      flags: 'u',
      token: 'x',
    },
    {
      name: 'optional astral character after a literal prefix',
      source: '^ab😀?$',
      flags: 'u',
      token: 'ab',
    },
    {
      name: 'nested class set after a literal prefix',
      source: String.raw`^ab[[c\|]--[c]]$`,
      flags: 'v',
      token: 'ab|',
    },
    {
      name: 'multiline anchor',
      source: '^foo',
      flags: 'm',
      token: 'x\nfoo',
    },
    {
      name: 'nested class set',
      source: '^[[ab]--[b]]x$',
      flags: 'v',
      token: 'ax',
    },
    {
      name: 'unicode case folding',
      source: '^k-x$',
      flags: 'iu',
      token: '\u212A-x',
    },
    {
      name: 'non-ASCII case folding',
      source: '^µ-x$',
      flags: 'i',
      token: 'μ-x',
    },
  ]
  const target = (source: string, flags?: string): DynamicRule => [
    new RegExp(source, flags),
    () => ({ color: 'red' }),
  ]

  it.each(cases)('matches a rule in a small rule set: $name', async ({ source, flags, token }) => {
    expect(await match({
      rules: [
        target(source, flags),
      ],
    }, token)).toEqual([token])
  })

  it.each(cases)('matches a rule in a large rule set: $name', async ({ source, flags, token }) => {
    // Every first character has its own bucket, so a wrong first character is not hidden by the wildcard bucket.
    const unrelated = Array.from('abcdkqwxzµμ\u212A', (char): DynamicRule => [
      new RegExp(`^${char}unrelated-(\\d+)$`),
      () => ({ color: 'gray' }),
    ])
    expect(await match({
      rules: [
        ...unrelated,
        target(source, flags),
      ],
    }, token)).toEqual([token])
  })

  it.each(cases)('matches a shortcut: $name', async ({ source, flags, token }) => {
    expect(await match({
      rules: [
        [
          'red',
          { color: 'red' },
        ],
      ],
      shortcuts: [
        [
          new RegExp(source, flags),
          () => 'red',
        ],
      ],
    }, token)).toEqual([token])
  })

  it.each([
    { name: 'small', unrelated: 0 },
    { name: 'large', unrelated: 6 },
  ])('resets a sticky matcher with a prefix after a failed match in a $name rule set', async ({ unrelated }) => {
    const uno = await createGenerator({
      rules: [
        ...Array.from({ length: unrelated }, (_, i): DynamicRule => [
          new RegExp(`^unrelated${i}-(\\d+)$`),
          () => ({ color: 'gray' }),
        ]),
        [
          /^gap-\d/y,
          () => ({ color: 'red' }),
          { prefix: 'u-' },
        ],
      ],
    })
    await uno.generate(unrelatedTokens, { preflights: false })

    const matched: boolean[] = []
    for (const token of ['u-gap-1', 'u-foo-1', 'u-gap-2'])
      matched.push(!!await uno.parseToken(token))
    // The failed match on `u-foo-1` resets `lastIndex`, so the dispatch must not skip it.
    expect(matched).toEqual([true, false, true])
  })
})
