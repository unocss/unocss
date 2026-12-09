import type { IconsAPI } from '@unocss/preset-icons'
import { createGenerator } from '@unocss/core'
import presetIcons, { createCDNFetchLoader, icons, parseIconWithLoader } from '@unocss/preset-icons'
import presetIconsBrowser from '@unocss/preset-icons/browser'
import presetWind3 from '@unocss/preset-wind3'
import { describe, expect, it, vi } from 'vitest'

describe('preset-icons', async () => {
  const fixtures = [
    '<button class="i-carbon-sun dark:i-carbon-moon" />',
    '<button class="i-carbon-sun?bg dark:i-carbon-moon?bg" />',
    '<button class="i-carbon-sun?bg dark:i-carbon-moon?auto" />',
  ]

  const uno = await createGenerator({
    presets: [
      presetIcons(),
      presetWind3(),
    ],
  })

  const unoWithUnit = await createGenerator({
    presets: [
      presetIcons({
        unit: 'rem',
        scale: 2,
        collections: {
          custom: {
            'circle-with-xml-preface': `
<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="50"/></svg>
`,
          },
        },
        customizations: {
          iconCustomizer(collection, icon, props) {
            if (!(collection === 'carbon' && icon === 'sun')) {
              props.width = '1em'
              props.height = '1em'
            }
          },
        },
      }),
      presetWind3(),
    ],
  })

  it('fixtures', async () => {
    const api = uno.config.presets.find(preset => preset.name === '@unocss/preset-icons')?.api as IconsAPI
    expect((await api.parseIcon('carbon-sun'))?.collection).toBe('carbon')
    expect((await api.parseIcon('carbon:moon'))?.name).toBe('moon')
    const { css, layers } = await uno.generate(fixtures.join(' '), { preflights: false })
    expect(layers).toEqual(['icons', 'default'])
    await expect(css).toMatchFileSnapshot('./assets/output/preset-icons.css')
  })

  it('parses from the current preset options without generation', async () => {
    const uno = await createGenerator({
      presets: [presetIcons({
        extraProperties: { display: 'inline-block' },
        collections: {
          custom: {
            star: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l3 7 7 1z"/></svg>',
          },
        },
        customizations: {
          iconCustomizer(_collection, _icon, props) {
            props.height = '2em'
          },
        },
      })],
    })
    const api = uno.config.presets.find(preset => preset.name === '@unocss/preset-icons')?.api as IconsAPI
    const first = api.parseIcon('custom-star')
    expect(api.parseIcon('custom-star')).toBe(first)
    expect((await first)?.collection).toBe('custom')
    expect((await first)?.svg).toContain('display=')
    const withoutExtraProperties = await api.parseIcon('custom-star', {
      customizations: { additionalProps: {} },
    })
    expect(withoutExtraProperties?.svg).not.toContain('display=')
    expect(withoutExtraProperties?.svg).toMatch(/height=["']2em["']/)
    expect(await api.parseIcon('missing-star')).toBeUndefined()
  })

  it('icon unit fixtures', async () => {
    const { css, layers } = await unoWithUnit.generate(fixtures.join(' '), { preflights: false })
    expect(layers).toEqual(['icons', 'default'])
    await expect(css).toMatchFileSnapshot('./assets/output/preset-icons-unit.css')
  })

  it('svg prologue cleared', async () => {
    const { css, layers } = await unoWithUnit.generate('<button class="i-custom:circle-with-xml-preface" />', { preflights: false })
    expect(layers).toEqual(['icons', 'default'])
    expect(css).toContain('data:image/svg+xml;utf8,%3Csvg')
    await expect(css).toMatchFileSnapshot('./assets/output/preset-icons-unit-svg-prologue.css')
  })

  it('custom the usedProps in propsProcessor', async () => {
    const uno = await createGenerator({
      presets: [
        presetWind3(),
        presetIcons({
          processor(props, { mode }) {
            if (mode === 'bg') {
              delete props.width
              delete props.height
            }
          },
        }),
      ],
    })
    const { css } = await uno.generate(fixtures.join(' '), { preflights: false })
    await expect(css).toMatchFileSnapshot('./assets/output/preset-icons-propsProcessor.css')
  })

  it('custom without unit', async () => {
    const uno = await createGenerator({
      presets: [
        presetIcons({
          collections: {
            custom: {
              foo: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"></svg>`,
              bar: `<svg width='32' height='32' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"></svg>`,
              baz: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"></svg>`,
              qux: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"></svg>`,
            },
          },
          customizations: {
            iconCustomizer(collection, icon, props) {
              if (collection === 'custom' && icon === 'baz') {
                props.width = 'var(--icon-size)'
                props.height = 'var(--icon-size)'
              }
              if (collection === 'custom' && icon === 'qux') {
                props.width = 'auto'
                props.height = 'auto'
              }
            },
          },
        }),
      ],
    })

    const { css } = await uno.generate('i-custom:foo i-custom:bar i-custom:baz i-custom:qux')

    expect(css).toMatchInlineSnapshot(`
      "/* layer: icons */
      .i-custom\\:bar{background:url("data:image/svg+xml;utf8,%3Csvg width='32' height='32' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3C/svg%3E") no-repeat;background-size:100% 100%;background-color:transparent;width:1em;height:1em;}
      .i-custom\\:baz{background:url("data:image/svg+xml;utf8,%3Csvg width='var(--icon-size)' height='var(--icon-size)' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3C/svg%3E") no-repeat;background-size:100% 100%;background-color:transparent;width:var(--icon-size);height:var(--icon-size);}
      .i-custom\\:foo{background:url("data:image/svg+xml;utf8,%3Csvg width='1em' height='1em' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3C/svg%3E") no-repeat;background-size:100% 100%;background-color:transparent;width:1em;height:1em;}
      .i-custom\\:qux{background:url("data:image/svg+xml;utf8,%3Csvg width='auto' height='auto' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3C/svg%3E") no-repeat;background-size:100% 100%;background-color:transparent;width:auto;height:auto;}"
    `)
  })

  it('parses collections with 4 or more hyphen-separated parts', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'
    const loader = vi.fn(async (collection: string, name: string) => {
      if (collection === 'fluent-emoji-high-contrast' && name === 'avocado')
        return svg
      if (collection === 'a-b-c-d-e' && name === 'home-fill')
        return svg
    })

    // Built-in 4-part Iconify collection
    const builtInDash = await parseIconWithLoader('fluent-emoji-high-contrast-avocado', loader)
    expect(builtInDash).toEqual({
      collection: 'fluent-emoji-high-contrast',
      name: 'avocado',
      svg,
    })

    const builtInColon = await parseIconWithLoader('fluent-emoji-high-contrast:avocado', loader)
    expect(builtInColon).toEqual({
      collection: 'fluent-emoji-high-contrast',
      name: 'avocado',
      svg,
    })

    // 5-part collection via safeCollectionsNames
    const safeDash = await parseIconWithLoader('a-b-c-d-e-home-fill', loader, {}, ['a-b-c-d-e'])
    expect(safeDash).toEqual({
      collection: 'a-b-c-d-e',
      name: 'home-fill',
      svg,
    })

    // 4-part custom collection through presetIcons
    const uno = await createGenerator({
      presets: [
        presetIcons({
          collections: {
            'my-yet-other-icons': {
              star: svg,
            },
          },
        }),
      ],
    })
    const { css } = await uno.generate('i-my-yet-other-icons-star', { preflights: false })
    expect(css).toContain('.i-my-yet-other-icons-star{')
  })

  it('parses every built-in collection in both colon and dash syntax', async () => {
    expect(icons).toEqual([...new Set(icons)].sort())
    expect(icons).toContain('fluent-emoji-high-contrast')

    for (const collection of icons) {
      const loader = async (col: string, name: string) =>
        col === collection && name === 'sample-icon' ? '<svg />' : undefined

      expect(await parseIconWithLoader(`${collection}:sample-icon`, loader)).toEqual({
        collection,
        name: 'sample-icon',
        svg: '<svg />',
      })
      expect(await parseIconWithLoader(`${collection}-sample-icon`, loader)).toEqual({
        collection,
        name: 'sample-icon',
        svg: '<svg />',
      })
    }
  })

  it('skips empty icon names without invoking the loader', async () => {
    const loader = vi.fn(async () => '<svg />')

    expect(await parseIconWithLoader('carbon:', loader)).toBeUndefined()
    expect(await parseIconWithLoader('carbon-', loader)).toBeUndefined()
    expect(await parseIconWithLoader('carbon', loader)).toBeUndefined()
    expect(loader).not.toHaveBeenCalled()

    await parseIconWithLoader('heroicons-solid', loader)
    expect(loader).toHaveBeenCalledTimes(1)
    expect(loader).toHaveBeenCalledWith('heroicons', 'solid', {})
  })

  it('supports iconifyCollectionsNames, trailing-slash normalization, and error recovery in CDN loader', async () => {
    const urls: string[] = []
    let shouldFail = true

    const customFetch = vi.fn(async (url: string) => {
      urls.push(url)
      if (url.includes('@iconify-json/flaky-new-set/') && shouldFail) {
        shouldFail = false
        throw new Error('503 Service Unavailable')
      }
      if (url.includes('@iconify-json/new-extra-icon-set/')) {
        return {
          prefix: 'new-extra-icon-set',
          icons: {
            star: { body: '<path fill="currentColor" d="M0 0h24v24H0z"/>' },
          },
        }
      }
      if (url.includes('@iconify-json/flaky-new-set/')) {
        return {
          prefix: 'flaky-new-set',
          icons: {
            bolt: { body: '<path fill="currentColor" d="M1 1h22v22H1z"/>' },
          },
        }
      }
      throw new Error('404 Not Found')
    })

    // Node preset respects customFetch, iconifyCollectionsNames, and cdnBase without trailing slash
    const unoNode = await createGenerator({
      presets: [
        presetIcons({
          cdn: 'https://esm.sh',
          customFetch,
          iconifyCollectionsNames: ['new-extra-icon-set', 'flaky-new-set'],
        }),
      ],
    })

    const { css: nodeCss } = await unoNode.generate('i-new-extra-icon-set-star', { preflights: false })
    expect(nodeCss).toContain('.i-new-extra-icon-set-star{')
    expect(urls).toContain('https://esm.sh/@iconify-json/new-extra-icon-set/icons.json')

    // Browser preset also respects iconifyCollectionsNames and handles transient CDN errors cleanly
    const unoBrowser = await createGenerator({
      presets: [
        presetIconsBrowser({
          cdn: 'https://esm.sh',
          customFetch,
          iconifyCollectionsNames: ['new-extra-icon-set', 'flaky-new-set'],
        }),
      ],
    })
    const browserApi = unoBrowser.config.presets.find(p => p.name === '@unocss/preset-icons')?.api as IconsAPI

    // First call fails transiently without throwing and clears failed cache entries
    expect(await browserApi.parseIcon('flaky-new-set:bolt')).toBeUndefined()

    // Second call retries and succeeds
    const retried = await browserApi.parseIcon('flaky-new-set:bolt')
    expect(retried?.collection).toBe('flaky-new-set')
    expect(retried?.name).toBe('bolt')
    expect(retried?.svg).toContain('<svg')

    const { css: browserCss } = await unoBrowser.generate('i-flaky-new-set:bolt', { preflights: false })
    expect(browserCss).toContain('.i-flaky-new-set\\:bolt{')

    // Direct createCDNFetchLoader rejects unknown collections without fetching
    const cacheMap = new Map()
    const directLoader = createCDNFetchLoader(customFetch, 'https://esm.sh', cacheMap, ['new-extra-icon-set'])
    expect(await directLoader('unknown-set', 'star', {})).toBeUndefined()
    expect(await directLoader('new-extra-icon-set', 'star', {})).toContain('<svg')
  })
})
