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

// JSX can spell these props in kebab-case or camelCase (`enterActiveClass`), so compare
// them with the dashes removed.
const transitionClassFields = new Set(TRANSITION_CLASS_FIELDS.map(field => field.replace(/-/g, '')))

export function isTransitionClassField(name: string) {
  return transitionClassFields.has(name.toLowerCase().replace(/-/g, ''))
}

export function isJsxClassField(name: string) {
  return CLASS_FIELDS.includes(name.toLowerCase()) || isTransitionClassField(name)
}

// Vue templates only read `class`. `className` there is a component prop, not the
// class list of the element.
export function isVueClassField(name: string) {
  return name.toLowerCase() === 'class' || isTransitionClassField(name)
}
export const AST_NODES_WITH_QUOTES = ['Literal', 'VLiteral']
