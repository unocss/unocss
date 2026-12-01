export function searchUsageBoundary(
  line: string,
  index: number,
  attributify = true,
  classAttributes: string[] = [],
) {
  let start = index
  let end = index

  const regex = /[^\s>"'`;]/
  while (start && regex.test(line.charAt(start - 1))) --start
  while (end < line.length && regex.test(line.charAt(end))) ++end

  if (attributify) {
    return {
      content: line.slice(start, end),
      start,
      end,
    }
  }

  if (classAttributes.length && isInClassAttribute(line, start, classAttributes)) {
    return {
      content: line.slice(start, end),
      start,
      end,
    }
  }

  let temp = start - 1
  // match class="" or className="" or @apply
  const matchClassText = 'class'
  const matchClassNameText = 'className'
  const applyText = '@apply'
  while (temp > matchClassText.length && !/[="'{}><@;]/.test(line[temp--])) {
    // Continue to match attrName forward
  }
  if (line[temp + 1] === '@') {
    const data = line.slice(temp + 1, temp + applyText.length + 1)
    if (data === applyText) {
      return {
        content: line.slice(start, end),
        start,
        end,
      }
    }
  }
  if (line[temp] !== '=')
    return
  if (temp > matchClassNameText.length) {
    const data = line.slice(temp - matchClassNameText.length, temp)
    if (data === matchClassNameText) {
      return {
        content: line.slice(start, end),
        start,
        end,
      }
    }
  }
  if (temp > matchClassText.length) {
    const data = line.slice(temp - matchClassText.length, temp)
    if (data === matchClassText) {
      return {
        content: line.slice(start, end),
        start,
        end,
      }
    }
  }
}

/**
 * Whether the token starting at `start` is inside the value of one of `classAttributes`.
 * Scans backward from the token only, so the cost doesn't depend on the rest of the document.
 *
 * Supported: quoted values (`name="…"`, single quotes or backticks), whitespace around `=`,
 * and values wrapped in `{}` or nested quotes, like `name={"…"}` or `[name]="'…'"`.
 */
export function isInClassAttribute(line: string, start: number, classAttributes: string[]) {
  let i = start - 1
  // the closest delimiter, same as the one `searchUsageBoundary` stops at
  while (i >= 0 && !/[="'{}><@;]/.test(line[i]))
    --i
  // skip what wraps the value, up to the `=`
  while (i >= 0 && /[\s"'`{]/.test(line[i]))
    --i
  if (i < 0 || line[i] !== '=')
    return false
  --i
  while (i >= 0 && /\s/.test(line[i]))
    --i
  const end = i + 1
  while (i >= 0 && !/[\s"'`=<>]/.test(line[i]))
    --i
  return classAttributes.includes(line.slice(i + 1, end))
}

export function searchAttrKey(content: string, cursor: number) {
  const text = content.substring(0, cursor)
  if (/<\w[^>]*$/.test(text))
    // eslint-disable-next-line regexp/no-super-linear-backtracking
    return text.match(/\S+(?=\s*=(?:\s*["'])?[^"']*$)/)?.[0]
}

export function cartesian<T>(arr: T[][]): T[][] {
  return arr.reduce(
    (a, b) => {
      const ret: T[][] = []
      a.forEach((a) => {
        b.forEach((b) => {
          ret.push(a.concat([b]))
        })
      })
      return ret
    },
    [[]] as T[][],
  )
}
