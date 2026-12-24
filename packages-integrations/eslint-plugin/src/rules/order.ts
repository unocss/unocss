import type { TSESTree } from '@typescript-eslint/utils'
import type { RuleListener } from '@typescript-eslint/utils/ts-eslint'
import type { SvelteAttribute, SvelteLiteral, SvelteMustacheTag } from 'svelte-eslint-parser/lib/ast/html'
import { AST_TOKEN_TYPES } from '@typescript-eslint/types'
import { AST_NODES_WITH_QUOTES, isJsxClassField, isVueClassField } from '../constants'
import { createRule, syncAction } from './_'

export default createRule({
  name: 'order',
  meta: {
    type: 'layout',
    fixable: 'code',
    docs: {
      description: 'Order of UnoCSS utilities in class and attributify attributes',
    },
    messages: {
      'invalid-order': 'UnoCSS utilities are not ordered',
    },
    schema: [
      {
        type: 'object',
        properties: {
          sortByLine: {
            type: 'boolean',
          },
          unoFunctions: {
            type: 'array',
            items: { type: 'string' },
          },
          unoVariables: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [
      {
        sortByLine: false,
        unoFunctions: ['clsx', 'classnames'],
        unoVariables: ['^cls', 'classNames?$'], // for example `clsButton = ''` or `buttonClassNames = {}`
      },
    ],
  },
  create(context) {
    let {
      sortByLine = false,
      unoFunctions = ['clsx', 'classnames'],
      unoVariables = ['^cls', 'classNames?$'],
    } = context.options[0] || {}
    let attributifyPrefix: string | undefined

    unoFunctions = unoFunctions.map(name => name.toLowerCase())
    function isUnoFunction(name: string) {
      return unoFunctions.includes(name.toLowerCase())
    }

    const unoVariablesRegexes = unoVariables.map(regex => new RegExp(regex, 'i'))
    function isUnoVariable(name: string) {
      return unoVariablesRegexes.some(reg => reg.test(name))
    }

    function unwrapTsExpression(node: TSESTree.Expression): TSESTree.Expression {
      let current = node
      while (current.type === 'TSAsExpression' || current.type === 'TSSatisfiesExpression')
        current = current.expression
      return current
    }

    function isMultiline(input: string) {
      return sortByLine && /[\r\n]/.test(input)
    }

    function sort(input: string, attribute?: string) {
      const configPath = context.settings.unocss?.configPath
      const sortLine = (line: string) => attribute
        ? syncAction(configPath, 'sort-attributify', attribute, line, context.filename)
        : syncAction(configPath, 'sort', line, context.filename).trim()

      if (!isMultiline(input))
        return sortLine(input)

      const lines = input.split(/(\r\n?|\n)/)
      for (let i = 0; i < lines.length; i += 2) {
        const content = lines[i].trim()
        if (!content)
          continue
        // Sorting fragments of a variant group or arbitrary value can change its meaning.
        if (content.split('(').length !== content.split(')').length || content.split('[').length !== content.split(']').length)
          return
        const sorted = sortLine(content)
        if (sorted == null)
          return
        lines[i] = lines[i].replace(content, () => sorted)
      }
      return lines.join('')
    }

    function checkLiteral(node: TSESTree.Literal | SvelteLiteral, addSpace?: 'before' | 'after' | undefined) {
      if (typeof node.value !== 'string' || !node.value.trim())
        return
      const input = node.value
      // A cooked JS string can contain an escaped newline that must not become a literal one.
      if (isMultiline(input) && node.loc.start.line === node.loc.end.line)
        return
      let sorted = sort(input)
      if (sorted == null)
        return

      if (addSpace === 'before' && !/^\s/.test(sorted))
        sorted = ` ${sorted}`
      else if (addSpace === 'after' && !/\s$/.test(sorted))
        sorted += ' '

      if (sorted !== input) {
        const nodeOrToken: TSESTree.Token | TSESTree.Node = node.type === 'SvelteLiteral'
          ? {
              type: AST_TOKEN_TYPES.String,
              value: node.value,
              loc: node.loc,
              range: node.range,
            }
          : node

        context.report({
          node: nodeOrToken,
          loc: node.loc,
          messageId: 'invalid-order',
          fix(fixer) {
            if (AST_NODES_WITH_QUOTES.includes(node.type))
              return fixer.replaceTextRange([node.range[0] + 1, node.range[1] - 1], sorted)
            else
              return fixer.replaceText(nodeOrToken, sorted)
          },
        })
      }
    }

    function checkAttributifyLiteral(node: TSESTree.Literal | SvelteLiteral, name: string) {
      if (typeof node.value !== 'string' || !node.value.trim())
        return
      const input = node.value
      const sorted = sort(input, name)

      if (sorted == null || sorted === input)
        return

      const nodeOrToken: TSESTree.Token | TSESTree.Node = node.type === 'SvelteLiteral'
        ? {
            type: AST_TOKEN_TYPES.String,
            value: node.value,
            loc: node.loc,
            range: node.range,
          }
        : node

      context.report({
        node: nodeOrToken,
        loc: node.loc,
        messageId: 'invalid-order',
        fix(fixer) {
          if (AST_NODES_WITH_QUOTES.includes(node.type))
            return fixer.replaceTextRange([node.range[0] + 1, node.range[1] - 1], sorted)
          else
            return fixer.replaceText(nodeOrToken, sorted)
        },
      })
    }

    function checkTemplateElement(quasi: TSESTree.TemplateElement) {
      const input = quasi.value.raw
      if (!input)
        return

      const getRange = () => {
        const text = context.sourceCode.getText(quasi)
        const raw = quasi.value.raw
        if (!text.includes(raw))
          return
        const rawStart = text.indexOf(raw)
        const start = quasi.range[0] + rawStart
        const end = quasi.range[0] + rawStart + raw.length
        if (start < quasi.range[0] || end > quasi.range[1])
          return
        return [start, end] as const
      }
      const realRange = getRange()
      if (!realRange)
        return

      let sorted = sort(input)
      if (sorted == null)
        return
      if (!isMultiline(input)) {
        if (/^\s/.test(input))
          sorted = ` ${sorted}`
        if (/\s$/.test(input))
          sorted += ' '
      }

      if (sorted !== input) {
        context.report({
          node: quasi,
          loc: quasi.loc,
          messageId: 'invalid-order',
          fix(fixer) {
            const realRange = getRange()
            if (!realRange)
              return null
            return fixer.replaceTextRange(realRange, sorted)
          },
        })
      }
    }

    // check if `checkPossibleLiteral` will handle this `node` ?
    function isPossibleLiteral(node: TSESTree.Node) {
      return node.type === 'Literal' || node.type === 'TemplateLiteral' || node.type === 'TaggedTemplateExpression'
    }
    function checkPossibleLiteral(...nodes: TSESTree.Expression[]) {
      nodes.forEach((node) => {
        if (!isPossibleLiteral(node))
          return

        if (node.type === 'Literal' && typeof node.value === 'string') {
          return checkLiteral(node)
        }

        // `some-class more-class`
        const isSimpleTemplateLiteral = (node: TSESTree.TemplateLiteral) => {
          return node.expressions.length === 0 && node.quasis.length === 1
        }
        if (node.type === 'TemplateLiteral' && isSimpleTemplateLiteral(node)) {
          return checkTemplateElement(node.quasis[0])
        }

        // String.raw`some-class more-class`
        const isStringRaw = (tag: TSESTree.Expression) => {
          return tag.type === 'MemberExpression'
            && tag.object.type === 'Identifier' && tag.object.name === 'String'
            && tag.property.type === 'Identifier' && tag.property.name === 'raw'
        }
        if (node.type === 'TaggedTemplateExpression' && isStringRaw(node.tag) && isSimpleTemplateLiteral(node.quasi)) {
          return checkTemplateElement(node.quasi.quasis[0])
        }

        // TemplateLiteral with interpolations
        if (node.type === 'TemplateLiteral' && node.expressions.length > 0 && node.quasis.length > 0) {
          return void node.quasis.forEach((quasi) => {
            checkTemplateElement(quasi)
          })
        }
      })
    }

    function checkFunctionReturn(fn: TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression): void {
      if (fn.body.type !== 'BlockStatement') {
        checkClassValue(fn.body)
        return
      }

      for (const statement of fn.body.body) {
        if (statement.type === 'ReturnStatement' && statement.argument)
          checkClassValue(statement.argument)
      }
    }

    function checkClassValue(node: TSESTree.Node, checkObjectKeys = false): void {
      if (node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression') {
        checkClassValue(node.expression, checkObjectKeys)
        return
      }

      if (isPossibleLiteral(node)) {
        checkPossibleLiteral(node as TSESTree.Expression)
        return
      }

      if (node.type === 'ObjectExpression') {
        handleObjectExpression(node, checkObjectKeys)
        return
      }

      if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
        checkFunctionReturn(node)
      }
    }

    function handleObjectExpression(node: TSESTree.ObjectExpression, checkKeys = false): void {
      node.properties.forEach((p) => {
        if (p.type !== 'Property')
          return

        checkClassValue(p.value, checkKeys)
      })

      if (checkKeys) {
        const keys = node.properties.filter(p => p.type === 'Property').map(p => p.key)
        checkPossibleLiteral(...keys)
      }
    }

    function visitCallArguments(node: TSESTree.CallExpression, checkObjectKeys = false) {
      node.arguments.forEach((arg) => {
        if (arg.type === 'SpreadElement')
          return

        if (isPossibleLiteral(arg)) {
          return checkPossibleLiteral(arg)
        }

        // true ? 'block' : 'none',
        if (arg.type === 'ConditionalExpression') {
          return checkPossibleLiteral(arg.consequent, arg.alternate)
        }

        // true && 'block',
        if (arg.type === 'LogicalExpression') {
          return checkPossibleLiteral(arg.left, arg.right)
        }

        if (arg.type === 'ObjectExpression') {
          return handleObjectExpression(arg, checkObjectKeys)
        }

        if (arg.type === 'ArrayExpression') {
          return arg.elements.forEach((element) => {
            if (element && isPossibleLiteral(element)) {
              return checkPossibleLiteral(element)
            }
          })
        }
      })
    }

    const scriptVisitor: RuleListener = {
      JSXAttribute(node) {
        if (typeof node.name.name === 'string' && isJsxClassField(node.name.name) && node.value) {
          if (isPossibleLiteral(node.value))
            return checkPossibleLiteral(node.value)
          else if (node.value.type === 'JSXExpressionContainer' && isPossibleLiteral(node.value.expression))
            return checkPossibleLiteral(node.value.expression)
        }
      },
      SvelteAttribute(node: SvelteAttribute) {
        if (node.key.name === 'class') {
          if (!node.value.length)
            return

          function checkExpressionRecursively(expression: SvelteMustacheTag['expression']) {
            if (expression.type !== 'ConditionalExpression')
              return

            if (expression.consequent.type === 'Literal') {
              checkLiteral(expression.consequent as TSESTree.Literal)
            }
            if (expression.alternate) {
              if (expression.alternate.type === 'ConditionalExpression') {
                checkExpressionRecursively(expression.alternate)
              }
              else if (expression.alternate.type === 'Literal') {
                checkLiteral(expression.alternate as TSESTree.Literal)
              }
            }
          }

          (node.value).forEach((obj, i) => {
            if (obj.type === 'SvelteMustacheTag') {
              checkExpressionRecursively(obj.expression)
            }
            else if (obj.type === 'SvelteLiteral') {
              const addSpace: 'before' | 'after' | undefined = node.value?.[i - 1]?.type === 'SvelteMustacheTag'
                ? 'before'
                : node.value?.[i + 1]?.type === 'SvelteMustacheTag'
                  ? 'after'
                  : undefined

              checkLiteral(obj, addSpace)
            }
          })
        }
      },

      // for Future node types
      // https://typescript-eslint.io/play/#ts=5.8.3&showAST=es&fileType=.tsx&code=PTAEDMCcHsFtQBYBckAcDOAuEB3PA6AO1VgCt18BjOYVAQ0oGs6BzAU2EoBt0APAfgZIAlgDc2AFToAjALzUAJm1AAoEKG59OPXvgX4k6FUu51IywnVht09Sss29QAbxWhQSAJ6plAYS506OgAanRcAK7KsqD%2BgegAgpCQdJ6gAD4xAUEAIsKUItCWkKkZ6EiQwoQs6aCE4bDSbJA10sIslUg1dVxcLdDQXGx0hDXhhErglWwKANxuHt5%2BWei5%2BcKFZqnRAEps1JAKADxlFVUANKDDngB8c%2B5ePplxiclbT0GhEWwA2gC6dxAxmtChodAAKfCQyqocKGTDvEJhSJ-ACU8JOlRYcwAvsY9gFzIDCMCRo4IVDiLCsKC%2BPhYh8kT9fmjQBiqnMVNRCGUPDYkABGUDRcqRTmFHlIPkAJiFEDC6DYYu5nUlZQAzLKRYquTy2LxynR6egAHJWKKgADksEgAFoACyoXgWlSDTqmIKm6zo8qY0bjNiTQjTFRqMDoYSwVCDDSBbXLT3msnzC2oG38x2ga02qWOi1neaqgWgfiW6RcaBMC2geEWwiFNh5gvS0AAMhbpfLlfz7mcoAARAg2D1oH34VqLn2cNBIFwFKO5TxlNj8yiQ%2BpYNPlEgEMNQPXQ6AAAaFwVt3llGVni3gQZOw%2BgQD6coB6M1AABloO1KGEAKK8VDmIJ1kIA93FAG1QEGcAkDHPlT3bQspRA9xwIqFhkBrG89SrV9hElZIuAPQBRU0AODkjxPVt22vW8LXvQBJb0AGBVABBNQAwFzXMAD0lSMAklVkfSqA9OXjM1ZSTe5YIoo9MN4Q9u3PIsz0PKTQAAEmcPUDSNBNsRkpsyjg0AAGU%2BJYfBkhwRTb1AaQWBtb5RDMMEbRtdA4DYAAdAB9eyKhkQYUV%2BHSxL0iSjNOEyzIsvUrJsuyHKclzrE87zhF8th-JUtT9WSTSzW0lcgA&eslintrc=N4KABGBEBOCuA2BTAzpAXGYBfEWg&tsconfig=N4KABGBEDGD2C2AHAlgGwKYCcDyiAuysAdgM6QBcYoEEkJemy0eAcgK6qoDCAFutAGsylBm3TgwAXxCSgA&tokens=false
      CallExpression(node) {
        if (!(node.callee.type === 'Identifier' && isUnoFunction(node.callee.name)))
          return

        visitCallArguments(node, true)
      },

      // https://typescript-eslint.io/play/#ts=5.8.2&showAST=es&fileType=.tsx&code=MYewdgzgLgBApgDygJwIYGEA2qIQHKoC2cMAvDAOQBeAtAIwAMDFAUCwPTswBuqyAlqgBGmEgBM4wbGij9wLUJFhSIAIQCuUKODKVCyeq0XQYKjVvAAmXQAN99GABIA3ohQZsuAsQC%2BNheAmZpraYADMtvZ0Tq5IaFg4%2BERwfjA4poFQbJwwIEIAVpKwElJ8qLLyxrBCUGAJXskQus4sMDASAGao6phQAFx6mDSWAA4IFAA0rTAA7vxQABYAonGoAzYdoggw83CEEDTAcGBQcMgwQgDmNDMLuzCnSDQiqMAA1jFu8Z5JvjZTbQQAxabTaAE8BhRCENRuNpj4WAiOFx0lV2pJpOU5GAAkoLrV6r84BBrOQQeiuj1%2BoNhmNJtMgTByeDIdDaXC2gifGkmlUgA&eslintrc=N4KABGBEBOCuA2BTAzpAXGYBfEWg&tsconfig=N4KABGBEDGD2C2AHAlgGwKYCcDyiAuysAdgM6QBcYoEEkJemy0eAcgK6qoDCAFutAGsylBm3TgwAXxCSgA&tokens=false
      VariableDeclarator(node) {
        if (node.id.type !== 'Identifier' || !node.init || !isUnoVariable(node.id.name))
          return

        const init = unwrapTsExpression(node.init)

        if (isPossibleLiteral(init) || init.type === 'ObjectExpression' || init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') {
          return checkClassValue(init)
        }

        if (init.type === 'CallExpression') {
          if (init.callee.type === 'Identifier' && isUnoFunction(init.callee.name))
            return
          return visitCallArguments(init)
        }
      },
    }

    const templateBodyVisitor: RuleListener = {
      VAttribute(node: any) {
        if (node.value?.type !== 'VLiteral')
          return

        const name = node.key.name
        if (typeof name !== 'string')
          return
        if (isVueClassField(name))
          return checkLiteral(node.value)

        attributifyPrefix ??= syncAction(
          context.settings.unocss?.configPath,
          'attributify-prefix',
          context.filename,
        )
        if (attributifyPrefix && name.startsWith(attributifyPrefix))
          return checkLiteral(node.value)

        checkAttributifyLiteral(node.value, name)
      },
    }

    const parserServices = context?.sourceCode.parserServices || context.parserServices
    // @ts-expect-error missing-types
    if (parserServices == null || parserServices.defineTemplateBodyVisitor == null) {
      return scriptVisitor
    }
    else {
      // For Vue
      // @ts-expect-error missing-types
      return parserServices?.defineTemplateBodyVisitor(templateBodyVisitor, scriptVisitor)
    }
  },
})
