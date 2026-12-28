import type { TSESTree } from '@typescript-eslint/utils'
import type { ReportFixFunction, RuleListener } from '@typescript-eslint/utils/ts-eslint'
import type { AST } from 'vue-eslint-parser'
import { escapeRegExp } from '@unocss/core'
import { isTransitionClassField, isVueClassField } from '../constants'
import { createRule } from './_'

const bindAttribute = 'VAttribute[directive=true][key.name.name=bind][key.argument.type=VIdentifier]'
const classBinding = `${bindAttribute}[key.argument.name=class] > VExpressionContainer`

// vue-eslint-parser can delegate template expressions to a TypeScript parser.
type TransitionExpression = AST.VExpressionContainer['expression'] | {
  type: 'TSAsExpression' | 'TSSatisfiesExpression'
  expression: TransitionExpression
  typeAnnotation: TSESTree.TypeNode
}

function getQuote(raw: string, isTemplate = false) {
  const quote = raw[0]
  if (raw.length < 2 || raw.at(-1) !== quote)
    return
  if (isTemplate
    ? quote === '`'
    : quote === '"' || quote === '\'') {
    return quote
  }
}

function allowsCompiledStringType(type: TSESTree.TypeNode, compiled: string): boolean {
  switch (type.type) {
    case 'TSStringKeyword':
    case 'TSAnyKeyword':
    case 'TSUnknownKeyword':
      return true
    case 'TSLiteralType':
      return type.literal.type === 'Literal' && type.literal.value === compiled
    case 'TSUnionType':
      return type.types.some(member => allowsCompiledStringType(member, compiled))
    default:
      return false
  }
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
    schema: [
      {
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
      },
    ],
    defaultOptions: [
      { prefix: ':uno:', enableFix: true },
    ],
  },
  create(context, [mergedOptions]) {
    const CLASS_COMPILE_PREFIX = `${mergedOptions.prefix} `
    const COMPILE_PREFIX_RE = mergedOptions.prefix === ':uno:'
      ? /^\s*:uno\S*:\s/
      : new RegExp(`^\\s*${escapeRegExp(mergedOptions.prefix)}\\s`)
    const ENABLE_FIX = mergedOptions.enableFix

    function report({ node, fix }: { node: AST.VNode | AST.ESLintNode, fix: ReportFixFunction }) {
      context.report({
        node: node as unknown as TSESTree.Node,
        loc: node.loc,
        messageId: 'missing',
        data: {
          prefix: CLASS_COMPILE_PREFIX.trim(),
        },
        fix: (...args) => ENABLE_FIX
          ? fix(...args)
          : null,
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

    function canInsertPrefix(quote: string, isStatic: boolean, isTemplate: boolean, outerQuote?: string) {
      if (CLASS_COMPILE_PREFIX.includes(quote))
        return false
      if (isStatic)
        return true
      if (!outerQuote || CLASS_COMPILE_PREFIX.includes(outerQuote) || CLASS_COMPILE_PREFIX.includes('\\'))
        return false
      return isTemplate
        ? !CLASS_COMPILE_PREFIX.includes('${')
        : !/[\r\n\u2028\u2029]/.test(CLASS_COMPILE_PREFIX)
    }

    function reportTransitionValue(
      node: AST.VLiteral | AST.ESLintLiteral | AST.ESLintTemplateElement,
      value: string,
      outerQuote?: string,
      typeConstraints: TSESTree.TypeNode[] = [],
    ) {
      if (!value.trim())
        return

      // The parser decodes HTML entities, but the transformer matches the original delimiters.
      const raw = context.sourceCode.getText(node as unknown as TSESTree.Node)
      const isStatic = node.type === 'VLiteral'
      const isTemplate = node.type === 'TemplateElement'
      const quote = getQuote(raw, isTemplate)
      const text = quote
        ? raw.slice(1, -1)
        : value
      if (COMPILE_PREFIX_RE.test(text))
        return

      report({
        node,
        fix(fixer) {
          if (!typeConstraints.every(type => allowsCompiledStringType(type, CLASS_COMPILE_PREFIX + value)))
            return null
          if (quote) {
            if (!canInsertPrefix(quote, isStatic, isTemplate, outerQuote))
              return null
            return fixer.insertTextAfterRange([node.range[0], node.range[0] + 1], CLASS_COMPILE_PREFIX)
          }
          if (!isStatic)
            return null
          const next = CLASS_COMPILE_PREFIX + raw
          if (!next.includes('"'))
            return fixer.replaceTextRange(node.range, `"${next}"`)
          if (!next.includes('\''))
            return fixer.replaceTextRange(node.range, `'${next}'`)
          return null
        },
      })
    }

    function checkTransitionExpression(expression: TransitionExpression, outerQuote: string | undefined, typeConstraints: TSESTree.TypeNode[] = []): void {
      switch (expression?.type) {
        case 'Literal':
          if (typeof expression.value === 'string')
            reportTransitionValue(expression, expression.value, outerQuote, typeConstraints)
          break
        case 'TemplateLiteral': {
          const [first] = expression.quasis
          if (first.tail)
            reportTransitionValue(first, first.value.cooked ?? first.value.raw, outerQuote, typeConstraints)
          break
        }
        case 'ConditionalExpression':
          checkTransitionExpression(expression.consequent, outerQuote, typeConstraints)
          checkTransitionExpression(expression.alternate, outerQuote, typeConstraints)
          break
        case 'LogicalExpression':
          if (expression.operator === '||' || expression.operator === '??')
            checkTransitionExpression(expression.left, outerQuote, typeConstraints)
          checkTransitionExpression(expression.right, outerQuote, typeConstraints)
          break
        case 'TSAsExpression':
        case 'TSSatisfiesExpression': {
          const type = expression.typeAnnotation
          const isConstAssertion = expression.type === 'TSAsExpression'
            && type.type === 'TSTypeReference'
            && type.typeName.type === 'Identifier'
            && type.typeName.name === 'const'
          checkTransitionExpression(expression.expression, outerQuote, isConstAssertion
            ? typeConstraints
            : [...typeConstraints, type])
          break
        }
      }
    }

    const templateBodyVisitor: RuleListener = {
      VAttribute(attr: AST.VAttribute | AST.VDirective) {
        if (!attr.directive) {
          if (typeof attr.key.name === 'string' && isVueClassField(attr.key.name) && attr.value?.type === 'VLiteral' && attr.value.value) {
            if (isTransitionClassField(attr.key.name))
              reportTransitionValue(attr.value, attr.value.value)
            else
              reportClassList(attr.value, attr.value.value)
          }
          return
        }

        if (attr.key.name.name === 'bind'
          && attr.key.argument?.type === 'VIdentifier'
          && isTransitionClassField(attr.key.argument.name)
          && attr.value?.type === 'VExpressionContainer') {
          const raw = context.sourceCode.getText(attr.value as unknown as TSESTree.Node)
          checkTransitionExpression(attr.value.expression, getQuote(raw))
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
