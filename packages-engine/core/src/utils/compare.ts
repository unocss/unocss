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
 * Compare two strings by UTF-16 code unit, treating a run of ASCII digits as a number.
 *
 * This is the order generated CSS is emitted in. It matches the comparator Tailwind CSS v4
 * uses for candidates, so utilities land in the same place there (`p-2` before `p-10`,
 * `p-[3px]` after literal values), and unlike `String#localeCompare` it never consults the
 * host's locale or its ICU build, which keeps the output identical across runtimes.
 *
 * The backslash of a CSS escape is skipped while comparing characters: selectors are compared in
 * their escaped form (`.w-1\/2`), and honouring the backslash as a character of its own would rank
 * `.w-1\/2` after `.w-10`, which makes the order intransitive. A run of digits is still read as
 * plain digits, so `w-1\/4` and `w-1in` compare their next character (as their candidates do).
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
      // Same value written differently, `0123` and `123`: keep a stable order by text
      if (aRun.end - aIndex !== bRun.end - bIndex)
        return a.slice(aIndex, aRun.end) < b.slice(bIndex, bRun.end) ? -1 : 1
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

  // Equal once the escapes are skipped (`.a\:` and `.a:`): fall back to the raw code units so two
  // distinct strings never tie and the emitted order cannot depend on the token order.
  if (a === b)
    return 0
  return a < b ? -1 : 1
}
