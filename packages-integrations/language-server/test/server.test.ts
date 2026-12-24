import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { afterEach, expect, it, vi } from 'vitest'
import { createMessageConnection, StreamMessageReader, StreamMessageWriter } from 'vscode-languageserver/node'

const transport = vi.hoisted(() => ({ reader: undefined as any, writer: undefined as any }))

vi.mock('vscode-languageserver/node', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vscode-languageserver/node')>()
  return {
    ...actual,
    createConnection: () => actual.createConnection(actual.ProposedFeatures.all, transport.reader, transport.writer),
  }
})

const cleanups: (() => Promise<void> | void)[] = []

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(cleanup => cleanup()))
  vi.resetModules()
})

async function startServer(
  register: (index: number) => 'accept' | 'reject' | 'hang' = () => 'accept',
  initialSettings: Record<string, unknown> = {},
  waitForInitialized = true,
) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'unocss-language-server-'))
  await writeFile(path.join(root, 'uno.config.mjs'), `export default { rules: [['probe', { color: '#ff0000' }], ['zorblet', { color: '#0000ff' }]] }\n`)
  const toServer = new PassThrough()
  const toClient = new PassThrough()
  transport.reader = new StreamMessageReader(toServer)
  transport.writer = new StreamMessageWriter(toClient)
  await import('../src/server')

  const client = createMessageConnection(new StreamMessageReader(toClient), new StreamMessageWriter(toServer))
  const watchers = {
    total: 0,
    rejected: 0,
    active: new Set<string>(),
    unregistered: new Set<string>(),
  }
  const pending: (() => void)[] = []
  client.onRequest('workspace/configuration', () => [initialSettings])
  client.onRequest('client/registerCapability', async ({ registrations }: { registrations: { id: string }[] }) => {
    watchers.total++
    const action = register(watchers.total)
    if (action === 'hang')
      return await new Promise<void>(done => pending.push(done))
    if (action === 'reject') {
      watchers.rejected++
      throw new Error('registration rejected')
    }
    for (const { id } of registrations)
      watchers.active.add(id)
  })
  client.onRequest('client/unregisterCapability', ({ unregisterations }: { unregisterations: { id: string }[] }) => {
    for (const { id } of unregisterations) {
      watchers.active.delete(id)
      watchers.unregistered.add(id)
    }
  })
  client.listen()
  cleanups.push(async () => {
    pending.splice(0).forEach(done => done())
    await vi.waitFor(() => {
      expect(watchers.active.size + watchers.unregistered.size + watchers.rejected).toBe(watchers.total)
      expect(watchers.active.size).toBeLessThanOrEqual(1)
    }, { timeout: 5000 })
    client.dispose()
    toServer.end()
    toClient.end()
    await rm(root, { recursive: true, force: true })
  })

  const rootUri = pathToFileURL(root).href
  await client.sendRequest('initialize', {
    processId: null,
    rootUri,
    workspaceFolders: [
      { uri: rootUri, name: 'test' },
    ],
    capabilities: {
      workspace: {
        didChangeWatchedFiles: { dynamicRegistration: true },
      },
    },
  })
  await client.sendNotification('initialized', {})
  if (waitForInitialized)
    await vi.waitFor(() => expect(watchers.total).toBeGreaterThan(0), { timeout: 10_000 })

  return { client, root, watchers }
}

it('recomputes matched positions after settings change', async () => {
  const { client, root } = await startServer()
  const uri = pathToFileURL(path.join(root, 'view.tsx')).href
  const text = 'const probe = 1\nexport const view = <div className="probe" />\n'
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri,
      languageId: 'typescriptreact',
      version: 1,
      text,
    },
  })
  const positions = async () => (await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri })).positions.length

  await vi.waitFor(async () => expect(await positions()).toBe(2), { timeout: 10_000 })
  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: { strictAnnotationMatch: true },
    },
  })

  await vi.waitFor(async () => expect(await positions()).toBe(1), { timeout: 5000 })
})

it.each([
  { colorPreview: true, colors: 2 },
  { colorPreview: false, colors: 0 },
])('answers requests sent while the config is still loading (colorPreview: $colorPreview)', async ({ colorPreview, colors }) => {
  const { client, root } = await startServer(undefined, { colorPreview }, false)
  const uri = pathToFileURL(path.join(root, 'view.tsx')).href
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri,
      languageId: 'typescriptreact',
      version: 1,
      text: 'export const view = <div className="probe zorblet" />\n',
    },
  })

  // The editor only sends these once for a file that is already open on startup
  const [positions, count, documentColors] = await Promise.all([
    client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri }),
    client.sendRequest<{ count: number }>('unocss/getMatchedCount', { uri }),
    client.sendRequest<unknown[]>('textDocument/documentColor', {
      textDocument: { uri },
    }),
  ])
  expect(positions.positions).toHaveLength(2)
  expect(count.count).toBe(2)
  expect(documentColors).toHaveLength(colors)
})

it('keeps one config watcher registration when settings change twice', async () => {
  const { client, watchers } = await startServer()
  const settings = {
    settings: {
      unocss: { strictAnnotationMatch: true },
    },
  }

  await client.sendNotification('workspace/didChangeConfiguration', settings)
  await client.sendNotification('workspace/didChangeConfiguration', settings)

  await vi.waitFor(() => {
    expect(watchers.total).toBe(3)
    expect(watchers.active.size).toBe(1)
  }, { timeout: 5000 })
})

async function openDocument(client: Awaited<ReturnType<typeof startServer>>['client'], root: string, text: string) {
  const uri = pathToFileURL(path.join(root, 'view.tsx')).href
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri,
      languageId: 'typescriptreact',
      version: 1,
      text,
    },
  })
  return uri
}

async function fuzzyLabels(client: Awaited<ReturnType<typeof startServer>>['client'], uri: string, character: number) {
  const result = await client.sendRequest<{ items: { label: string }[] } | null>('textDocument/completion', {
    textDocument: { uri },
    position: { line: 0, character },
  })
  return result?.items.map(item => item.label) ?? []
}

it('keeps strict positions after a references request', async () => {
  const { client, root, watchers } = await startServer()
  const text = 'const probe = 1\nexport const view = <div className="probe" />\n'
  const uri = await openDocument(client, root, text)
  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: { strictAnnotationMatch: true },
    },
  })
  await vi.waitFor(() => expect(watchers.total).toBe(2), { timeout: 5000 })

  await client.sendRequest('textDocument/references', {
    textDocument: { uri },
    position: { line: 1, character: text.split('\n')[1].indexOf('probe') + 1 },
    context: { includeDeclaration: true },
  })

  expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri })).positions).toHaveLength(1)
})

it('applies later settings while a watcher registration is unanswered', async () => {
  const { client, root, watchers } = await startServer(index => index === 2
    ? 'hang'
    : 'accept')
  const text = 'export const view = <div className="zrbt" />\n'
  const uri = await openDocument(client, root, text)

  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: { strictAnnotationMatch: true },
    },
  })
  await vi.waitFor(() => expect(watchers.total).toBe(2), { timeout: 5000 })
  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: {
        autocomplete: { matchType: 'fuzzy' },
      },
    },
  })

  await vi.waitFor(async () => {
    expect(watchers.total).toBe(3)
    expect(watchers.active.size).toBe(1)
    expect(await fuzzyLabels(client, uri, text.indexOf('zrbt"') + 4)).toContain('zorblet')
  }, { timeout: 5000 })
})

it('applies settings and keeps a watcher when a registration is rejected', async () => {
  const { client, root, watchers } = await startServer(index => index === 2
    ? 'reject'
    : 'accept')
  const text = 'export const view = <div className="zrbt" />\n'
  const uri = await openDocument(client, root, text)
  await vi.waitFor(async () => expect(await fuzzyLabels(client, uri, text.indexOf('zrbt"') + 4)).not.toContain('zorblet'), { timeout: 10_000 })

  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: {
        autocomplete: { matchType: 'fuzzy' },
      },
    },
  })

  await vi.waitFor(async () => {
    expect(watchers.total).toBe(2)
    expect(watchers.active.size).toBe(1)
    expect(await fuzzyLabels(client, uri, text.indexOf('zrbt"') + 4)).toContain('zorblet')
  }, { timeout: 5000 })
})

it('returns current completion colors after a request during startup and after a config reload', async () => {
  const { client, root } = await startServer(undefined, {}, false)
  const text = 'export const view = <div className="prob" />\n'
  const uri = await openDocument(client, root, text)
  const complete = () => client.sendRequest<{ items: { label: string, documentation?: string }[] } | null>('textDocument/completion', {
    textDocument: { uri },
    position: { line: 0, character: text.indexOf('prob"') + 4 },
  })
  const color = async () => (await complete())?.items.find(item => item.label === 'probe')?.documentation

  // The config can still be loading, so this answer can be empty.
  await complete()
  // This request waits for the config.
  await client.sendRequest('unocss/getMatchedCount', { uri })
  expect(await color()).toBe('#ff0000')
  expect(await color()).toBe('#ff0000')

  // Node caches the native `.mjs` import, so the changed config is a `.ts` file.
  await rm(path.join(root, 'uno.config.mjs'))
  await writeFile(path.join(root, 'uno.config.ts'), `export default { rules: [['probe', { color: '#00ff00' }]] }\n`)
  expect(await client.sendRequest('unocss/reloadConfig')).toEqual({ success: true })
  expect(await color()).toBe('#00ff00')
})

it('disables completion, hover, color, positions, count, and references for files matched by exclude', async () => {
  const { client, root } = await startServer()
  const scssUri = pathToFileURL(path.join(root, 'src', 'styles', 'theme.scss')).href
  const tsxUri = pathToFileURL(path.join(root, 'src', 'App.tsx')).href
  const scssText = '.card { @apply probe; }\n'
  const tsxText = 'export const App = () => <div className="probe" />\n'

  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri: scssUri,
      languageId: 'scss',
      version: 1,
      text: scssText,
    },
  })
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri: tsxUri,
      languageId: 'typescriptreact',
      version: 1,
      text: tsxText,
    },
  })

  const probeEnd = scssText.indexOf('probe') + 'probe'.length
  const probeMid = scssText.indexOf('probe') + 1

  // Baseline before exclude is configured: scss file receives language-server features
  await vi.waitFor(async () => {
    expect(await fuzzyLabels(client, scssUri, probeEnd)).toContain('probe')
    expect(await client.sendRequest('textDocument/hover', {
      textDocument: { uri: scssUri },
      position: { line: 0, character: probeMid },
    })).not.toBeNull()
    expect((await client.sendRequest<unknown[]>('textDocument/documentColor', {
      textDocument: { uri: scssUri },
    })).length).toBeGreaterThan(0)
    expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: scssUri })).positions).toHaveLength(1)
    expect((await client.sendRequest<{ count: number }>('unocss/getMatchedCount', { uri: scssUri })).count).toBeGreaterThan(0)
  }, { timeout: 10_000 })

  // Exclude *.scss and *.css (issue #4842)
  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: {
        exclude: ['*.scss', '*.css'],
      },
    },
  })

  await vi.waitFor(async () => {
    expect(await client.sendRequest('textDocument/completion', {
      textDocument: { uri: scssUri },
      position: { line: 0, character: probeEnd },
    })).toBeNull()
    expect(await client.sendRequest('textDocument/hover', {
      textDocument: { uri: scssUri },
      position: { line: 0, character: probeMid },
    })).toBeNull()
    expect(await client.sendRequest('textDocument/documentColor', {
      textDocument: { uri: scssUri },
    })).toEqual([])
    expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: scssUri })).positions).toEqual([])
    expect((await client.sendRequest<{ count: number }>('unocss/getMatchedCount', { uri: scssUri })).count).toBe(0)
    expect(await client.sendRequest('textDocument/references', {
      textDocument: { uri: scssUri },
      position: { line: 0, character: probeMid },
      context: { includeDeclaration: true },
    })).toBeNull()
  }, { timeout: 5000 })

  // Non-excluded files continue to work
  expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: tsxUri })).positions).toHaveLength(1)

  // Clearing exclude re-enables features on the scss file
  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: { unocss: {} },
  })

  await vi.waitFor(async () => {
    expect(await fuzzyLabels(client, scssUri, probeEnd)).toContain('probe')
    expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: scssUri })).positions).toHaveLength(1)
  }, { timeout: 5000 })
})

it('restricts language-server features to files matched by include', async () => {
  const { client, root } = await startServer()
  const includedUri = pathToFileURL(path.join(root, 'src', 'Included.tsx')).href
  const ignoredUri = pathToFileURL(path.join(root, 'other', 'Ignored.tsx')).href
  const text = 'export const View = () => <div className="probe" />\n'

  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri: includedUri,
      languageId: 'typescriptreact',
      version: 1,
      text,
    },
  })
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri: ignoredUri,
      languageId: 'typescriptreact',
      version: 1,
      text,
    },
  })

  await client.sendNotification('workspace/didChangeConfiguration', {
    settings: {
      unocss: {
        include: ['src'],
      },
    },
  })

  await vi.waitFor(async () => {
    expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: includedUri })).positions).toHaveLength(1)
    expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: ignoredUri })).positions).toEqual([])
    expect(await client.sendRequest('textDocument/completion', {
      textDocument: { uri: ignoredUri },
      position: { line: 0, character: text.indexOf('probe') + 5 },
    })).toBeNull()
  }, { timeout: 5000 })
})

it('applies initial exclude settings from workspace configuration on startup', async () => {
  const { client, root } = await startServer(undefined, {
    exclude: ['*.scss', '*.css'],
  })
  const cssUri = pathToFileURL(path.join(root, 'styles', 'app.css')).href
  const cssText = '.card { @apply probe; }\n'
  await client.sendNotification('textDocument/didOpen', {
    textDocument: {
      uri: cssUri,
      languageId: 'css',
      version: 1,
      text: cssText,
    },
  })

  expect(await client.sendRequest('textDocument/completion', {
    textDocument: { uri: cssUri },
    position: { line: 0, character: cssText.indexOf('probe') + 5 },
  })).toBeNull()
  expect((await client.sendRequest<{ positions: unknown[] }>('unocss/getMatchedPositions', { uri: cssUri })).positions).toEqual([])
  expect((await client.sendRequest<{ count: number }>('unocss/getMatchedCount', { uri: cssUri })).count).toBe(0)
})
