const PREFIX_KEYWORDS = new Set([
  'await',
  'case',
  'default',
  'delete',
  'do',
  'else',
  'new',
  'return',
  'throw',
  'typeof',
  'void',
  'yield',
])

const BINARY_KEYWORDS = new Set([
  'as',
  'extends',
  'in',
  'instanceof',
  'satisfies',
])

const TYPE_PREFIX_KEYWORDS = new Set([
  'infer',
  'keyof',
  'readonly',
  'unique',
])

interface ExprFrame {
  kind: 'root' | '(' | '[' | '{' | 'template' | 'attr' | 'attr-interp' | 'tag-expr'
  attrQuote?: string
  ternaryDepth: number
  expectOperand: boolean
  afterDot: boolean
}

function isAsciiAlpha(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57
}

function isIdentPart(code: number): boolean {
  return isAsciiAlpha(code) || isDigit(code) || code === 95 || code === 36 // _ or $
}

function canStartTypeOperand(code: number): boolean {
  return isIdentPart(code)
    || code >= 128
    || code === 40 // (
    || code === 91 // [
    || code === 123 // {
    || code === 39 // '
    || code === 34 // "
    || code === 96 // `
}

function isWhitespace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12
}

function isHorizontalWhitespace(code: number): boolean {
  return code === 32 || code === 9
}

function isTagNamePart(code: number): boolean {
  return isAsciiAlpha(code) || isDigit(code) || code === 45 || code === 95 || code === 46 // - _ .
}

function isAttrNameStart(code: number): boolean {
  return isAsciiAlpha(code)
    || code === 95 // _
    || code === 58 // :
    || code === 64 // @
    || code === 35 // #
    || code === 91 // [
    || code === 40 // (
    || code === 42 // *
}

function isAttrNamePart(code: number): boolean {
  return isAttrNameStart(code) || isDigit(code) || code === 45 || code === 46 || code === 93 || code === 41 // - . ] )
}

function isDynamicAttrName(name: string): boolean {
  const first = name.charCodeAt(0)
  return first === 58 // :
    || first === 64 // @
    || first === 35 // #
    || first === 91 // [
    || first === 40 // (
    || first === 42 // *
    || name.startsWith('v-')
    || name.startsWith('x-')
}

/**
 * Check whether `<` at `start` begins an HTML/Vue/JSX opening tag, returning the index
 * right after the tag name or `-1` if it is a JS operator / variant prefix (e.g. `<sm:hover:(`).
 */
function matchOpeningTag(
  source: string,
  start: number,
  expectOperand: boolean,
  afterTagClose: boolean,
): number {
  const len = source.length
  if (start + 1 >= len || !isAsciiAlpha(source.charCodeAt(start + 1)))
    return -1

  let j = start + 2
  while (j < len) {
    const code = source.charCodeAt(j)
    if (isTagNamePart(code)) {
      j++
      continue
    }
    // Allow XML namespace separator like `<svg:path>`, never UnoCSS `<sm:hover:(`
    if (code === 58 && j + 1 < len && isAsciiAlpha(source.charCodeAt(j + 1))) {
      j += 2
      continue
    }
    break
  }

  if (j >= len)
    return -1

  const next = source.charCodeAt(j)
  if (next === 62 || (next === 47 && j + 1 < len && source.charCodeAt(j + 1) === 62))
    return j

  if (!isWhitespace(next))
    return -1

  if (expectOperand || afterTagClose)
    return j

  // After an operand (e.g. `hello <span :class="...">` vs `a<b && c>d`):
  // - If `<` is preceded by whitespace (`Click here\n  <span\n    :class="...">`), allow
  //   vertical whitespace too since JS comparisons aren't written `a <b` (space before, none after).
  // - Otherwise (`a<b`), require horizontal whitespace so `a<b\nx="foo"` is not mistaken for a tag.
  const precededByWs = start === 0 || isWhitespace(source.charCodeAt(start - 1))
  if (!precededByWs && !isHorizontalWhitespace(next))
    return -1

  let k = j
  while (k < len && (precededByWs
    ? isWhitespace(source.charCodeAt(k))
    : isHorizontalWhitespace(source.charCodeAt(k)))) {
    k++
  }
  if (k >= len)
    return -1

  const attrFirst = source.charCodeAt(k)
  if (attrFirst === 62 || (attrFirst === 47 && k + 1 < len && source.charCodeAt(k + 1) === 62))
    return j
  if (!isAttrNameStart(attrFirst))
    return -1

  let attrEnd = k + 1
  while (attrEnd < len && isAttrNamePart(source.charCodeAt(attrEnd)))
    attrEnd++

  const attrWord = source.slice(k, attrEnd)
  if (BINARY_KEYWORDS.has(attrWord))
    return -1

  if (attrEnd >= len)
    return -1
  const afterAttr = source.charCodeAt(attrEnd)
  if (afterAttr === 61 || afterAttr === 62 || afterAttr === 47 || isWhitespace(afterAttr))
    return j
  return -1
}

function skipQuotedString(source: string, start: number, quote: string): number {
  const len = source.length
  let i = start + 1
  while (i < len) {
    const ch = source[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === quote)
      return i + 1
    if (ch === '\n' || ch === '\r')
      return i
    i++
  }
  return len
}

function skipRegexLiteral(source: string, start: number, attrQuote?: string): number {
  const len = source.length
  let i = start + 1
  let inClass = false
  while (i < len) {
    const ch = source[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === '\n' || ch === '\r' || (attrQuote && ch === attrQuote))
      return start + 1
    if (ch === '[') {
      inClass = true
      i++
      continue
    }
    if (ch === ']') {
      inClass = false
      i++
      continue
    }
    if (ch === '/' && !inClass) {
      i++
      while (i < len && isAsciiAlpha(source.charCodeAt(i)))
        i++
      return i
    }
    i++
  }
  return start + 1
}

function isArrowHead(source: string, pos: number): boolean {
  while (pos < source.length && isWhitespace(source.charCodeAt(pos)))
    pos++
  return source.startsWith('=>', pos)
}

function matchTypeArgsEnd(source: string, start: number): number {
  const len = source.length
  let depth = 1
  let bracketDepth = 0
  let pos = start + 1
  if (pos >= len || source[pos] === '>')
    return -1

  while (pos < len) {
    const ch = source[pos]
    if (ch === '\'' || ch === '"') {
      pos = skipQuotedString(source, pos, ch)
      continue
    }
    if (ch === '`') {
      pos++
      while (pos < len) {
        if (source[pos] === '\\') {
          pos += 2
          continue
        }
        if (source[pos] === '`') {
          pos++
          break
        }
        pos++
      }
      continue
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      bracketDepth++
      pos++
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (bracketDepth === 0)
        return -1
      bracketDepth--
      pos++
      continue
    }
    if (ch === ';' && bracketDepth === 0)
      return -1
    if (ch === '=' && pos + 1 < len && source[pos + 1] === '>') {
      pos += 2
      continue
    }
    if (ch === '=')
      return -1
    if (source.startsWith('&&', pos) || source.startsWith('||', pos) || source.startsWith('!=', pos))
      return -1
    if (ch === '<') {
      if (source.startsWith('<<', pos) || source.startsWith('<=', pos))
        return -1
      depth++
      pos++
      continue
    }
    if (ch === '>') {
      if (pos + 1 < len && source[pos + 1] === '=')
        return -1
      depth--
      pos++
      if (depth === 0) {
        while (pos < len && isWhitespace(source.charCodeAt(pos)))
          pos++
        if (pos === len)
          return pos
        const next = source[pos]
        if (
          next === '('
          || next === '.'
          || next === '['
          || next === '`'
          || next === '?'
          || next === ':'
          || next === ','
          || next === ')'
          || next === ']'
          || next === '}'
          || next === ';'
        ) {
          return pos
        }
        return -1
      }
      continue
    }
    pos++
  }

  return -2
}

function matchingOpener(closer: string): '(' | '[' | '{' {
  if (closer === ')')
    return '('
  if (closer === ']')
    return '['
  return '{'
}

/**
 * Single-pass O(n) forward scan collecting source indices of `:` characters that belong to
 * JavaScript/TypeScript conditional (ternary) operators (`cond ? consequent : alternate`).
 *
 * Static HTML/template attributes (e.g. `class="..."`, `href="...?a=1"`) and JS string literals
 * are skipped so `?` inside them never suppresses valid variant groups, while dynamic template
 * bindings (e.g. Vue `:class="..."`, `v-bind:...`, `@click="..."`, JSX `{...}`, mustache `{{...}}`)
 * are scanned as JS expressions with their inner quotes isolated from the enclosing attribute quote.
 */
export function findTernaryColons(source: string): Set<number> {
  const colons = new Set<number>()
  const len = source.length
  const stack: ExprFrame[] = [
    {
      kind: 'root',
      ternaryDepth: 0,
      expectOperand: true,
      afterDot: false,
    },
  ]
  const attrQuotes: string[] = []
  let inTag = false
  let afterTagClose = false
  let lastWord = ''
  let noGenericAfter = len
  let i = 0

  const currentAttrQuote = (): string | undefined => attrQuotes.length > 0
    ? attrQuotes[attrQuotes.length - 1]
    : undefined

  const scanTemplateQuasi = (from: number): number => {
    const attrQuote = currentAttrQuote()
    let pos = from
    while (pos < len) {
      const ch = source[pos]
      if (ch === '\\') {
        pos += 2
        continue
      }
      if (attrQuote && ch === attrQuote)
        return pos
      if (ch === '`') {
        const frame = stack[stack.length - 1]
        frame.expectOperand = false
        frame.afterDot = false
        afterTagClose = false
        return pos + 1
      }
      if (ch === '$' && pos + 1 < len && source[pos + 1] === '{') {
        stack.push({
          kind: 'template',
          ternaryDepth: 0,
          expectOperand: true,
          afterDot: false,
        })
        afterTagClose = false
        return pos + 2
      }
      pos++
    }
    return len
  }

  const scanStaticAttr = (from: number, quote: string): number => {
    const quoteCode = quote.charCodeAt(0)
    let pos = from
    while (pos < len) {
      const code = source.charCodeAt(pos)
      if (code === 123) { // {
        stack.push({
          kind: 'attr-interp',
          attrQuote: quote,
          ternaryDepth: 0,
          expectOperand: true,
          afterDot: false,
        })
        attrQuotes.push(quote)
        inTag = false
        afterTagClose = false
        return pos + 1
      }
      if (code === quoteCode) {
        inTag = true
        afterTagClose = false
        return pos + 1
      }
      pos++
    }
    inTag = true
    afterTagClose = false
    return len
  }

  while (i < len) {
    if (inTag) {
      const code = source.charCodeAt(i)
      if (isWhitespace(code)) {
        i++
        continue
      }
      if (code === 62) { // >
        inTag = false
        const frame = stack[stack.length - 1]
        frame.expectOperand = false
        frame.afterDot = false
        afterTagClose = true
        i++
        continue
      }
      if (code === 47 && i + 1 < len && source.charCodeAt(i + 1) === 62) { // />
        inTag = false
        const frame = stack[stack.length - 1]
        frame.expectOperand = false
        frame.afterDot = false
        afterTagClose = true
        i += 2
        continue
      }
      if (code === 123) { // { JSX/Svelte expression inside tag
        stack.push({
          kind: 'tag-expr',
          ternaryDepth: 0,
          expectOperand: true,
          afterDot: false,
        })
        inTag = false
        afterTagClose = false
        i++
        continue
      }
      // Bail out of tag mode if non-tag syntax appears outside attribute values
      if (code === 59 || code === 63) { // ; or ?
        inTag = false
        continue
      }
      if (isAttrNameStart(code)) {
        const attrStart = i
        i++
        while (i < len && isAttrNamePart(source.charCodeAt(i)))
          i++
        const attrName = source.slice(attrStart, i)
        while (i < len && isWhitespace(source.charCodeAt(i)))
          i++
        if (i < len && source.charCodeAt(i) === 61) { // =
          i++
          while (i < len && isWhitespace(source.charCodeAt(i)))
            i++
          if (i < len) {
            const valCh = source[i]
            if (valCh === '"' || valCh === '\'') {
              if (isDynamicAttrName(attrName)) {
                stack.push({
                  kind: 'attr',
                  attrQuote: valCh,
                  ternaryDepth: 0,
                  expectOperand: true,
                  afterDot: false,
                })
                attrQuotes.push(valCh)
                inTag = false
                afterTagClose = false
                i++
              }
              else {
                // Static HTML attribute: skip literal text, scanning any `{...}` interpolations (e.g. Svelte)
                i = scanStaticAttr(i + 1, valCh)
              }
            }
            else if (valCh !== '{') {
              while (i < len) {
                const vc = source.charCodeAt(i)
                if (isWhitespace(vc) || vc === 62 || (vc === 47 && i + 1 < len && source.charCodeAt(i + 1) === 62))
                  break
                i++
              }
            }
          }
        }
        continue
      }
      i++
      continue
    }

    const frame = stack[stack.length - 1]
    const ch = source[i]
    const attrQuote = currentAttrQuote()

    // Closing quote of an enclosing dynamic template attribute (e.g. `:class="..."`) or attr interpolation
    if (attrQuote && ch === attrQuote) {
      while (stack.length > 1) {
        const popped = stack.pop()!
        if (popped.kind === 'attr' || popped.kind === 'attr-interp')
          break
      }
      attrQuotes.pop()
      inTag = true
      afterTagClose = false
      i++
      continue
    }

    const code = source.charCodeAt(i)
    if (isWhitespace(code)) {
      i++
      continue
    }

    // Comments and regex / division
    if (ch === '/') {
      const next = i + 1 < len
        ? source[i + 1]
        : ''
      if (next === '/') {
        const nl = source.indexOf('\n', i + 2)
        i = nl >= 0
          ? nl + 1
          : len
        continue
      }
      if (next === '*') {
        const end = source.indexOf('*/', i + 2)
        i = end >= 0
          ? end + 2
          : len
        continue
      }
      afterTagClose = false
      frame.afterDot = false
      if (frame.expectOperand) {
        const end = skipRegexLiteral(source, i, attrQuote)
        if (end > i + 1)
          frame.expectOperand = false
        i = end
      }
      else {
        i += next === '='
          ? 2
          : 1
        frame.expectOperand = true
      }
      continue
    }

    // HTML comments, closing tags, opening tags, or `<` comparison / shift operator
    if (ch === '<') {
      if (source.startsWith('<!--', i)) {
        const end = source.indexOf('-->', i + 4)
        i = end >= 0
          ? end + 3
          : len
        afterTagClose = true
        continue
      }
      if (i + 2 < len && source[i + 1] === '/' && isAsciiAlpha(source.charCodeAt(i + 2))) {
        const end = source.indexOf('>', i + 2)
        i = end >= 0
          ? end + 1
          : len
        frame.expectOperand = false
        frame.afterDot = false
        afterTagClose = true
        continue
      }
      const tagAfterName = matchOpeningTag(source, i, frame.expectOperand, afterTagClose)
      if (tagAfterName >= 0) {
        inTag = true
        afterTagClose = false
        i = tagAfterName
        continue
      }
      if (!frame.expectOperand && i < noGenericAfter) {
        const typeArgsEnd = matchTypeArgsEnd(source, i)
        if (typeArgsEnd >= 0) {
          afterTagClose = false
          frame.afterDot = false
          i = typeArgsEnd
          continue
        }
        if (typeArgsEnd === -2)
          noGenericAfter = i
      }
      afterTagClose = false
      frame.afterDot = false
      frame.expectOperand = true
      if (source.startsWith('<<=', i))
        i += 3
      else if (source.startsWith('<<', i) || source.startsWith('<=', i))
        i += 2
      else
        i++
      continue
    }

    // JS string literals (skip apostrophes inside contractions like `Don't` in template text,
    // while keeping minified keyword+string forms like `return'...'`, `from'...'`, `import'...'`)
    if (ch === '\'' || ch === '"') {
      if (
        ch === '\''
        && !frame.expectOperand
        && lastWord !== 'from'
        && lastWord !== 'import'
        && i > 0
        && isIdentPart(source.charCodeAt(i - 1))
      ) {
        afterTagClose = false
        frame.afterDot = false
        i++
        continue
      }
      afterTagClose = false
      frame.afterDot = false
      if (!frame.expectOperand)
        frame.ternaryDepth = 0
      i = skipQuotedString(source, i, ch)
      frame.expectOperand = false
      continue
    }

    // Template literals (including tagged templates such as `` tag`x` ``, which attach to
    // the preceding operand without ending an open ternary consequent)
    if (ch === '`') {
      afterTagClose = false
      frame.afterDot = false
      i = scanTemplateQuasi(i + 1)
      continue
    }

    // Opening brackets
    if (ch === '(' || ch === '[' || ch === '{') {
      afterTagClose = false
      frame.afterDot = false
      stack.push({
        kind: ch,
        ternaryDepth: 0,
        expectOperand: true,
        afterDot: false,
      })
      i++
      continue
    }

    // Closing brackets
    if (ch === ')' || ch === ']' || ch === '}') {
      afterTagClose = false
      if (ch === '}' && frame.kind === 'template') {
        stack.pop()
        i = scanTemplateQuasi(i + 1)
        continue
      }
      if (ch === '}' && frame.kind === 'tag-expr') {
        stack.pop()
        inTag = true
        i++
        continue
      }
      if (ch === '}' && frame.kind === 'attr-interp') {
        stack.pop()
        const quote = attrQuotes.pop()!
        i = scanStaticAttr(i + 1, quote)
        continue
      }
      const expected = matchingOpener(ch)
      if (stack.length > 1 && frame.kind === expected) {
        stack.pop()
        const parent = stack[stack.length - 1]
        parent.expectOperand = false
        parent.afterDot = false
      }
      i++
      continue
    }

    // Question mark: `??`, `?.`, `?:`, or ternary `?`
    if (ch === '?') {
      afterTagClose = false
      frame.afterDot = false
      const next = i + 1 < len
        ? source[i + 1]
        : ''
      if (next === '?') {
        i += (i + 2 < len && source[i + 2] === '=')
          ? 3
          : 2
        frame.expectOperand = true
        continue
      }
      if (next === '.' && !(i + 2 < len && isDigit(source.charCodeAt(i + 2)))) {
        i += 2
        frame.expectOperand = true
        frame.afterDot = true
        continue
      }
      if (next === ':') {
        i += 2
        frame.expectOperand = true
        continue
      }
      if (!frame.expectOperand) {
        frame.ternaryDepth++
        frame.expectOperand = true
      }
      i++
      continue
    }

    // Colon: matches an open ternary `?` in the current frame
    if (ch === ':') {
      afterTagClose = false
      frame.afterDot = false
      if (frame.ternaryDepth > 0 && !frame.expectOperand) {
        colons.add(i)
        frame.ternaryDepth--
      }
      frame.expectOperand = true
      i++
      continue
    }

    // Statement or expression-list separators reset open ternaries in the current frame
    if (ch === ';' || ch === ',') {
      afterTagClose = false
      frame.afterDot = false
      frame.ternaryDepth = 0
      frame.expectOperand = true
      i++
      continue
    }

    // Dot: spread `...`, decimal literal `.5`, or member access `.prop`
    if (ch === '.') {
      afterTagClose = false
      if (source.startsWith('...', i)) {
        i += 3
        frame.expectOperand = true
        frame.afterDot = false
        continue
      }
      if (frame.expectOperand && i + 1 < len && isDigit(source.charCodeAt(i + 1))) {
        i += 2
        while (i < len && (isDigit(source.charCodeAt(i)) || source[i] === '_'))
          i++
        if (i < len && (source[i] === 'e' || source[i] === 'E')) {
          i++
          if (i < len && (source[i] === '+' || source[i] === '-'))
            i++
          while (i < len && (isDigit(source.charCodeAt(i)) || source[i] === '_'))
            i++
        }
        frame.expectOperand = false
        frame.afterDot = false
        continue
      }
      frame.expectOperand = true
      frame.afterDot = true
      i++
      continue
    }

    // Postfix / prefix `++` and `--`
    if ((ch === '+' || ch === '-') && i + 1 < len && source[i + 1] === ch) {
      afterTagClose = false
      frame.afterDot = false
      i += 2
      continue
    }

    // `!`: `!=`, `!==`, postfix TS non-null assertion `a!`, or unary `!a`
    if (ch === '!') {
      afterTagClose = false
      frame.afterDot = false
      if (source.startsWith('!==', i)) {
        i += 3
        frame.expectOperand = true
      }
      else if (source.startsWith('!=', i)) {
        i += 2
        frame.expectOperand = true
      }
      else {
        i++
      }
      continue
    }

    // Other operators
    if (ch === '=' || ch === '>' || ch === '+' || ch === '-' || ch === '*' || ch === '%' || ch === '^' || ch === '&' || ch === '|' || ch === '~') {
      afterTagClose = false
      frame.afterDot = false
      // Closing TypeScript generic angle bracket(s) before `?` or `:` (e.g. `a as Foo<Bar<Baz>> ? b:(c)`)
      if (ch === '>' && !frame.expectOperand) {
        let end = i + 1
        while (end < len && source[end] === '>')
          end++
        if (end >= len || source[end] !== '=') {
          let p = end
          while (p < len && isWhitespace(source.charCodeAt(p)))
            p++
          if (p < len && (source[p] === '?' || source[p] === ':')) {
            i = p
            continue
          }
        }
      }
      frame.expectOperand = true
      if (ch === '=' && i + 1 < len && source[i + 1] === '>') {
        i += 2
      }
      else if (source.startsWith('>>>=', i)) {
        i += 4
      }
      else if (source.startsWith('===', i) || source.startsWith('>>>', i) || source.startsWith('>>=', i) || source.startsWith('**=', i) || source.startsWith('&&=', i) || source.startsWith('||=', i)) {
        i += 3
      }
      else if (i + 1 < len && (source[i + 1] === '=' || ((ch === '>' || ch === '*' || ch === '&' || ch === '|') && source[i + 1] === ch))) {
        i += 2
      }
      else {
        i++
      }
      continue
    }

    // Numeric literals
    if (isDigit(code)) {
      afterTagClose = false
      frame.afterDot = false
      if (!frame.expectOperand)
        frame.ternaryDepth = 0
      i++
      while (i < len && (isIdentPart(source.charCodeAt(i)) || source[i] === '.')) {
        if ((source[i] === 'e' || source[i] === 'E') && i + 1 < len && (source[i + 1] === '+' || source[i + 1] === '-'))
          i += 2
        else
          i++
      }
      frame.expectOperand = false
      continue
    }

    // Identifiers and keywords
    if (isIdentPart(code) || code >= 128) {
      afterTagClose = false
      const wordStart = i
      i++
      while (i < len && (isIdentPart(source.charCodeAt(i)) || source.charCodeAt(i) >= 128))
        i++
      if (frame.afterDot) {
        frame.afterDot = false
        frame.expectOperand = false
        lastWord = ''
        continue
      }
      const word = source.slice(wordStart, i)
      const prevWord = lastWord
      lastWord = word
      if (frame.expectOperand) {
        if (TYPE_PREFIX_KEYWORDS.has(word)) {
          let p = i
          while (p < len && isWhitespace(source.charCodeAt(p)))
            p++
          if (p < len && canStartTypeOperand(source.charCodeAt(p)))
            i = p
          else
            frame.expectOperand = false
        }
        else if (!PREFIX_KEYWORDS.has(word)) {
          frame.expectOperand = false
        }
      }
      else if (BINARY_KEYWORDS.has(word)) {
        frame.expectOperand = true
      }
      else if (prevWord === 'async' && isArrowHead(source, i)) {
        // Single-parameter async arrow head (e.g. `ok ? async item => item.label:(fallback)`)
        frame.expectOperand = false
      }
      else {
        // Two adjacent operands with no JS operator between them (e.g. `a?b hover:(p-1)`)
        frame.ternaryDepth = 0
        frame.expectOperand = PREFIX_KEYWORDS.has(word)
      }
      continue
    }

    afterTagClose = false
    frame.afterDot = false
    i++
  }

  return colons
}
