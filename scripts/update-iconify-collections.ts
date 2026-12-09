import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { x } from 'tinyexec'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const ICONIFY_COLLECTION = path.resolve(__dirname, '../packages-presets/preset-icons/src/collections.ts')
const ICONIFY_COLLECTIONS_URL = 'https://raw.githubusercontent.com/iconify/icon-sets/master/collections.json'

async function update() {
  try {
    const res = await fetch(ICONIFY_COLLECTIONS_URL)
    if (!res.ok)
      throw new Error(`Failed to fetch Iconify collections: ${res.status} ${res.statusText}`)

    const data: unknown = await res.json()
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error('Unexpected Iconify collections response format')

    const collections = Object.keys(data).sort()
    if (collections.length === 0)
      throw new Error('Fetched Iconify collections list is empty')

    await writeFile(
      ICONIFY_COLLECTION,
      `export default [\n${collections.map(name => `  '${name}',`).join('\n')}\n]\n`,
      'utf-8',
    )

    await x('eslint', ['--fix', '--no-ignore', ICONIFY_COLLECTION], { throwOnError: true })
  }
  catch (err) {
    console.error(err)
  }
}

update()
