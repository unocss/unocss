import type { TSESTree } from '@typescript-eslint/utils'
import type { ReportFixFunction, RuleListener } from '@typescript-eslint/utils/ts-eslint'
import type { AST } from 'vue-eslint-parser'
import { isVueClassAttribute, isVueTransitionClassAttribute } from '../constants'
import { createRule } from './_'

const bindAttribute = 'VAttribute[directive=true][key.name.name=bind][key.argument.type=VIdentifier]'
const classBinding = `${bindAttribute}[key.argument.name=class] > VExpressionContainer`

// vue-eslint-parser can delegate template expressions to a TypeScript parser.
type TransitionExpression = AST.VExpressionContainer['expression'] | {
  type: 'TSAsExpression' | 'TSSatisfiesExpression'
  expression: TransitionExpression
}

export default createRule<[{ prefix: string, enableFix: boolean }], 'missing'>({
  name: 'enforce-class-compile',
  meta: {
    type: 'problem',
    fixable: 'code',
    docs: {
      description: 'Enforce class compilation',
    },
    messages: {
      missing: 'prefix: `{{prefix}}` is missing',
    },
    schema: [{
      type: 'object',
      properties: {
        prefix: {
          type: 'string',
        },
        enableFix: {
          type: 'boolean',
        },
      },
      additionalProperties: false,
    }],
    defaultOptions: [{ prefix: ':uno:', enableFix: true }],
  },
  create(context, [mergedOptions]) {
    const CLASS_COMPILE_PREFIX = `${mergedOptions.prefix} `
    const ENABLE_FIX = mergedOptions.enableFix

    function report({ node, fix }: { node: AST.VNode | AST.ESLintNode, fix: ReportFixFunction }) {
      context.report({
        node: node as unknown as TSESTree.Node,
        loc: node.loc,
        messageId: 'missing',
        data: { prefix: CLASS_COMPILE_PREFIX.trim() },
        fix: (...args) => ENABLE_FIX ? fix(...args) : null,
      })
    }

    const scriptVisitor: RuleListener = {
      JSXAttribute(_node) {
        // todo: add support | NEED HELP
      },
      SvelteAttribute(_node: any) {
        // todo: add support | NEED HELP
      },
    }

    const reportClassList = (node: AST.VNode | AST.ESLintNode, classList: string) => {
      if (classList.startsWith(CLASS_COMPILE_PREFIX))
        return

      report({
        node,
        fix(fixer) {
          return fixer.replaceTextRange([node.range[0] + 1, node.range[1] - 1], `${CLASS_COMPILE_PREFIX}${classList}`)
        },
      })
    }

    function reportTransitionString(node: AST.ESLintLiteral | AST.ESLintTemplateElement, value: string) {
      if (value.startsWith(CLASS_COMPILE_PREFIX))
        return

      report({
        node,
        fix: fixer => fixer.insertTextAfterRange([node.range[0], node.range[0] + 1], CLASS_COMPILE_PREFIX),
      })
    }

    function checkTransitionExpression(expression: TransitionExpression): void {
      switch (expression?.type) {
        case 'Literal':
          if (typeof expression.value === 'string' && expression.value)
            reportTransitionString(expression, expression.value)
          break
        case 'TemplateLiteral': {
          const [first] = expression.quasis
          if (first.value.raw || !first.tail)
            reportTransitionString(first, first.value.raw)
          break
        }
        case 'ConditionalExpression':
          checkTransitionExpression(expression.consequent)
          checkTransitionExpression(expression.alternate)
          break
        case 'LogicalExpression':
          if (expression.operator === '||' || expression.operator === '??')
            checkTransitionExpression(expression.left)
          checkTransitionExpression(expression.right)
          break
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
          checkTransitionExpression(expression.expression)
          break
      }
    }

    const templateBodyVisitor: RuleListener = {
      VAttribute(attr: AST.VAttribute | AST.VDirective) {
        if (!attr.directive) {
          if (isVueClassAttribute(attr.key.name) && attr.value?.type === 'VLiteral' && attr.value.value)
            reportClassList(attr.value, attr.value.value)
          return
        }

        if (attr.key.name.name === 'bind'
          && attr.key.argument?.type === 'VIdentifier'
          && isVueTransitionClassAttribute(attr.key.argument.name)
          && attr.value?.type === 'VExpressionContainer') {
          checkTransitionExpression(attr.value.expression)
        }
      },
      [`${classBinding} Literal:not(ConditionalExpression .test Literal):not(Property .value Literal)`](
        literal: AST.ESLintStringLiteral,
      ) {
        if (!literal.value || typeof literal.value !== 'string')
          return

        reportClassList(literal, literal.value)
      },
      [`${classBinding} TemplateElement`](
        templateElement: AST.ESLintTemplateElement,
      ) {
        if (!templateElement.value.raw)
          return

        reportClassList(templateElement, templateElement.value.raw)
      },
      [`${classBinding} Property`](
        property: AST.ESLintProperty,
      ) {
        if (property.key.type !== 'Identifier')
          return

        const classListString = property.key.name
        if (classListString.startsWith(CLASS_COMPILE_PREFIX))
          return

        report({
          node: property.key,
          fix(fixer) {
            let replacePropertyKeyText = `'${CLASS_COMPILE_PREFIX}${classListString}'`

            if (property.shorthand)
              replacePropertyKeyText = `${replacePropertyKeyText}: ${classListString}`

            return fixer.replaceTextRange(property.key.range, replacePropertyKeyText)
          },
        })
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
