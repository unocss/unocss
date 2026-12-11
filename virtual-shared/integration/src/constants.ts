export const INCLUDE_COMMENT = '@unocss-include'
export const IGNORE_COMMENT = '@unocss-ignore'
export const INCLUDE_COMMENT_IDE = '@unocss-ide-include'
export const CSS_PLACEHOLDER = '@unocss-placeholder'
export const SKIP_START_COMMENT = '@unocss-skip-start'
export const SKIP_END_COMMENT = '@unocss-skip-end'
// eslint-disable-next-line regexp/no-super-linear-backtracking, regexp/no-useless-lazy, regexp/optimal-quantifier-concatenation
export const SKIP_COMMENT_RE = new RegExp(`(\/\/\\s*?${SKIP_START_COMMENT}\\s*?|\\/\\*\\s*?${SKIP_START_COMMENT}\\s*?\\*\\/|<!--\\s*?${SKIP_START_COMMENT}\\s*?-->)[\\s\\S]*?(\/\/\\s*?${SKIP_END_COMMENT}\\s*?|\\/\\*\\s*?${SKIP_END_COMMENT}\\s*?\\*\\/|<!--\\s*?${SKIP_END_COMMENT}\\s*?-->)`, 'g')
// Matches <style>...</style> blocks (excluding self-closing <style ... />) in SFCs and HTML.
// The body may not contain another `<style` opener, so a `<style>` mentioned earlier (in a comment or string)
// cannot start a match that runs through the script and template up to the real block's `</style>`.
export const STYLE_BLOCK_RE = /<style(?:\s[^>]*)?(?<!\/)>(?:(?!<style[\s/>])[\s\S])*?<\/style\s*>/gi
export const STYLE_BLOCK_ID_RE = /\.(?:vue|svelte|astro|html|htm)(?:[?#].*)?$/i

export const VIRTUAL_ENTRY_ALIAS = [
  /^(?:virtual:)?uno(?::(.+))?\.css(\?.*)?$/,
]
export const LAYER_MARK_ALL = '__ALL__'

export const quotedArbitraryValuesRE
  = /(?:[\w&:[\].(-]|\[\S{1,64}=\S{1,64}\]){1,64}\[\\?['"]?\S{1,64}?['"]\](?:\)?\])?[\w:-]{0,64}/g

export const arbitraryPropertyRE
  = /\[(\\\W|[\w-]){1,64}:[^\s:]{0,64}?("\S{1,64}?"|'\S{1,64}?'|`\S{1,64}?`|[^\s:]{1,64}?)[^\s:]{0,64}?\)?\]/g
