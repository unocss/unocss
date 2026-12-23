import type { CSSEntries, CSSEntriesInput, CSSObjectInput, CSSValue, CSSValueInput, DeepPartial, Rule, Shortcut, StaticRule, StaticShortcut } from '../types'
import { isString } from './basic'

export function normalizeCSSEntries(obj: string | CSSEntriesInput | CSSObjectInput): string | CSSEntries {
  if (isString(obj))
    return obj
  if (Array.isArray(obj)) {
    const len = obj.length
    let hasNull = false
    for (let i = 0; i < len; i++) {
      if (obj[i][1] == null) {
        hasNull = true
        break
      }
    }
    if (!hasNull)
      return obj as CSSEntries
    const out: CSSEntries = []
    for (let i = 0; i < len; i++) {
      if (obj[i][1] != null)
        out.push(obj[i] as [string, string | number])
    }
    return out
  }
  const out: CSSEntries = []
  for (const key in obj) {
    if (Object.hasOwn(obj, key)) {
      const value = (obj as Record<string, any>)[key]
      if (value != null)
        out.push([key, value])
    }
  }
  return out
}

export function normalizeCSSValues(obj: CSSValueInput | string | (CSSValueInput | string)[]): (string | CSSEntries)[] {
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const item = obj[i]
      if (!Array.isArray(item) || Array.isArray(item[0])) {
        const out = Array.from({ length: obj.length }) as (string | CSSEntries)[]
        for (let j = 0; j < obj.length; j++)
          out[j] = normalizeCSSEntries(obj[j] as string | CSSValue)
        return out
      }
    }
    return [obj as CSSEntries]
  }
  return [
    normalizeCSSEntries(obj),
  ]
}

export function clearIdenticalEntries(entry: CSSEntries): CSSEntries {
  return entry.filter(([k, v], idx) => {
    // remove control keys
    if (k.startsWith('$$'))
      return false
    // remove identical entries
    for (let i = idx - 1; i >= 0; i--) {
      if (entry[i][0] === k && entry[i][1] === v)
        return false
    }
    return true
  })
}

export const VirtualKey = '__virtual_key__'
export function entriesToCss(arr?: CSSEntries) {
  if (arr == null)
    return ''
  const len = arr.length
  if (len === 0)
    return ''
  if (len === 1) {
    const entry = arr[0]
    const key = entry[0]
    const value = entry[1]
    if (value == null || typeof value === 'function' || (key.charCodeAt(0) === 36 && key.charCodeAt(1) === 36))
      return ''
    if (key === VirtualKey) {
      return value
        ? String(value)
        : ''
    }
    const strVal = typeof value === 'string'
      ? value
      : String(value)
    if (breaksOutOfDeclaration(strVal))
      return ''
    return `${key}:${strVal};`
  }

  let css = ''
  for (let idx = 0; idx < len; idx++) {
    const entry = arr[idx]
    const key = entry[0]
    const value = entry[1]
    if (value == null || typeof value === 'function' || (key.charCodeAt(0) === 36 && key.charCodeAt(1) === 36))
      continue

    // remove identical entries
    let duplicate = false
    for (let i = idx - 1; i >= 0; i--) {
      if (arr[i][0] === key && arr[i][1] === value) {
        duplicate = true
        break
      }
    }
    if (duplicate)
      continue

    if (key === VirtualKey) {
      if (value)
        css += value
      continue
    }
    const strVal = typeof value === 'string'
      ? value
      : String(value)
    if (breaksOutOfDeclaration(strVal))
      continue
    css += `${key}:${strVal};`
  }
  return css
}

// A `{` or `}` outside a quoted string lets a value close its own rule and open
// a new one, injecting arbitrary CSS from untrusted content (theme values,
// arbitrary bracket values, ...). https://github.com/unocss/unocss/issues/5300
function breaksOutOfDeclaration(value: string) {
  if (!value.includes('{') && !value.includes('}'))
    return false
  let quote: string | undefined
  for (let i = 0; i < value.length; i++) {
    const c = value[i]
    if (quote) {
      if (c === '\\')
        i += 1
      else if (c === quote)
        quote = undefined
    }
    else if (c === '"' || c === '\'' || c === '`') {
      quote = c
    }
    else if (c === '{' || c === '}') {
      return true
    }
  }
  return false
}

export function isObject(item: any): item is Record<string, any> {
  return (item && typeof item === 'object' && !Array.isArray(item))
}

/**
 * Deep merge two objects
 */
export function mergeDeep<T>(original: T, patch: DeepPartial<T>, mergeArray = false): T {
  const o = original as any
  const p = patch as any

  if (Array.isArray(p)) {
    if (mergeArray && Array.isArray(p)) {
      return [
        ...o,
        ...p,
      ] as any
    }
    else {
      return [...p] as any
    }
  }

  const output = { ...o }
  if (isObject(o) && isObject(p)) {
    Object.keys(p).forEach((key) => {
      if (((isObject(o[key]) && isObject(p[key])) || (Array.isArray(o[key]) && Array.isArray(p[key]))))
        output[key] = mergeDeep(o[key], p[key], mergeArray)
      else
        Object.assign(output, { [key]: p[key] })
    })
  }
  return output
}

export function clone<T>(val: T): T {
  let k: any, out: any, tmp: any

  if (Array.isArray(val)) {
    out = Array.from({ length: k = val.length })

    while (k--) {
      tmp = val[k]
      out[k] = (tmp && typeof tmp === 'object')
        ? clone(tmp)
        : tmp
    }
    return out as any
  }

  if (Object.prototype.toString.call(val) === '[object Object]') {
    out = {} // null
    for (k in val) {
      if (k === '__proto__') {
        Object.defineProperty(out, k, {
          value: clone((val as any)[k]),
          configurable: true,
          enumerable: true,
          writable: true,
        })
      }
      else {
        tmp = (val as any)[k]

        out[k] = (tmp && typeof tmp === 'object')
          ? clone(tmp)
          : tmp
      }
    }
    return out
  }

  return val
}

export function isStaticRule(rule: Rule<any>): rule is StaticRule {
  return isString(rule[0])
}

export function isStaticShortcut(sc: Shortcut<any>): sc is StaticShortcut {
  return isString(sc[0])
}
