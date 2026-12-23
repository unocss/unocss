/* eslint-disable no-console, antfu/no-top-level-await */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { build } from 'vite'
import { dir, targets } from './meta.mjs'

const result = {}
const date = new Date().toISOString()

function BuildTimePlugin(name) {
  let start = 0

  return {
    name: 'time-log',
    apply: 'build',
    buildStart() {
      start = performance.now()
    },
    closeBundle() {
      result[name].time = performance.now() - start
    },
  }
}

console.log('warming up...')
for (let i = 0; i < 10; i++)
  await run('none')

targets.sort(() => Math.random() - 0.5)

for (let i = 0; i < targets.length; i++) {
  const name = targets[i]
  console.log(`- ${name}`)
  result[name] = { index: i, name, date }
  await run(name, true)
}

async function run(target, bench = false) {
  const cwd = join(dir, 'fixtures', target)
  process.chdir(cwd)
  await build({
    root: cwd,
    logLevel: 'silent',
    build: {
      minify: false,
    },
    plugins: bench
      ? [
          BuildTimePlugin(target),
        ]
      : [],
  })
}

const full = JSON.parse(await readFile(`${dir}/result.json`, 'utf-8')) || []

full.push(...Object.values(result))

await writeFile(`${dir}/result.json`, JSON.stringify(full, null, 2))
