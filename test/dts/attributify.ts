import type {
  AttributifyAttributes,
  AttributifyAttributesWithNumericValues,
} from '@unocss/preset-attributify'

const defaultAttributes: AttributifyAttributes = {
  'm': '2',
  'hover:bg': 'blue',
}

const rejectedPureNumeric: AttributifyAttributes = {
  // @ts-expect-error Numeric attributify names are opt-in.
  p1: true,
}

const rejectedOpacityNumeric: AttributifyAttributes = {
  // @ts-expect-error Numeric attributify names are opt-in.
  op30: true,
}

const rejectedLengthUnit: AttributifyAttributes = {
  // @ts-expect-error Numeric length-unit names are opt-in.
  m10px: '2',
}

const numericAttributes: AttributifyAttributesWithNumericValues = {
  p1: true,
  op30: true,
  m10px: '2',
}

void defaultAttributes
void rejectedPureNumeric
void rejectedOpacityNumeric
void rejectedLengthUnit
void numericAttributes
