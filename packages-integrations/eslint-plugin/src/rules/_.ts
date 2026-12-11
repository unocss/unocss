import type { run } from '../worker'
import { join } from 'node:path'
import { RuleCreator } from '@typescript-eslint/utils/eslint-utils'
import { createSyncFn } from 'synckit'
import { distDir } from '../dirs'

type SortValuelessAttributify = (
  configPath: string | undefined,
  action: 'sort-valueless-attributify',
  names: string[],
  id?: string,
) => string[]

export const syncAction = createSyncFn(join(distDir, 'worker.mjs')) as typeof run & SortValuelessAttributify

export const createRule = RuleCreator(
  () => 'https://unocss.dev/integrations/eslint#rules',
)
