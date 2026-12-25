import type { UnocssAutocomplete } from '@unocss/autocomplete'
import type { SuggestResult, UnocssPluginContext, UnoGenerator, UserConfig } from '@unocss/core'
import type { CompletionItem, CompletionList, CompletionParams, Connection, TextDocuments } from 'vscode-languageserver'
import type { TextDocument } from 'vscode-languageserver-textdocument'
import type { ContextManager } from '../core/context'
import type { ServerSettings } from '../types'
import { fileURLToPath } from 'node:url'
import { createAutocomplete } from '@unocss/autocomplete'
import { CompletionItemKind } from 'vscode-languageserver'
import { STYLE_BLOCK_ID_RE, STYLE_BLOCK_RE } from '#integration/constants'
import { isCssId } from '#integration/utils'
import { getSuggestionColor } from '../core/suggestion-color'
import { parseColorToRGBA } from '../utils/color'
import { getPrettiedCSS, getPrettiedMarkdown } from '../utils/css'
import { isVueWithPug, shouldProvideAutocomplete } from '../utils/position'

const themeFnArgRE = /(?<![-\w])theme\(\s*(['"])([^'"()]*)$/

function isInCssContext(code: string, id: string, offset: number) {
  if (isCssId(id))
    return true
  if (!STYLE_BLOCK_ID_RE.test(id))
    return false
  for (const match of code.matchAll(STYLE_BLOCK_RE)) {
    const start = match.index
    if (start !== undefined && offset > start && offset < start + match[0].length)
      return true
  }
  return false
}

function getThemeCompletions(
  uno: UnoGenerator,
  doc: TextDocument,
  code: string,
  id: string,
  offset: number,
  maxItems: number,
): CompletionList | null | undefined {
  if (!isInCssContext(code, id, offset))
    return undefined

  const match = code.slice(0, offset).match(themeFnArgRE)
  if (!match)
    return undefined

  const rawInput = match[2]
  if (rawInput.includes('/'))
    return null

  const lastDot = rawInput.lastIndexOf('.')
  const parentPath = lastDot === -1
    ? []
    : rawInput.slice(0, lastDot).split('.')
  if (parentPath.some(key => !key))
    return null

  const prefix = lastDot === -1
    ? rawInput
    : rawInput.slice(lastDot + 1)

  let target: unknown = uno.config.theme
  for (const key of parentPath) {
    if (!target || typeof target !== 'object' || Array.isArray(target) || !Object.hasOwn(target, key))
      return null
    target = (target as Record<string, unknown>)[key]
  }
  if (!target || typeof target !== 'object' || Array.isArray(target))
    return null

  const range = {
    start: doc.positionAt(offset - prefix.length),
    end: doc.positionAt(offset),
  }

  const allItems: CompletionItem[] = []
  for (const [key, value] of Object.entries(target)) {
    if (!key.startsWith(prefix))
      continue

    if (typeof value === 'string') {
      const isColor = parseColorToRGBA(value) !== undefined
      const item: CompletionItem = {
        label: key,
        kind: isColor ? CompletionItemKind.Color : CompletionItemKind.Value,
        detail: value,
        textEdit: {
          range,
          newText: key,
        },
      }
      if (isColor)
        item.documentation = value
      allItems.push(item)
    }
    else if (value && typeof value === 'object' && !Array.isArray(value)) {
      const defaultValue = (value as Record<string, unknown>).DEFAULT
      allItems.push({
        label: key,
        kind: CompletionItemKind.Property,
        ...(typeof defaultValue === 'string'
          ? { detail: defaultValue }
          : {}),
        textEdit: {
          range,
          newText: key,
        },
      })
    }
  }

  if (!allItems.length)
    return null

  const isIncomplete = allItems.length > maxItems
  return {
    isIncomplete,
    items: isIncomplete
      ? allItems.slice(0, maxItems)
      : allItems,
  }
}

const autoCompletes = new Map<UnocssPluginContext, UnocssAutocomplete>()

function getAutocomplete(ctx: UnocssPluginContext, matchType: 'prefix' | 'fuzzy', classAttributes: string[]) {
  const cached = autoCompletes.get(ctx)
  if (cached)
    return cached

  const autocomplete = createAutocomplete(ctx.uno, {
    matchType,
    classAttributes,
    throwErrors: false,
  })

  autoCompletes.set(ctx, autocomplete)
  return autocomplete
}

export function resetAutoCompleteCache(ctx?: UnocssPluginContext<UserConfig<any>>) {
  if (ctx)
    autoCompletes.delete(ctx)
  else
    autoCompletes.clear()
}

async function getSuggestionResult({
  ctx,
  code,
  id,
  offset,
  matchType,
  classAttributes,
}: {
  ctx: UnocssPluginContext
  code: string
  id: string
  offset: number
  matchType: 'prefix' | 'fuzzy'
  classAttributes: string[]
}) {
  const isPug = isVueWithPug(code, id)
  if (!ctx.filter(code, id) && !isCssId(id) && !isPug)
    return null

  const autoComplete = getAutocomplete(ctx, matchType, classAttributes)

  let result: SuggestResult | undefined

  if (isPug) {
    const textBeforeCursor = code.substring(0, offset)
    const dotMatch = textBeforeCursor.match(/\.[-\w]*$/)

    if (dotMatch) {
      const matched = dotMatch[0].substring(1)
      const suggestions = await autoComplete.suggest(matched || '')

      if (suggestions.length) {
        result = {
          suggestions: suggestions.map(v => [v, v] as [string, string]),
          resolveReplacement: (suggestion: string) => ({
            start: offset - (matched?.length || 0),
            end: offset,
            replacement: suggestion,
          }),
        }
      }
    }
    else {
      result = await autoComplete.suggestInFile(code, offset)
    }
  }
  else {
    result = await autoComplete.suggestInFile(code, offset)
  }

  return result
}

export function registerCompletion(
  connection: Connection,
  documents: TextDocuments<TextDocument>,
  getContextManager: () => ContextManager | undefined,
  getSettings: () => ServerSettings,
) {
  connection.onCompletion(async (params: CompletionParams) => {
    const settings = getSettings()
    const contextManager = getContextManager()
    if (!contextManager)
      return null

    const doc = documents.get(params.textDocument.uri)
    if (!doc)
      return null

    const id = fileURLToPath(params.textDocument.uri)
    if (!contextManager.isTarget(id))
      return null

    const code = doc.getText()
    if (!code)
      return null

    const ctx = await contextManager.resolveClosestContext(code, id)
    if (!ctx)
      return null

    const offset = doc.offsetAt(params.position)

    if (settings.autocompleteStrict && !shouldProvideAutocomplete(code, id, offset))
      return null

    const themeCompletions = getThemeCompletions(ctx.uno, doc, code, id, offset, settings.autocompleteMaxItems)
    if (themeCompletions !== undefined)
      return themeCompletions

    try {
      const result = await getSuggestionResult({
        ctx,
        code,
        id,
        offset,
        matchType: settings.autocompleteMatchType,
        classAttributes: settings.autocompleteClassAttributes ?? [],
      })

      if (!result || !result.suggestions.length)
        return null

      const suggestions = result.suggestions.slice(0, settings.autocompleteMaxItems)

      const items: CompletionItem[] = []
      for (let i = 0; i < suggestions.length; i++) {
        const [value, label] = suggestions[i]
        const colorString = await getSuggestionColor(ctx.uno, value)
        const resolved = result.resolveReplacement(value)

        const item: CompletionItem = {
          label,
          kind: colorString ? CompletionItemKind.Color : CompletionItemKind.EnumMember,
          sortText: colorString
            ? (/-\d$/.test(label)
                ? '1'
                : '2')
            : undefined,
          data: {
            value,
            uri: params.textDocument.uri,
          },
          textEdit: {
            range: {
              start: doc.positionAt(resolved.start),
              end: doc.positionAt(resolved.end),
            },
            newText: resolved.replacement,
          },
        }

        if (colorString) {
          item.documentation = colorString
        }

        items.push(item)
      }

      return {
        isIncomplete: true,
        items,
      }
    }
    catch {
      return null
    }
  })

  connection.onCompletionResolve(async (item: CompletionItem) => {
    if (!item.data?.uri || !item.data?.value)
      return item

    const settings = getSettings()
    const contextManager = getContextManager()
    if (!contextManager)
      return item

    const id = fileURLToPath(item.data.uri)
    const doc = documents.get(item.data.uri)
    if (!doc)
      return item

    const code = doc.getText()
    const ctx = await contextManager.resolveClosestContext(code, id)
    if (!ctx)
      return item

    const remToPxRatio = settings.remToPxPreview
      ? settings.remToPxRatio
      : -1

    if (item.kind === CompletionItemKind.Color) {
      item.detail = await (await getPrettiedCSS(ctx.uno, item.data.value, remToPxRatio)).prettified
    }
    else {
      item.documentation = {
        kind: 'markdown',
        value: await getPrettiedMarkdown(ctx.uno, item.data.value, remToPxRatio),
      }
    }

    return item
  })
}
