import { describe, expect, it } from 'vitest'
import { stripExtractIgnored } from '../src/utils'

describe('stripExtractIgnored', () => {
  const sample = '<div class="text-red">hi</div><style scoped>.box { @apply mt-4; }</style>'

  it.each([
    'App.vue',
    'App.vue?vue&type=template',
    'App.svelte',
    'Page.astro',
    'index.html',
    'index.htm',
  ])('strips <style> blocks for %s', (id) => {
    expect(stripExtractIgnored(sample, id)).toBe('<div class="text-red">hi</div>')
  })

  it.each([
    'component.ts',
    'component.tsx',
    'component.js',
    'README.md',
    undefined,
  ])('preserves <style> blocks for non-SFC/HTML id %s', (id) => {
    expect(stripExtractIgnored(sample, id)).toBe(sample)
  })
})
