import { VARIANT_SORT_SCALE } from '@unocss/core'
import { PseudoClassesKeys } from '@unocss/rule-utils'
import { describe, expect, it } from 'vitest'

describe('variant position', () => {
  // the order key folds a pseudo position into the variant position as `registry * scale + sort`,
  // and the pseudo position is the place of the name in `PseudoClassesKeys`
  it('leaves room in the variant position for every pseudo position', () => {
    expect(PseudoClassesKeys.length).toBeLessThan(VARIANT_SORT_SCALE)
  })
})
