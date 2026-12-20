const VSCODE_EXTENSION_HOST_ENTRYPOINT = 'vs/workbench/api/node/extensionHostProcess'

/**
 * Detect the VS Code **extension host** process and its children, such as the
 * UnoCSS language server. Both the local and the remote extension host are
 * started with this entry point, and child processes inherit it. It must not
 * match the integrated terminal, which may still expose `VSCODE_CWD`, or
 * Electron running in Node mode outside VS Code (`ELECTRON_RUN_AS_NODE`).
 *
 * @see https://github.com/microsoft/vscode/blob/main/src/vs/workbench/services/extensions/electron-browser/localProcessExtensionHost.ts
 * @see https://github.com/microsoft/vscode/blob/main/src/vs/server/node/extensionHostConnection.ts
 */
export function isVSCodeExtensionHostEnv(
  env: Record<string, string | undefined>,
): boolean {
  return env.VSCODE_ESM_ENTRYPOINT === VSCODE_EXTENSION_HOST_ENTRYPOINT
}

export function getEnvFlags() {
  // eslint-disable-next-line node/prefer-global/process
  const isNode = typeof process !== 'undefined' && process.stdout
  // eslint-disable-next-line node/prefer-global/process
  const isVSCode = isNode && isVSCodeExtensionHostEnv(process.env)
  // eslint-disable-next-line node/prefer-global/process
  const isESLint = isNode && !!process.env.ESLINT

  return {
    isNode,
    isVSCode,
    isESLint,
  }
}
