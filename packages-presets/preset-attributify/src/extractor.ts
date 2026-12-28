import type { Extractor, ExtractorContext } from '@unocss/core'
import type { AttributifyOptions } from '.'
import { isValidSelector } from '@unocss/core'
import { markPureExtract } from '#integration/pure-extract'

const strippedPrefixes = [
  'v-bind:',
  ':',
]

const splitterRE = /[\s'"`;]+/g
// eslint-disable-next-line regexp/no-super-linear-backtracking, regexp/no-dupe-disjunctions
const elementRE = /<[^>\s]*\s((?:'[^']*'|"[^"]*"|`[^`\n]*`|\{[^}]*\}|=>|[^>]*?)*)/g
const valuedAttributeRE = /(\?|(?!\d|-{2}|-\d)[\w\u00A0-\uFFFF:!%.~<-]+)=?(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})?/g

const separatorRE = /[\s'"`;]/
const openBrackets = new Set(['(', '[', '{'])
const closeBrackets = new Set([')', ']', '}'])

/**
 * Split an attribute value into utilities, but keep separators that sit inside
 * a balanced bracket pair. Values like `var(--x, 14px)` or
 * `[repeat(2, minmax(0, 1fr))]` are single utilities; splitting them on the
 * space turns the first half into `gap:var(--x,`, which is invalid CSS and
 * makes browsers drop the rest of the stylesheet.
 */
function splitValue(content: string): string[] {
  const values: string[] = []
  let current = ''
  let depth = 0

  for (const char of content) {
    if (openBrackets.has(char))
      depth += 1
    else if (closeBrackets.has(char))
      depth = Math.max(depth - 1, 0)

    if (depth === 0 && separatorRE.test(char)) {
      if (current)
        values.push(current)
      current = ''
      continue
    }

    current += char
  }

  if (current)
    values.push(current)

  return values.filter(isBalanced)
}

/** Drop values whose brackets never close: they cannot produce valid CSS. */
function isBalanced(value: string): boolean {
  let depth = 0
  for (const char of value) {
    if (openBrackets.has(char))
      depth += 1
    else if (closeBrackets.has(char) && --depth < 0)
      return false
  }
  return depth === 0
}

export const defaultIgnoreAttributes = [
  'placeholder',
  'fill',
  'opacity',
  'stroke-opacity',
]

export function extractorAttributify(options?: AttributifyOptions): Extractor {
  const ignoreAttributes = options?.ignoreAttributes ?? defaultIgnoreAttributes
  const nonValuedAttribute = options?.nonValuedAttribute ?? true
  const trueToNonValued = options?.trueToNonValued ?? false

  return {
    name: '@unocss/preset-attributify/extractor',
    extract: markPureExtract(function (this: Extractor, { code }) {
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
            return content
              .split(splitterRE)
              .filter(isValidSelector)
          }
          else if (elementRE.test(content)) {
            elementRE.lastIndex = 0
            return this.extract!({ code: content } as ExtractorContext) as string[]
          }
          else {
            if (options?.prefixedOnly && options.prefix && !name.startsWith(options.prefix))
              return []

            const values = splitValue(content)
              .filter(v => Boolean(v) && v !== ':')

            return values.map((v) => {
              // A value with spaces is one utility (`var(--x, 14px)`), not a word of the
              // attribute list, so `~=` can never match it. Use an exact attribute match so
              // the rule only applies to the element whose attribute is exactly this value.
              // A substring match (`*=`) would leak onto any element that merely contains the
              // same text, e.g. `gap="hover:var(--x, 14px)"`, so it is avoided on purpose.
              if (/\s/.test(v))
                return `[${name}="${v}"]`

              return `[${name}~="${v}"]`
            })
          }
        })
    }, () => [options?.prefixedOnly, options?.prefix, ...ignoreAttributes]),
  }
}
