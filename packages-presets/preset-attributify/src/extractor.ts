import type { Extractor, ExtractorContext } from '@unocss/core'
import type { AttributifyOptions } from '.'
import { isValidSelector } from '@unocss/core'

const strippedPrefixes = [
  'v-bind:',
  ':',
]

const splitterRE = /[\s'"`;]/
// eslint-disable-next-line regexp/no-super-linear-backtracking, regexp/no-dupe-disjunctions
const elementRE = /<[^>\s]*\s((?:'[^']*'|"[^"]*"|`[^`\n]*`|\{[^}]*\}|=>|[^>]*?)*)/g
const valuedAttributeRE = /(\?|(?!\d|-{2}|-\d)[\w\u00A0-\uFFFF:!%.~<-]+)=?(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})?/g

export const defaultIgnoreAttributes = ['placeholder', 'fill', 'opacity', 'stroke-opacity']

function splitClassValues(content: string) {
  const quotedValues: string[] = []
  let quote = ''
  let current = ''
  let escaped = false

  for (const char of content) {
    if (quote) {
      if (escaped) {
        escaped = false
      }
      else if (char === '\\') {
        escaped = true
      }
      else if (char === quote) {
        quotedValues.push(current)
        current = ''
        quote = ''
        continue
      }
      current += char
      continue
    }

    if (char === '\'' || char === '"' || char === '`') {
      quote = char
      current = ''
      continue
    }

    current += char
  }

  return quotedValues.length
    ? quotedValues.flatMap(splitAttributeValues)
    : splitAttributeValues(content)
}

function splitAttributeValues(content: string) {
  const values: string[] = []
  let current = ''
  let depth = 0
  let quote = ''
  let escaped = false
  let balanced = true

  const flush = () => {
    if (balanced && current)
      values.push(current)
    current = ''
    balanced = true
  }

  for (const char of content) {
    if (quote) {
      current += char
      if (escaped)
        escaped = false
      else if (char === '\\')
        escaped = true
      else if (char === quote)
        quote = ''
      continue
    }

    if (depth > 0) {
      current += char
      if (escaped)
        escaped = false
      else if (char === '\\')
        escaped = true
      else if (char === '(')
        depth += 1
      else if (char === ')')
        depth -= 1
      else if (char === '\'' || char === '"')
        quote = char
      continue
    }

    if (char === '(') {
      depth = 1
      current += char
      continue
    }

    if (char === ')') {
      balanced = false
      current += char
      continue
    }

    if (splitterRE.test(char)) {
      flush()
      continue
    }

    current += char
  }

  if (depth > 0 || quote)
    balanced = false
  flush()
  return values
}

export function extractorAttributify(options?: AttributifyOptions): Extractor {
  const ignoreAttributes = options?.ignoreAttributes ?? defaultIgnoreAttributes
  const nonValuedAttribute = options?.nonValuedAttribute ?? true
  const trueToNonValued = options?.trueToNonValued ?? false

  return {
    name: '@unocss/preset-attributify/extractor',
    extract({ code }) {
      return Array.from(code.matchAll(elementRE))
        .flatMap(match => Array.from((match[1] || '').matchAll(valuedAttributeRE)))
        .flatMap(([, name, ...contents]) => {
          const content = contents.filter(Boolean).join('')

          for (const prefix of strippedPrefixes) {
            if (name.startsWith(prefix)) {
              name = name.slice(prefix.length)
              break
            }
          }

          if (ignoreAttributes.includes(name))
            return []

          if (!content) {
            if (isValidSelector(name) && nonValuedAttribute !== false) {
              const result = [`[${name}=""]`]
              if (trueToNonValued)
                result.push(`[${name}="true"]`)
              return result
            }
            return []
          }

          if (['class', 'className'].includes(name)) {
            return splitClassValues(content)
              .filter(isValidSelector)
          }
          else if (elementRE.test(content)) {
            elementRE.lastIndex = 0
            return this.extract!({ code: content } as ExtractorContext) as string[]
          }
          else {
            if (options?.prefixedOnly && options.prefix && !name.startsWith(options.prefix))
              return []

            return splitAttributeValues(content)
              .filter(v => Boolean(v) && v !== ':')
              .map(v => `[${name}${/\s/.test(v) ? '=' : '~='}"${v}"]`)
          }
        })
    },
  }
}
