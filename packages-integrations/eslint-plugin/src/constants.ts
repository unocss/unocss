export const CLASS_FIELDS = ['class', 'classname']
export const AST_NODES_WITH_QUOTES = ['Literal', 'VLiteral']

export const VUE_TRANSITION_CLASS_ATTRIBUTES = [
  'enter-from-class',
  'enter-active-class',
  'enter-to-class',
  'appear-from-class',
  'appear-active-class',
  'appear-to-class',
  'leave-from-class',
  'leave-active-class',
  'leave-to-class',
  'move-class',
]

const transitionClassAttributes = new Set(
  VUE_TRANSITION_CLASS_ATTRIBUTES.flatMap(name => [name, name.replace(/-/g, '')]),
)
const vueClassAttributes = new Set(['class', ...transitionClassAttributes])
const jsxClassAttributes = new Set([...CLASS_FIELDS, ...transitionClassAttributes])

export function isVueTransitionClassAttribute(name: unknown): name is string {
  return typeof name === 'string' && transitionClassAttributes.has(name.toLowerCase())
}

export function isVueClassAttribute(name: unknown): name is string {
  return typeof name === 'string' && vueClassAttributes.has(name.toLowerCase())
}

export function isJsxClassAttribute(name: unknown): name is string {
  return typeof name === 'string' && jsxClassAttributes.has(name.toLowerCase())
}
