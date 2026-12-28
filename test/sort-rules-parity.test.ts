import { createGenerator, escapeSelector, sortRules } from '@unocss/core'
import presetWind4 from '@unocss/preset-wind4'
import { describe, expect, it } from 'vitest'
import { presetWind4Targets } from './assets/preset-wind4-targets'

/**
 * A class name has one position in a flat list while the emitted CSS can give it several rules: a
 * colour also registers its `@property` in the `properties` layer, and a keyframes rule is raw CSS.
 * This pins the part that maps one-to-one — a utility that emits a single selector rule is sorted
 * exactly where the emitter writes it.
 *
 * `mergeSelectors` is off because merging gives several utilities one line and takes their
 * individual positions away, so a class list cannot express the result.
 */
describe('sortRules parity with the emitted css', () => {
  it('places every single-rule utility where the emitter writes it', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
      mergeSelectors: false,
    })
    const pool = presetWind4Targets.filter(token => !token.includes(' '))

    const singleRule = new Set<string>()
    for (const token of pool) {
      const utils = await uno.parseToken(token)
      if (utils?.length === 1 && utils[0][1])
        singleRule.add(token)
    }

    let checked = 0
    for (let round = 0; round < 200; round++) {
      const tokens = [
        ...new Set(
          Array.from({ length: 4 + (round % 5) }, (_, k) => pool[(round * 37 + k * 11) % pool.length]),
        ),
      ].filter(token => singleRule.has(token))
      if (tokens.length < 3)
        continue

      const { css } = await uno.generate(new Set(tokens), { preflights: false })
      const lineOf = (index: number) => css.slice(0, index).split('\n').length
      const emitted = new Map<string, number>()
      for (const token of tokens) {
        const index = css.indexOf(`.${escapeSelector(token)}`)
        if (index >= 0)
          emitted.set(token, lineOf(index))
      }
      if (emitted.size < 3)
        continue

      const order = (await sortRules(tokens.join(' '), uno))
        .split(' ')
        .filter(token => emitted.has(token))
        .map(token => emitted.get(token)!)

      // a utility is never placed across a rule the emitter wrote after it
      expect(order).toEqual([...order].sort((a, b) => a - b))
      checked++
    }

    expect(checked).toBeGreaterThan(100)
  })

  it('places a utility that registers an @property by its rule, not by the registration', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind4(),
      ],
    })
    // the registration in the `properties` layer comes first from `parseToken`
    expect((await uno.parseToken('from-$bg-from'))?.[0][4]?.layer).toBe('properties')

    const tokens = ['animate-duration-$variable', 'from-$bg-from']
    const { css } = await uno.generate(new Set(tokens), { preflights: false })
    const emitted = tokens
      .map(token => ({
        token,
        index: css.indexOf(`.${escapeSelector(token)}`),
      }))
      .sort((a, b) => a.index - b.index)
      .map(entry => entry.token)

    expect(emitted).toEqual(['animate-duration-$variable', 'from-$bg-from'])
    expect(await sortRules(tokens.join(' '), uno)).toBe(emitted.join(' '))
  })
})
