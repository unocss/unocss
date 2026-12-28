import { createGenerator } from '@unocss/core'
import { describe, expect, it } from 'vitest'
import { compare } from '../src/utils/compare'

const CORPUS = [
  '.p-1',
  '.p-1.5',
  '.p-2',
  '.p-10',
  '.p-01',
  '.p-[3px]',
  '.p-[2px]',
  '.p-B',
  '.p-a',
  '.p-I',
  '.p-i',
  '.w-1\\/2',
  '.w-2',
  '.w-10',
  '.w-full',
  '.opacity-50',
  '.opacity-75',
  '.opacity-100',
  '.z-0',
  '.z-2',
  '.z-10',
  '.z-auto',
  '.bg-red-500',
  '.bg-red-500\\/25',
  '.bg-blue-500',
  '.text-xs',
  '.text-lg',
  '.text-xl',
  '.text-red-500',
  '.mt-1',
  '.mt-10',
  '.mx-1',
  '.m-1',
  '.rounded',
  '.rounded-lg',
  '.rounded-full',
  '.border',
  '.border-2',
  '.border-red-500',
  '@media (hover: hover)',
  '@media (min-width: 40rem)',
  '@media (prefers-color-scheme: dark)',
]

describe('compare', () => {
  it('sorts digit runs by value', () => {
    expect(compare('.p-2', '.p-10')).toBeLessThan(0)
    expect(compare('.p-100', '.p-2')).toBeGreaterThan(0)
    expect(compare('.opacity-50', '.opacity-100')).toBeLessThan(0)
    expect(compare('.z-2', '.z-10')).toBeLessThan(0)
    // numerically equal, `01` sorts before `1` by text — same as Tailwind
    expect(compare('.p-01', '.p-1')).toBeLessThan(0)
  })

  it('sorts escaped selectors like their unescaped candidates', () => {
    // the backslash of an escape must not become a character of its own, otherwise
    // `.w-1\/2` would rank after `.w-10` and the order would stop being transitive
    expect(compare('.w-1\\/2', '.w-2')).toBeLessThan(0)
    expect(compare('.w-2', '.w-10')).toBeLessThan(0)
    expect(compare('.w-1\\/2', '.w-10')).toBeLessThan(0)
    // a digit run inside an escaped `[` is still compared as a number
    expect(compare('.min-\\[50rem\\]\\:flex', '.min-\\[500px\\]\\:flex')).toBeLessThan(0)
  })

  it('sorts arbitrary values after literal ones', () => {
    expect(compare('.p-1', '.p-[3px]')).toBeLessThan(0)
    expect(compare('.p-[2px]', '.p-[10px]')).toBeLessThan(0)
  })

  it('sorts by code unit, not by a locale collation', () => {
    // ICU collation is case insensitive at the primary level and would say `.p-a` < `.p-B`
    expect(compare('.p-B', '.p-a')).toBeLessThan(0)
    // a Turkish host collation flips these, the code unit order does not
    expect(compare('.p-I', '.p-i')).toBeLessThan(0)
  })

  it('puts the shorter string first when one is a prefix', () => {
    expect(compare('.p-1', '.p-1:hover')).toBeLessThan(0)
    expect(compare('.p-1:hover', '.p-1')).toBeGreaterThan(0)
  })

  it('is a strict weak order over real candidates', () => {
    for (const a of CORPUS) {
      expect(compare(a, a), a).toBe(0)
      for (const b of CORPUS) {
        // zero only for identical strings, antisymmetric otherwise
        expect(compare(a, b) === 0, `${a} vs ${b}`).toBe(a === b)
        expect(Math.sign(compare(a, b)) + Math.sign(compare(b, a)), `${a} vs ${b}`).toBe(0)
      }
    }
    // transitive, so `Array#sort` cannot depend on the input order
    for (const a of CORPUS) {
      for (const b of CORPUS) {
        if (compare(a, b) > 0)
          continue
        for (const c of CORPUS) {
          if (compare(b, c) > 0)
            continue
          expect(compare(a, c), `${a} <= ${b} <= ${c}`).toBeLessThanOrEqual(0)
        }
      }
    }
  })

  it('sorts a corpus to the same order whatever the input order is', () => {
    const forward = CORPUS.slice().sort(compare)
    const reversed = CORPUS.slice().reverse().sort(compare)
    const shuffled = CORPUS.slice()
    for (let i = 0; i < shuffled.length; i += 3)
      shuffled.push(...shuffled.splice(i % shuffled.length, 1))
    expect(reversed).toEqual(forward)
    expect(shuffled.slice().sort(compare)).toEqual(forward)
  })

  it('drives the generated order', async () => {
    const uno = await createGenerator({
      presets: [],
      rules: [
        [
          /^p-(\d+)$/,
          ([, d]) => ({ padding: `${d}px` }),
        ],
        [
          /^p-\[(.+)\]$/,
          ([, d]) => ({ padding: d }),
        ],
      ],
    })

    const { css } = await uno.generate(['p-10', 'p-2', 'p-[3px]'], { preflights: false })
    expect(css.indexOf('.p-2{')).toBeGreaterThan(-1)
    expect(css.indexOf('.p-2{')).toBeLessThan(css.indexOf('.p-10{'))
    expect(css.indexOf('.p-10{')).toBeLessThan(css.indexOf('.p-\\[3px\\]{'))

    // and the order does not depend on the token order
    const { css: reversed } = await uno.generate(['p-[3px]', 'p-2', 'p-10'], { preflights: false })
    expect(reversed).toBe(css)
  })
})
