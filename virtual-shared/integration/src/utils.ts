import { cssIdRE } from '@unocss/core'
import { SKIP_COMMENT_RE, STYLE_BLOCK_ID_RE, STYLE_BLOCK_RE } from './constants'

/**
 * Strip skipped comment regions, and `<style>` blocks in SFC/HTML files, before running extractors
 * so CSS rules and directives (e.g. `@apply`) are not emitted as global utilities.
 */
export function stripExtractIgnored(code: string, id?: string) {
  let result = code.replace(SKIP_COMMENT_RE, '')
  if (id && STYLE_BLOCK_ID_RE.test(id))
    result = result.replace(STYLE_BLOCK_RE, '')
  return result
}

export function getPath(id: string) {
  return id.replace(/\?.*$/, '')
}

/**
 * Split a virtual entry id into its file name and query
 * (`\0/@unocss/entry.css?inline` -> `{ filename: 'entry.css', query: '?inline' }`).
 */
export function splitEntryId(id: string) {
  const [pathname, ...query] = id.split('?')
  return {
    filename: pathname.split(/[/\\]/).pop() || '',
    query: query.length
      ? `?${query.join('?')}`
      : '',
  }
}

export function isCssId(id: string) {
  return cssIdRE.test(id)
}

export function hash(str: string) {
  let i
  let l
  let hval = 0x811C9DC5

  for (i = 0, l = str.length; i < l; i++) {
    hval ^= str.charCodeAt(i)
    hval += (hval << 1) + (hval << 4) + (hval << 7) + (hval << 8) + (hval << 24)
  }
  return (`00000${(hval >>> 0).toString(36)}`).slice(-6)
}

export function transformSkipCode(code: string, map: Map<string, string>, SKIP_RULES_RE: RegExp, keyFlag: string) {
  for (const item of Array.from(code.matchAll(SKIP_RULES_RE))) {
    if (item != null) {
      const matched = item[0]
      const withHashKey = `${keyFlag}${hash(matched)}`
      map.set(withHashKey, matched)
      code = code.replace(matched, withHashKey)
    }
  }

  return code
}

export function restoreSkipCode(code: string, map: Map<string, string>) {
  for (const [withHashKey, matched] of map.entries())
    code = code.replaceAll(withHashKey, matched)

  return code
}

// https://github.com/dsblv/string-replace-async/blob/main/index.js
export function replaceAsync(string: string, searchValue: RegExp, replacer: (...args: string[]) => Promise<string>) {
  try {
    if (typeof replacer === 'function') {
      const values: Promise<string>[] = []
      String.prototype.replace.call(string, searchValue, (...args) => {
        values.push(replacer(...args))
        return ''
      })
      return Promise.all(values).then((resolvedValues) => {
        return String.prototype.replace.call(string, searchValue, () => {
          return resolvedValues.shift() || ''
        })
      })
    }
    else {
      return Promise.resolve(
        String.prototype.replace.call(string, searchValue, replacer),
      )
    }
  }
  catch (error) {
    return Promise.reject(error)
  }
}
