import type { DynamicShortcutMatcher, UserConfig } from '@unocss/core'
import { createGenerator } from '@unocss/core'
import { describe, expect, it, vi } from 'vitest'

async function setup(shortcuts: UserConfig['shortcuts'], overrides: UserConfig = {}) {
  const uno = await createGenerator({
    rules: [
      [
        /^m-(\d+)$/,
        ([, n]) => ({ margin: `${n}px` }),
      ],
    ],
    shortcuts,
    ...overrides,
  })
  return {
    uno,
    css: async (tokens: string) => (await uno.generate(tokens, { preflights: false, minify: true })).css,
  }
}

describe('nested shortcut lookup', () => {
  it('tries a dynamic shortcut that declines twice for each utility', async () => {
    const handler = vi.fn<DynamicShortcutMatcher>(() => undefined)
    const { css } = await setup([
      [/^m-(\d+)$/, handler],
      ['card', 'm-1 m-2'],
    ])

    expect(await css('card')).toContain('.card{margin:1px;margin:2px;}')
    expect(handler.mock.calls.map(([match]) => match[0])).toEqual(['m-1', 'm-1', 'm-2', 'm-2'])
  })

  it('uses a shortcut that a handler adds in its second call', async () => {
    let calls = 0
    const { css } = await setup([
      ['card', 'box'],
      [
        /^box$/,
        (_, { generator }) => {
          if (++calls === 2)
            generator.config.shortcuts.push(['box', 'm-5'])
          return undefined
        },
      ],
    ])

    expect(await css('card')).toContain('.card{margin:5px;}')
  })

  it('matches every utility of a sticky shortcut', async () => {
    const { css } = await setup([
      [
        /box-(\d)/y,
        ([, n]) => [
          { margin: `${n}px` },
        ],
      ],
      ['card', 'box-1 box-2'],
    ])

    expect(await css('card')).toContain('.card{margin:1px;margin:2px;}')
  })

  it.each(['exec', Symbol.match] as const)('tries a matcher with a custom %s again', async (method) => {
    const matcher = /^box$/
    let calls = 0
    Object.defineProperty(matcher, method, {
      value: (input: string) => input === 'box' && ++calls === 2
        ? ['box']
        : null,
    })
    const { css } = await setup([
      [
        matcher,
        () => 'm-5',
      ],
      ['card', 'box'],
    ])

    expect(await css('card')).toContain('.card{margin:5px;}')
  })

  it('uses a static shortcut that a variant replaces before its siblings', async () => {
    const { uno, css } = await setup([
      ['box', 'm-1'],
      ['card', 'swap:m-2 box'],
    ], {
      variants: [
        (matcher) => {
          if (!matcher.startsWith('swap:'))
            return undefined
          uno.config.shortcuts[1] = ['box', 'm-8']
          return matcher.slice(5)
        },
      ],
    })

    expect(await css('card')).toContain('.card{margin:2px;margin:8px;}')
  })
})
