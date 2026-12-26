import type { StringifiedUtil, UnoGenerator } from '@unocss/core'
import type { Rule, Selector, SelectorList } from 'css-tree'
import type { ChildNode, Rule as PostcssRule, Root, Source } from 'postcss'
import { expandVariantGroup, notNull, regexScopePlaceholder } from '@unocss/core'
import { clone, generate, parse, walk } from 'css-tree'
import postcss from 'postcss'

type Writeable<T> = { -readonly [P in keyof T]: T[P] }

export async function parseApply(root: Root, uno: UnoGenerator, directiveName: string) {
  const promises: Promise<unknown>[] = []
  root.walkAtRules(directiveName, (rule) => {
    promises.push((async () => {
      if (!rule.parent)
        return

      const source = rule.source
      const properties = new Map<string, string>()
      const classNames = expandVariantGroup(rule.params)
        .split(/\s+/g)
        .map(className => className.trim().replace(/\\/, ''))
      const utils = (await Promise.all(
        classNames.map(i => uno.parseToken(i, '-')),
      ))
        .filter(notNull)
        .flat()
        .sort((a, b) => a[0] - b[0])
        .sort((a, b) => (a[3]
          ? uno.getParentOrder(a[3]) ?? 0
          : 0) - (b[3]
          ? uno.getParentOrder(b[3]) ?? 0
          : 0))
        .reduce((acc, item) => {
          // `@property` registrations are emitted at the root, not merged into the rule.
          if (item[4]?.layer === 'properties') {
            if (item[1])
              properties.set(item[1], item[2])
            return acc
          }

          const target = acc.find(i => i[1] === item[1] && i[3] === item[3])
          if (target)
            target[2] += item[2]
          else
            // use spread operator to prevent reassign to uno internal cache
            acc.push([...item] as Writeable<StringifiedUtil>)
          return acc
        }, [] as Writeable<StringifiedUtil>[])

      if (properties.size)
        insertProperties(rule.root(), properties, source)

      if (!utils.length)
        return

      const parentAfterNodes: ChildNode[] = []

      for (const i of utils) {
        const [, _selector, body, parent] = i
        const selector = _selector?.replace(regexScopePlaceholder, ' ') || _selector

        if (parent || (selector && selector !== '.\\-')) {
          const node = parse(rule.parent.toString(), {
            context: 'rule',
          }) as Rule
          let newSelector = generate(node.prelude)
          if (selector && selector !== '.\\-') {
            const selectorAST = parse(selector, {
              context: 'selector',
            }) as Selector

            const prelude = clone(node.prelude) as SelectorList

            prelude.children.forEach((child) => {
              const parentSelectorAst = clone(selectorAST) as Selector
              // `.\-` marks where the selector of the rule this directive applies to goes; it can
              // sit inside a pseudo class, as it does in the `:where(.\->:not(:last-child))` of
              // `space-y-*`, so replace it wherever it appears in the selector
              walk(parentSelectorAst, (node) => {
                if (node.type === 'ClassSelector' && node.name === '\\-')
                  Object.assign(node, clone(child))
              })
              Object.assign(child, parentSelectorAst)
            })
            newSelector = generate(prelude)
          }
          let css = `${newSelector}{${body}}`
          // A nested selector such as `:where(&>:not(:last-child))` (`space-y-*`) has the
          // rule itself as its parent.
          if (parent === '.\\-')
            css = `${(rule.parent as PostcssRule).selector}{${css}}`
          else if (parent)
            css = `${parent}{${css}}`

          const css_parsed = postcss.parse(css)
          css_parsed.walkDecls((declaration) => {
            declaration.source = source
          })
          parentAfterNodes.push(...css_parsed.nodes)
        }
        else {
          const css = postcss.parse(body)
          css.walkDecls((declaration) => {
            declaration.source = source
          })
          rule.parent.insertAfter(rule, css)
        }
      }
      rule.parent.after(parentAfterNodes)
      rule.remove()
    })())
  })
  await Promise.all(promises)
}

/**
 * Adds the `@property` rules the applied utilities depend on to the root, after any
 * leading `@charset`, `@import` and `@layer` statements, skipping a property the root already registers.
 * Their declarations take the `@apply` rule's source, like every other node spliced in.
 */
function insertProperties(root: Root, properties: Map<string, string>, source: Source | undefined) {
  const existing = new Set<string>()
  root.each((node) => {
    if (node.type === 'atrule' && node.name === 'property')
      existing.add(node.params.trim())
  })

  const nodes = [...properties]
    .filter(([property]) => !existing.has(property.replace(/^@property\s+/, '')))
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([property, body]) => {
      const css = postcss.parse(`${property}{${body}}`)
      css.walkDecls((declaration) => {
        declaration.source = source
      })
      return css.nodes
    })
  if (!nodes.length)
    return

  let last: ChildNode | undefined
  root.each((node) => {
    if (node.type === 'atrule' && (['charset', 'import'].includes(node.name) || (node.name === 'layer' && !node.nodes)))
      last = node
    else if (node.type !== 'comment')
      return false
  })
  if (last)
    last.after(nodes)
  else
    root.prepend(nodes)
}
