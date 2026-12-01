// Sequential checks preserve comparable local measurements and avoid DB fixture races.
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
const phase = process.argv[2] || 'baseline'
if (!['baseline', 'after'].includes(phase)) throw new Error('Expected baseline or after')
const directory = `.data/final-technical-audit/${phase}`
await mkdir(directory, { recursive: true })
const results = []
for (const [name, args] of [
  ['test', ['--env-file-if-exists=.env', 'node_modules/vitest/vitest.mjs', 'run']],
  ['integration', ['--env-file-if-exists=.env', '--import', 'tsx', 'scripts/run-integration.ts']],
  ['typecheck', ['node_modules/nuxt/bin/nuxt.mjs', 'typecheck']],
  ['lint', ['node_modules/eslint/bin/eslint.js', '.']],
  ['build', ['node_modules/nuxt/bin/nuxt.mjs', 'build']],
]) {
  const start = Date.now()
  const log = createWriteStream(`${directory}/${name}.log`)
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { windowsHide: true, env: { ...process.env, PORTFOLIO_BUILD_DIR: `.data/qa-build/final-${phase}`, NUXT_IGNORE_LOCK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false })
    child.once('error', reject)
    child.once('exit', code => { log.end(); resolve(code) })
  })
  const result = { name, code, milliseconds: Date.now() - start }
  results.push(result)
  await writeFile(`${directory}/checks.json`, JSON.stringify(results, null, 2))
  console.log(JSON.stringify(result))
}
process.exitCode = results.some(result => result.code !== 0) ? 1 : 0
