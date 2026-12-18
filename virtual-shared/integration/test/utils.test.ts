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

  it('does not start a block at <style> mentioned before the real one', () => {
    const sfc = [
      '<script setup lang="ts">',
      '// the corners are drawn in the <style> block below',
      'const cls = \'text-red\'',
      '</script>',
      '<template>',
      '  <!-- see <style> for the layout -->',
      '  <div :class="cls" class="rounded-l-full" />',
      '</template>',
      '<style scoped>',
      '.box { @apply mt-4; }',
      '</style>',
    ].join('\n')
    const result = stripExtractIgnored(sfc, 'App.vue')
    expect(result).toContain('text-red')
    expect(result).toContain('rounded-l-full')
    expect(result).not.toContain('@apply')
  })

  it('strips every block, including one that shares a line with other markup', () => {
    const html = '<html><head><style>.a { @apply mt-4; }</style></head><body class="text-red"><style>.b { @apply ml-6; }</style></body></html>'
    expect(stripExtractIgnored(html, 'index.html')).toBe('<html><head></head><body class="text-red"></body></html>')
  })

  it('keeps a self-closing <style src> out of the match', () => {
    const sfc = '<style src="./a.css" />\n<template><div class="text-red" /></template>\n<style>.b { @apply ml-6; }</style>'
    expect(stripExtractIgnored(sfc, 'App.vue')).toBe('<style src="./a.css" />\n<template><div class="text-red" /></template>\n')
  })
})
