import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentFilter } from '../src/utils/filter'

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('createDocumentFilter', () => {
  const root = path.resolve('/workspace/my (app)')

  it('allows all files when include and exclude are unset or empty', () => {
    const defaultFilter = createDocumentFilter(undefined, undefined, [root])
    const emptyFilter = createDocumentFilter([], ['', '  '], [root])

    expect(defaultFilter(path.join(root, 'src/styles/main.scss'))).toBe(true)
    expect(emptyFilter(path.join(root, 'src/styles/main.scss'))).toBe(true)
  })

  it('matches bare glob patterns such as *.scss and *.css at any depth', () => {
    const filter = createDocumentFilter(undefined, ['*.scss', '*.css'], [root])

    expect(filter(path.join(root, 'app.scss'))).toBe(false)
    expect(filter(path.join(root, 'src/styles/theme.scss'))).toBe(false)
    expect(filter(path.join(root, 'src/styles/nested/reset.css'))).toBe(false)
    expect(filter(path.join(root, 'src/App.tsx'))).toBe(true)
    expect(filter(path.join(root, 'src/App.vue'))).toBe(true)
  })

  it('accepts single string patterns and relative globs', () => {
    const single = createDocumentFilter(undefined, '*.css', [root])
    expect(single(path.join(root, 'src/a/b/site.css'))).toBe(false)
    expect(single(path.join(root, 'src/a/b/site.ts'))).toBe(true)

    const relativeGlob = createDocumentFilter(undefined, ['./src/styles/**', '**/*.scss'], [root])
    expect(relativeGlob(path.join(root, 'src/styles/theme.less'))).toBe(false)
    expect(relativeGlob(path.join(root, 'packages/ui/button.scss'))).toBe(false)
    expect(relativeGlob(path.join(root, 'src/components/Button.tsx'))).toBe(true)
  })

  it('matches directory paths without false prefix collisions', () => {
    const filter = createDocumentFilter(undefined, ['src/styles', 'legacy/'], [root])

    expect(filter(path.join(root, 'src/styles/main.css'))).toBe(false)
    expect(filter(path.join(root, 'src/styles/nested/a.scss'))).toBe(false)
    expect(filter(path.join(root, 'legacy/old.tsx'))).toBe(false)
    expect(filter(path.join(root, 'pkg/legacy/old.tsx'))).toBe(false)
    expect(filter(path.join(root, 'pkg/legacy'))).toBe(true)
    expect(filter(path.join(root, 'src/styles-extra/main.css'))).toBe(true)
    expect(filter(path.join(root, 'src/App.tsx'))).toBe(true)
  })

  it('matches bare directory names at any depth within the root, while keeping ./ root-relative', () => {
    const nestedRoot = path.resolve('/workspace/legacy/my (app)')
    const bareFilter = createDocumentFilter(undefined, ['legacy', 'node_modules'], [nestedRoot])

    expect(bareFilter(path.join(nestedRoot, 'legacy/a.tsx'))).toBe(false)
    expect(bareFilter(path.join(nestedRoot, 'pkg/legacy/a.tsx'))).toBe(false)
    expect(bareFilter(path.join(nestedRoot, 'node_modules/x/a.vue'))).toBe(false)
    expect(bareFilter(path.join(nestedRoot, 'pkg/node_modules/x/a.vue'))).toBe(false)
    expect(bareFilter(path.join(nestedRoot, 'pkg/legacy-extra/a.tsx'))).toBe(true)
    // Ancestor segments above the workspace root must not trigger a bare match.
    expect(bareFilter(path.join(nestedRoot, 'src/App.tsx'))).toBe(true)

    const rootRelativeFilter = createDocumentFilter(undefined, ['./legacy'], [nestedRoot])
    expect(rootRelativeFilter(path.join(nestedRoot, 'legacy/a.tsx'))).toBe(false)
    expect(rootRelativeFilter(path.join(nestedRoot, 'pkg/legacy/a.tsx'))).toBe(true)
  })

  it('applies negated patterns as subtractions in include and exclude', () => {
    const includeWithNegation = createDocumentFilter(['src/**', '!src/gen/**'], undefined, [root])
    expect(includeWithNegation(path.join(root, 'src/App.tsx'))).toBe(true)
    expect(includeWithNegation(path.join(root, 'src/gen/a.tsx'))).toBe(false)
    expect(includeWithNegation(path.join(root, 'other/a.tsx'))).toBe(false)

    const excludeOnlyNegation = createDocumentFilter(undefined, ['!*.tsx'], [root])
    expect(excludeOnlyNegation(path.join(root, 'src/App.tsx'))).toBe(true)
    expect(excludeOnlyNegation(path.join(root, 'App.tsx'))).toBe(true)
    expect(excludeOnlyNegation(path.join(root, 'src/styles/app.css'))).toBe(false)
    expect(excludeOnlyNegation(path.join(root, 'src/App.vue'))).toBe(false)

    const excludeWithNegation = createDocumentFilter(undefined, ['src/**', '!src/keep/**'], [root])
    expect(excludeWithNegation(path.join(root, 'src/a.tsx'))).toBe(false)
    expect(excludeWithNegation(path.join(root, 'src/keep/b.tsx'))).toBe(true)
    expect(excludeWithNegation(path.join(root, 'other/c.tsx'))).toBe(true)

    const literalWithNegation = createDocumentFilter(undefined, ['legacy', '!legacy/keep.tsx'], [root])
    expect(literalWithNegation(path.join(root, 'legacy/old.tsx'))).toBe(false)
    expect(literalWithNegation(path.join(root, 'pkg/legacy/old.tsx'))).toBe(false)
    expect(literalWithNegation(path.join(root, 'legacy/keep.tsx'))).toBe(true)

    const degenerateNegation = createDocumentFilter(undefined, ['!'], [root])
    expect(degenerateNegation(path.join(root, 'src/App.tsx'))).toBe(true)
  })

  it('matches absolute paths even when directory names contain parentheses', () => {
    const stylesDir = path.join(root, 'src/styles')
    const filter = createDocumentFilter(undefined, [stylesDir], [root])

    expect(filter(path.join(stylesDir, 'main.css'))).toBe(false)
    expect(filter(path.join(root, 'src/styles-extra/main.css'))).toBe(true)
  })

  it('matches bare filenames at any depth and normalizes backslashes', () => {
    const filter = createDocumentFilter(undefined, ['global.css', 'src\\generated\\**'], [root])

    expect(filter(path.join(root, 'src/styles/global.css'))).toBe(false)
    expect(filter(path.join(root, 'src/generated/tokens.ts'))).toBe(false)
    expect(filter(path.join(root, 'src/App.tsx'))).toBe(true)
  })

  it('supports include and gives exclude precedence over include', () => {
    const filter = createDocumentFilter(['src'], ['*.scss'], [root])

    expect(filter(path.join(root, 'src/App.tsx'))).toBe(true)
    expect(filter(path.join(root, 'src/styles/app.scss'))).toBe(false)
    expect(filter(path.join(root, 'other/App.tsx'))).toBe(false)
  })

  it('resolves symlinked roots and file paths consistently', async () => {
    const tempDir = await realpath(await mkdtemp(path.join(os.tmpdir(), 'unocss-filter-')))
    tempDirs.push(tempDir)
    const realRoot = path.join(tempDir, 'real')
    const linkRoot = path.join(tempDir, 'link')
    await mkdir(path.join(realRoot, 'src', 'styles'), { recursive: true })
    await symlink(realRoot, linkRoot)

    const filter = createDocumentFilter(['src'], ['src/styles'], [linkRoot])

    expect(filter(path.join(realRoot, 'src', 'App.tsx'))).toBe(true)
    expect(filter(path.join(realRoot, 'src', 'styles', 'app.css'))).toBe(false)
    expect(filter(path.join(linkRoot, 'src', 'styles', 'app.css'))).toBe(false)
  })
})
