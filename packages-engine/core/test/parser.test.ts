import { createGenerator } from '@unocss/core'
import presetWind3 from '@unocss/preset-wind3'
import { expect, it } from 'vitest'

it('split string with custom separator', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    separators: ['__'],
  })

  const { css } = await uno.generate('backdrop__shadow-green', { preflights: false })
  expect(css).toMatchSnapshot()
})

it('unable to generate token variant with explicit separator without dash', async () => {
  const uno = await createGenerator({
    presets: [
      presetWind3(),
    ],
    separators: '-',
  })

  const { css } = await uno.generate('backdrop-shadow-green', { preflights: false })
  expect(css).eql('')
})

it('matches variants that do not use the configured separators', async () => {
  const colon = await createGenerator({ presets: [presetWind3()], separators: [':'] })
  const { css: colonCss } = await colon.generate('space-x-4 divide-y', { preflights: false })
  expect(colonCss).toContain('.space-x-4>:not([hidden])~:not([hidden]){')
  expect(colonCss).toContain('.divide-y>:not([hidden])~:not([hidden]){')

  const underscore = await createGenerator({ presets: [presetWind3()], separators: ['__'] })
  const { css: underscoreCss } = await underscore.generate('starting:opacity-0 min-[600px]:flex', { preflights: false })
  expect(underscoreCss).toContain('@starting-style{')
  expect(underscoreCss).toContain('@media (min-width: 600px){')
})
