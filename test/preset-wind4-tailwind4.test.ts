import { escapeSelector } from '@unocss/core'
import { describe, expect, it } from 'vitest'
import { utilityContracts } from './assets/wind4-tailwind4-utilities'
import { variantContracts, variantGaps } from './assets/wind4-tailwind4-variants'

import { declarationPaths, declarations, generate } from './utils/wind4-tailwind4'

const groupHoverContract: [string, RegExp] = ['group-hover:flex', /^(?:\.group:hover &|@media \(hover: hover\) &:is\(:where\(\.group\):hover \*\))$/]

function assertVariantCondition(root: Awaited<ReturnType<typeof generate>>['wind'], candidate: string, condition: RegExp) {
  const paths = declarationPaths(root, 'display', 'flex')
  expect(paths).toHaveLength(1)
  const selector = `.${escapeSelector(candidate)}`
  expect(paths[0]).toContain(selector)
  expect(paths[0].replaceAll(selector, '&')).toMatch(condition)
}

describe('wind4 / Tailwind 4.3.3 capability contracts', () => {
  describe.each([
    [
      'group-[.ready]:flex',
      ['&', '.ready &', '.group.ready&'],
    ],
    [
      'peer-[.ready]:flex',
      ['.ready ~ &', '& ~ .peer.ready', '&.ready ~ .unrelated'],
    ],
    [
      'in-focus:flex',
      ['&:focus'],
    ],
    [
      'group-hover:flex',
      ['.group:hover&'],
    ],
  ])('%s relationship assertion', (candidate, replacements) => {
    it.each(['tailwind', 'wind'] as const)('%s rejects incorrect relationships', async (engine) => {
      const contract = [...variantContracts, groupHoverContract].find(([token]) => token === candidate)
      if (!contract)
        throw new Error(`Missing variant contract: ${candidate}`)
      const output = await generate(candidate)
      assertVariantCondition(output[engine], candidate, contract[1])
      const selector = `.${escapeSelector(candidate)}`
      for (const replacement of replacements) {
        const mutated = output[engine].clone()
        mutated.walkRules((rule) => {
          if (rule.selector.includes(selector)) {
            rule.removeAll()
            rule.append({ prop: 'display', value: 'flex' })
            rule.selector = replacement.replaceAll('&', selector)
          }
        })
        expect(() => assertVariantCondition(mutated, candidate, contract[1]), replacement).toThrow()
      }
    })
  })
  describe.each([
    ...utilityContracts,
    ['layout', 'block', 'display', 'block'],
    [
      'layout',
      'isolate',
      'isolation',
      'isolate',
    ],
    [
      'layout',
      'overflow-clip',
      'overflow',
      'clip',
    ],
    [
      'layout',
      'object-cover',
      'object-fit',
      'cover',
    ],
    [
      'layout',
      'break-inside-avoid',
      'break-inside',
      'avoid',
    ],
    [
      'position',
      'sticky',
      'position',
      'sticky',
    ],
    ['position', 'z-[17]', 'z-index', '17'],
    [
      'position',
      'top-[13px]',
      'top',
      '13px',
    ],
    [
      'flex',
      'flex-col',
      'flex-direction',
      'column',
    ],
    [
      'flex',
      'flex-wrap',
      'flex-wrap',
      'wrap',
    ],
    ['flex', 'grow', 'flex-grow', '1'],
    [
      'flex',
      'items-center',
      'align-items',
      'center',
    ],
    [
      'flex',
      'justify-between',
      'justify-content',
      'space-between',
    ],
    ['flex', 'flex-0', 'flex', '0'],
    ['flex', 'flex-2', 'flex', '2'],
    ['flex', 'flex-12', 'flex', '12'],
    ['flex', 'flex-13', 'flex', '13'],
    ['grid', 'grid', 'display', 'grid'],
    [
      'grid',
      'grid-flow-col',
      'grid-auto-flow',
      'column',
    ],
    [
      'grid',
      'grid-cols-[200px_1fr]',
      'grid-template-columns',
      '200px 1fr',
    ],
    [
      'grid',
      'col-span-2',
      'grid-column',
      /^span 2\s*\/\s*span 2$/,
    ],
    [
      'spacing',
      'p-[13px]',
      'padding',
      '13px',
    ],
    [
      'spacing',
      'ms-[13px]',
      'margin-inline-start',
      '13px',
    ],
    ['spacing', 'gap-[13px]', 'gap', '13px'],
    ['size', 'w-[37px]', 'width', '37px'],
    [
      'size',
      'min-h-dvh',
      'min-height',
      '100dvh',
    ],
    [
      'size',
      'max-w-none',
      'max-width',
      'none',
    ],
    ['size', 'h-lh', 'height', '1lh'],
    [
      'size',
      'min-h-lh',
      'min-height',
      '1lh',
    ],
    [
      'size',
      'max-h-lh',
      'max-height',
      '1lh',
    ],
    [
      'size',
      'block-lh',
      'block-size',
      '1lh',
    ],
    [
      'size',
      'min-block-lh',
      'min-block-size',
      '1lh',
    ],
    [
      'size',
      'max-block-lh',
      'max-block-size',
      '1lh',
    ],
    [
      'typography',
      'text-center',
      'text-align',
      'center',
    ],
    [
      'typography',
      'italic',
      'font-style',
      'italic',
    ],
    [
      'typography',
      'uppercase',
      'text-transform',
      'uppercase',
    ],
    [
      'typography',
      'underline',
      'text-decoration-line',
      'underline',
    ],
    [
      'typography',
      'whitespace-pre-wrap',
      'white-space',
      'pre-wrap',
    ],
    [
      'typography',
      'text-[length:19px]',
      'font-size',
      '19px',
    ],
    [
      'typography',
      'font-stretch-50%',
      'font-stretch',
      '50%',
    ],
    [
      'typography',
      'font-stretch-125%',
      'font-stretch',
      '125%',
    ],
    [
      'typography',
      'font-stretch-200%',
      'font-stretch',
      '200%',
    ],
    [
      'background',
      'bg-fixed',
      'background-attachment',
      'fixed',
    ],
    [
      'background',
      'bg-cover',
      'background-size',
      'cover',
    ],
    [
      'background',
      'bg-clip-text',
      'background-clip',
      'text',
    ],
    [
      'border',
      'rounded-[7px]',
      'border-radius',
      '7px',
    ],
    [
      'border',
      'border-collapse',
      'border-collapse',
      'collapse',
    ],
    [
      'table',
      'table-fixed',
      'table-layout',
      'fixed',
    ],
    [
      'effects',
      'opacity-[0.37]',
      'opacity',
      '0.37',
    ],
    [
      'effects',
      'mix-blend-multiply',
      'mix-blend-mode',
      'multiply',
    ],
    [
      'effects',
      'bg-blend-screen',
      'background-blend-mode',
      'screen',
    ],
    [
      'transform',
      'backface-hidden',
      'backface-visibility',
      'hidden',
    ],
    [
      'transform',
      'transform-3d',
      'transform-style',
      'preserve-3d',
    ],
    [
      'transition',
      'duration-[250ms]',
      'transition-duration',
      '250ms',
    ],
    [
      'animation',
      'animate-none',
      'animation',
      'none',
    ],
    [
      'interaction',
      'cursor-pointer',
      'cursor',
      'pointer',
    ],
    [
      'interaction',
      'pointer-events-none',
      'pointer-events',
      'none',
    ],
    [
      'interaction',
      'resize-x',
      'resize',
      'horizontal',
    ],
    [
      'scroll',
      'scroll-smooth',
      'scroll-behavior',
      'smooth',
    ],
    [
      'scroll',
      'scroll-m-[13px]',
      'scroll-margin',
      '13px',
    ],
    [
      'svg',
      'fill-current',
      'fill',
      /^currentcolor$/i,
    ],
    [
      'svg',
      'stroke-[3]',
      'stroke-width',
      '3',
    ],
    [
      'arbitrary property',
      '[--custom:13px]',
      '--custom',
      '13px',
    ],
    [
      'variable shorthand',
      'w-(--custom)',
      'width',
      'var(--custom)',
    ],
    [
      'variable shorthand',
      'text-(length:--custom)',
      'font-size',
      'var(--custom)',
    ],
    [
      'variable shorthand',
      'text-(color:--custom)',
      'color',
      'var(--custom)',
    ],
    [
      'variable shorthand',
      'border-(length:--custom)',
      'border-width',
      'var(--custom)',
    ],
    [
      'variable shorthand',
      'bg-(image:--custom)',
      'background-image',
      'var(--custom)',
    ],
    [
      'variable shorthand',
      'bg-(length:--custom)',
      'background-size',
      'var(--custom)',
    ],
  ])('%s: %s', (_family, candidate, property, value) => {
    for (const engine of ['tailwind', 'wind'] as const) {
      it(`${engine}: declaration contract`, async () => {
        const output = await generate(candidate)
        const actual = declarations(output[engine], candidate)[property]
        if (typeof value === 'string')
          expect(actual).toBe(value)
        else
          expect(actual).toMatch(value)
      })
    }
  })

  describe.each([
    '-flex-2',
    'font-stretch-49%',
    'font-stretch-201%',
    'font-stretch-50.5%',
    'font-stretch-60',
  ])('rejected utility: %s', (candidate) => {
    it.each(['tailwind', 'wind'] as const)('%s emits no declarations', async (engine) => {
      const output = await generate(candidate)
      expect(declarations(output[engine], candidate)).toEqual({})
    })
  })

  describe.each([
    '@[var(--w)]:flex',
    '@[calc(var(--w)*2)]:flex',
  ])('rejected variant: %s', (candidate) => {
    it.each(['tailwind', 'wind'] as const)('%s emits no rule', async (engine) => {
      const output = await generate(candidate)
      expect(declarationPaths(output[engine], 'display', 'flex')).toEqual([])
    })
  })

  describe.each([
    ...variantContracts,
    ['focus:flex', /:focus/],
    ['focus-visible:flex', /:focus-visible/],
    ['disabled:flex', /:disabled/],
    ['first:flex', /:first-child/],
    ['has-[input]:flex', /:has\((?:input|:is\(input\))\)/],
    ['aria-checked:flex', /\[aria-checked=["']?true["']?\]/],
    ['data-[state=open]:flex', /\[data-state=["']?open["']?\]/],
    ['data-active:flex', /^&\[data-active\]$/],
    groupHoverContract,
    ['peer-checked:flex', /\.peer.*:checked.*~/],
    ['[&>span]:flex', />\s*span/],
    ['motion-reduce:flex', /@media.*prefers-reduced-motion:\s*reduce/],
    ['print:flex', /@media print/],
    ['md:pointer-coarse:flex', /^@media \((?:width >= 48rem|min-width: 48rem)\) @media \(pointer: coarse\) &$/],
    ['pointer-fine:hover:flex', /^@media \(pointer: fine\) (?:@media \(hover: hover\) )?&:hover$/],
    ['supports-[display:grid]:flex', /@supports.*display:\s*grid/],
    ['starting:flex', /@starting-style/],
  ])('variant condition: %s', (candidate, condition) => {
    for (const engine of ['tailwind', 'wind'] as const) {
      const reason = engine === 'wind'
        ? variantGaps[candidate]
        : undefined
      it.skipIf(Boolean(reason))(`${engine}: ${reason ?? 'selector and condition contract'}`, async () => {
        const output = await generate(candidate)
        assertVariantCondition(output[engine], candidate, condition)
      })
    }
  })
})
