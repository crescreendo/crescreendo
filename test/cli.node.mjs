import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import test from 'node:test'

const run = promisify(execFile)
const cli = fileURLToPath(new URL('../plugins/crescreendo/cli/', import.meta.url))
const env = { PATH: process.env.PATH }

test('the bundled CLI runs from the plugin with Node alone', async () => {
  const { stdout } = await run(process.execPath, [`${cli}dist/crescreendo.mjs`, '--help'], { env })
  assert.match(stdout, /^Crescreendo CLI: crescreendo <command>/)
  assert.match(stdout, /upload <workspace> --prepared/)
})

test('its image library runs on the WebAssembly build, with no native binary', async () => {
  const scoped = name => readdirSync(`${cli}node_modules/${name}`).map(entry => `${name}/${entry}`)
  const installed = readdirSync(`${cli}node_modules`).filter(name => !name.startsWith('.'))
    .flatMap(name => name.startsWith('@') ? scoped(name) : [name]).sort()
  assert.deepEqual(installed, ['@emnapi/runtime', '@img/colour', '@img/sharp-wasm32', 'detect-libc', 'semver', 'sharp', 'tslib'])
  const icon = fileURLToPath(new URL('../plugins/crescreendo/.claude-plugin/icon.png', import.meta.url))
  const script = `import sharp from 'sharp'; const m = await sharp(${JSON.stringify(icon)}).metadata(); const s = await sharp(${JSON.stringify(icon)}).resize(32).raw().toBuffer(); console.log(m.format, m.width, s.length > 0)`
  const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script], { cwd: cli, env })
  assert.match(stdout.trim(), /^png \d+ true$/)
})

test('the lockfile pins every package the plugin carries', () => {
  const lock = JSON.parse(readFileSync(`${cli}package-lock.json`, 'utf8'))
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path || entry.optional) continue
    const pkg = JSON.parse(readFileSync(`${cli}${path}/package.json`, 'utf8'))
    assert.equal(pkg.version, entry.version, path)
    assert.match(entry.integrity, /^sha512-/, path)
  }
})

test('the app runner project and the notices ship with the CLI', () => {
  for (const file of ['ios-runner/CrescreendoRunner.xcodeproj/project.pbxproj', 'THIRD_PARTY_NOTICES.md', 'LICENSE', 'README.md'])
    assert.ok(existsSync(`${cli}${file}`), file)
})
