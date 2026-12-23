/// <reference types="vitest/globals" />

import presetWind3 from '@unocss/preset-wind3'
import initUnocssRuntime from '@unocss/runtime'

describe('runtime dom manipulation', async () => {
  afterEach(() => {
    window.document.documentElement.innerHTML = ''
  })

  async function initRuntime(options?: any) {
    await initUnocssRuntime({
      defaults: {
        presets: [
          presetWind3(),
        ],
        ...options,
      },
      ready() {
        return false
      },
    })

    return window.__unocss_runtime
  }

  async function flushObserver() {
    await new Promise(resolve => setTimeout(resolve, 50))
  }

  it('runtime generates multiple styles', async () => {
    const runtime = await initRuntime()

    await runtime?.extract('container mt0')
    const result = await runtime?.update()
    const layers = [
      ...(result?.getStyleElements().keys() ?? []),
    ]

    layers.forEach((layer) => {
      const expected = `/* layer: ${layer} */`
      expect(result?.css).toContain(expected)

      const style = result?.getStyleElement(layer)
      expect(style?.tagName).equals('STYLE')
      expect(style?.innerHTML).toContain(expected)
    })
  })

  it('runtime writes only changed style layers', async () => {
    const runtime = await initRuntime()

    await runtime?.extract('ring-red')
    const result = await runtime?.update()
    const preflights = result?.getStyleElement('preflights')
    const defaultStyle = result?.getStyleElement('default')

    const setPreflights = vi.spyOn(preflights!, 'textContent', 'set')
    const setDefault = vi.spyOn(defaultStyle!, 'textContent', 'set')
    try {
      await runtime?.update()
      expect(setDefault).not.toHaveBeenCalled()

      await runtime?.extract('m-1')
      expect(setPreflights).not.toHaveBeenCalled()
      expect(setDefault).toHaveBeenCalledTimes(1)
      expect(defaultStyle?.textContent).toContain('.m-1{margin:0.25rem;}')
    }
    finally {
      setPreflights.mockRestore()
      setDefault.mockRestore()
    }
  })

  it('runtime can retrieve styles ordered by layer', async () => {
    const runtime = await initRuntime({
      layers: {
        pre: -10,
        default: 10,
        ammend: 20,
        preflights: 100,
      },
    })

    await runtime?.extract('uno-layer-pre:pt-0 uno-layer-[ammend]:pb-0 p-0')
    const result = await runtime?.update()

    const layers = [
      ...(result?.getStyleElements().keys() ?? []),
    ]
    expect(layers).toMatchObject([
      'pre',
      'default',
      'ammend',
      'preflights',
    ])
  })

  it('runtime styles is placed in order', async () => {
    const runtime = await initRuntime()

    await runtime?.extract('ring-red')
    const result = await runtime?.update()

    const doc = window.document
    expect(doc.documentElement.firstElementChild).toEqual(result?.getStyleElement('preflights'))
    expect(doc.documentElement.firstElementChild?.nextElementSibling).toEqual(result?.getStyleElement('default'))
    expect(doc.documentElement.firstElementChild?.nextElementSibling?.nextElementSibling).toEqual(doc.head)
  })

  it('runtime extracts arbitrary variants from elements added after init', async () => {
    const runtime = await initRuntime()
    const doc = window.document

    runtime?.toggleObserver(false)
    await flushObserver()

    // `outerHTML` serialises `&` in an attribute value as `&amp;`, so an
    // arbitrary variant only survives extraction once the entity is decoded.
    const el = doc.createElement('div')
    el.setAttribute('class', 'm-1 [&_th]:sticky [&_td]:block')
    doc.body.appendChild(el)
    expect(el.outerHTML).toContain('[&amp;_th]:sticky [&amp;_td]:block')
    await flushObserver()

    const result = await runtime?.update()
    expect(result?.css).toContain('.m-1{margin:0.25rem;}')
    expect(result?.css).toContain('.\\[\\&_th\\]\\:sticky th{position:sticky;}')
    expect(result?.css).toContain('.\\[\\&_td\\]\\:block td{display:block;}')
  })

  it('runtime extracts arbitrary variants from attribute mutations', async () => {
    const runtime = await initRuntime()
    const doc = window.document

    runtime?.toggleObserver(false)
    await flushObserver()

    const el = doc.createElement('div')
    doc.body.appendChild(el)
    await flushObserver()

    el.setAttribute('class', '[&_tr]:hidden')
    await flushObserver()

    const result = await runtime?.update()
    expect(result?.css).toContain('.\\[\\&_tr\\]\\:hidden tr{display:none;}')
  })

  it('runtime extracts a late element exactly like one present on the first scan', async () => {
    const doc = window.document
    const className = 'm-1 [&_th]:sticky before:content-[\'&\']'

    const early = doc.createElement('div')
    early.setAttribute('class', className)
    doc.body.appendChild(early)
    const first = await initRuntime()
    await first?.extractAll()
    const cssOnFirstScan = (await first?.update())?.css
    early.remove()

    const second = await initRuntime()
    second?.toggleObserver(false)
    await flushObserver()
    const late = doc.createElement('div')
    late.setAttribute('class', className)
    doc.body.appendChild(late)
    await flushObserver()
    const cssForLateElement = (await second?.update())?.css

    expect(cssOnFirstScan).toContain('.\\[\\&_th\\]\\:sticky th{position:sticky;}')
    expect(cssForLateElement).toBe(cssOnFirstScan)
  })

  it('runtime updates the styles when tokens are extracted as an array', async () => {
    const runtime = await initRuntime()

    await runtime?.extract(['m-1'])

    const style = document.querySelector('style[data-unocss-runtime-layer="default"]')
    expect(style?.textContent).toContain('.m-1{margin:0.25rem;}')

    const generate = vi.spyOn(runtime!.uno, 'generate')
    await runtime?.extract(['m-1'])
    expect(generate).not.toHaveBeenCalled()
  })

  it('runtime skips regenerating when only known tokens are extracted again', async () => {
    const runtime = await initRuntime()

    await runtime?.extract('m-1 my-custom-class')
    await runtime?.update()

    const generate = vi.spyOn(runtime!.uno, 'generate')
    await runtime?.extract('m-1 my-custom-class')

    expect(generate).not.toHaveBeenCalled()
  })

  it('runtime picks up unmatched tokens after config change', async () => {
    const runtime = await initRuntime()

    await runtime?.extract('late-rule')
    expect((await runtime?.update())?.css).not.toContain('.late-rule')

    await runtime!.uno.setConfig({
      rules: [
        [
          'late-rule',
          { color: 'red' },
        ],
      ],
    })

    await runtime?.extract('late-rule')
    expect((await runtime?.update())?.css).toContain('.late-rule{color:red;}')
  })

  it.each(['init', 'global'])('runtime sets the %s nonce before inserting every style layer', async (source) => {
    const nonce = 'test-nonce'
    const root = document.documentElement
    const insertBefore = root.insertBefore.bind(root)
    const insertions: [string | null, string][] = []
    const insert = vi.spyOn(root, 'insertBefore').mockImplementation((node, reference) => {
      if (node instanceof HTMLStyleElement) {
        insertions.push([
          node.getAttribute('data-unocss-runtime-layer'),
          node.nonce,
        ])
      }
      return insertBefore(node, reference)
    })

    try {
      if (source === 'global') {
        window.__unocss = {
          runtime: { nonce },
        }
      }

      await initUnocssRuntime({
        ...(source === 'init'
          ? { nonce }
          : {}),
        defaults: {
          presets: [
            presetWind3(),
          ],
        },
        inject: style => root.insertBefore(style, root.firstChild),
        ready: () => false,
      })

      await window.__unocss_runtime!.extract('ring-red')
      expect(insertions).toEqual([
        ['preflights', nonce],
        ['default', nonce],
      ])
    }
    finally {
      insert.mockRestore()
      delete window.__unocss
    }
  })
})
