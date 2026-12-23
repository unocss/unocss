export function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') // $& means the whole matched string
}

// https://drafts.csswg.org/cssom/#serialize-an-identifier

/**
 * CSS Selector Escape
 */
export function escapeSelector(str: string): string {
  const length = str.length
  if (length === 0)
    return ''

  const firstCodeUnit = str.charCodeAt(0)
  let result = ''
  let lastIndex = 0

  for (let index = 0; index < length; index++) {
    const codeUnit = str.charCodeAt(index)

    // Fast path: characters that never need escaping except for position-dependent rules below
    if (
      codeUnit >= 0x0080
      || codeUnit === 0x005F // _
      || (codeUnit >= 0x0041 && codeUnit <= 0x005A) // A-Z
      || (codeUnit >= 0x0061 && codeUnit <= 0x007A) // a-z
    ) {
      continue
    }

    if (codeUnit === 0x002D) { // -
      if (index === 0 && length === 1) {
        return '\\-'
      }
      continue
    }

    if (codeUnit >= 0x0030 && codeUnit <= 0x0039) { // 0-9
      if (index === 0 || (index === 1 && firstCodeUnit === 0x002D)) {
        if (lastIndex < index)
          result += str.slice(lastIndex, index)
        result += `\\${codeUnit.toString(16)} `
        lastIndex = index + 1
      }
      continue
    }

    if (lastIndex < index)
      result += str.slice(lastIndex, index)

    // If the character is NULL (U+0000), then the REPLACEMENT CHARACTER (U+FFFD).
    if (codeUnit === 0x0000) {
      result += '\uFFFD'
    }
    else if (codeUnit === 37) { // %
      result += '\\%'
    }
    else if (codeUnit === 44) { // ,
      result += '\\,'
    }
    else if ((codeUnit >= 0x0001 && codeUnit <= 0x001F) || codeUnit === 0x007F) {
      result += `\\${codeUnit.toString(16)} `
    }
    else {
      result += `\\${str.charAt(index)}`
    }
    lastIndex = index + 1
  }

  if (lastIndex === 0)
    return str
  return lastIndex < length
    ? result + str.slice(lastIndex)
    : result
}

export const e = escapeSelector
