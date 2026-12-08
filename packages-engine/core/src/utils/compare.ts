const ZERO = 48
const NINE = 57
const BACKSLASH = 92

function isDigit(code: number) {
  return code >= ZERO && code <= NINE
}

function readNumber(input: string, start: number) {
  let end = start
  let value = 0
  while (end < input.length) {
    const code = input.charCodeAt(end)
    if (!isDigit(code))
      break
    value = value * 10 + (code - ZERO)
    end++
  }
  return { end, value }
}

/**
 * Compare by UTF-16 code unit with numeric runs, matching Tailwind's candidate order.
 * CSS escape backslashes are skipped so `.w-1\/2` sorts with `.w-1/2`, not after `.w-10`.
 */
export function compare(a: string, b: string) {
  let aIndex = 0
  let bIndex = 0

  while (aIndex < a.length && bIndex < b.length) {
    if (a.charCodeAt(aIndex) === BACKSLASH && aIndex + 1 < a.length)
      aIndex++
    if (b.charCodeAt(bIndex) === BACKSLASH && bIndex + 1 < b.length)
      bIndex++

    const aCode = a.charCodeAt(aIndex)
    const bCode = b.charCodeAt(bIndex)

    if (isDigit(aCode) && isDigit(bCode)) {
      const aRun = readNumber(a, aIndex)
      const bRun = readNumber(b, bIndex)

      if (aRun.value !== bRun.value)
        return aRun.value - bRun.value
      // Equal values with different text (`0123` vs `123`) still compare by text.
      if (aRun.end - aIndex !== bRun.end - bIndex) {
        return a.slice(aIndex, aRun.end) < b.slice(bIndex, bRun.end)
          ? -1
          : 1
      }
      aIndex = aRun.end
      bIndex = bRun.end
      continue
    }

    aIndex++
    bIndex++
    if (aCode !== bCode)
      return aCode - bCode
  }

  const rest = (a.length - aIndex) - (b.length - bIndex)
  if (rest)
    return rest

  // Escaped forms can tie; fall back to raw code units so distinct strings never compare equal.
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
