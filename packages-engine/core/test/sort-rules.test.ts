import { createGenerator, expandVariantGroup, sortRules } from '@unocss/core'
import presetWind3 from '@unocss/preset-wind3'
import presetWind4 from '@unocss/preset-wind4'
import { describe, expect, it } from 'vitest'

describe('sort rules', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
  })

  async function sort(tokens: string) {
    return await sortRules(tokens, uno)
  }

  it('basic', async () => {
    expect(await sort('pt-2 p-4 foo'))
      .toMatchInlineSnapshot('"foo p-4 pt-2"')
    expect(await sort('hover:focus:p1 hover:mt1 hover:m2 pt-2 p-4'))
      .toMatchInlineSnapshot(`"hover:m2 hover:mt1 p-4 hover:focus:p1 pt-2"`)
    expect(await sort('hover:opacity-75 opacity-50 hover:scale-150 scale-125'))
      .toMatchInlineSnapshot(`"scale-125 hover:scale-150 opacity-50 hover:opacity-75"`)
    expect(await sort('lg:grid-cols-4 grid sm:grid-cols-3 grid-cols-2'))
      .toMatchInlineSnapshot(`"grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"`)
    expect(await sort('items-center py1 bg-gray:20 pl3 pr2 rounded-full text-xs op50 hover:op100'))
      .toMatchInlineSnapshot(`"items-center rounded-full bg-gray:20 py1 pl3 pr2 text-xs op50 hover:op100"`)
  })

  it('variant group', async () => {
    expect(await sort('hover:pt-2 hover:p-4 foo'))
      .toMatchInlineSnapshot('"foo hover:p-4 hover:pt-2"')
    expect(await sort('hover:(pt-2 p-4) hover:text-red hover:focus:(m1 mx2) foo'))
      .toMatchInlineSnapshot('"foo hover:focus:(m1 mx2) hover:(p-4 pt-2 text-red)"')
  })

  it.each([
    ['content-[\'a_b\']', 'hover:(p-2 content-[\'a_b\'])', 'hover:p-2 hover:content-[\'a_b\']'],
    ['grid-cols-[1fr_2fr]', 'hover:(grid-cols-[1fr_2fr] p-2)', 'hover:grid-cols-[1fr_2fr] hover:p-2'],
  ])('preserves spaces in %s', async (utility, grouped, expanded) => {
    expect(await sort(`hover:(p-2 ${utility})`)).toBe(grouped)
    expect(await sort(`hover:p-2 hover:${utility}`)).toBe(expanded)
  })

  it('should not add extra space', async () => {
    expect(await sort('none-uno-class mr-1 ml-1'))
      .toMatchInlineSnapshot('"none-uno-class ml-1 mr-1"')
    expect(await sort(' none-uno-class mr-1 ml-1 '))
      .toMatchInlineSnapshot('"none-uno-class ml-1 mr-1"')
  })

  it('nested arbitrary value group before a sibling group', async () => {
    // The sorted output is fed back into the source by the eslint autofixer,
    // so an expansion that drops or reorders fragments rewrites valid markup
    // into broken classes (issue: #4791).
    expect(await sort('[&_p]:(text-(16px #9f4021) lh-18px mt-15px) [&_img]:(w-full h-auto)'))
      .toMatchInlineSnapshot(`"[&_p]:(mt-15px text-16px text-#9f4021 lh-18px) [&_img]:(h-auto w-full)"`)
  })
})

describe('sort rules with presetWind4', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind4(),
    ],
  })

  // The sorted output replaces the source class list, so it must produce the same CSS
  // once variant groups are expanded the way transformerVariantGroup does with presetWind4.
  async function css(tokens: string) {
    const expanded = expandVariantGroup(tokens, undefined, undefined, { cssVarShorthand: true })
    return (await uno.generate(expanded, { preflights: false })).css
  }

  it.each([
    ['bg-(--primary)', 'bg-(--primary)'],
    ['p-4 bg-(--primary)', 'bg-(--primary) p-4'],
    ['bg-(red-500) bg-(--primary)', 'bg-(--primary) bg-(red-500)'],
    ['hover:(p-4 bg-(--primary)) m-2', 'm-2 hover:(bg-(--primary) p-4)'],
  ])('keeps css variable shorthand in %s', async (input, sorted) => {
    const output = await sortRules(input, uno)
    expect(output).toBe(sorted)
    expect(await css(output)).toBe(await css(input))
  })
})
