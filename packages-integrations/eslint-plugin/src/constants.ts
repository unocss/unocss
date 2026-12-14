export const CLASS_FIELDS = ['class', 'classname']

// `<Transition>` / `<TransitionGroup>` take class lists through these props, so every rule
// that reads class attributes has to look at them as well (issue #4285).
export const TRANSITION_CLASS_FIELDS = [
  'enter-from-class',
  'enter-active-class',
  'enter-to-class',
  'leave-from-class',
  'leave-active-class',
  'leave-to-class',
  'appear-from-class',
  'appear-active-class',
  'appear-to-class',
  'move-class',
]

export function isClassField(name: string) {
  const field = name.toLowerCase()
  return CLASS_FIELDS.includes(field) || TRANSITION_CLASS_FIELDS.includes(field)
}

export const AST_NODES_WITH_QUOTES = ['Literal', 'VLiteral']
