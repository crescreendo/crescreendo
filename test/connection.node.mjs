import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

/** The one production endpoint every install path names. */
const MCP_URL = 'https://mcp.crescreendo.com/mcp'
// In this source tree the public repository is a folder beside the skills; in the public repository it is the root.
const source = existsSync(new URL('../screenshots-skill/SKILL.md', import.meta.url))
const root = source ? new URL('../public-repository/', import.meta.url) : new URL('../', import.meta.url)
const plugin = 'plugins/crescreendo/'
// The new-design skill carries the connection and transfer guides the other skills point to.
const skill = source ? new URL('../screenshots-skill/', import.meta.url) : new URL(`${plugin}skills/appstore-screenshots/`, root)
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const text = (base, path) => readFileSync(new URL(path, base), 'utf8')

test('both plugins and marketplaces use the same endpoint and identity', () => {
  const versions = new Set()
  for (const host of ['codex', 'claude']) {
    const p = json(`${plugin}.${host}-plugin/plugin.json`)
    assert.equal(p.name, 'crescreendo')
    assert.match(p.version, /^\d+\.\d+\.\d+$/)
    versions.add(p.version)
    assert.equal(p.license, 'MIT')
  }
  // Antigravity installs the repository root as its plugin: the same skills, the same server (2026-12-19 owner).
  const antigravity = json('.antigravity-plugin/plugin.json')
  assert.equal(antigravity.name, 'crescreendo')
  versions.add(antigravity.version)
  assert.deepEqual(antigravity.skills, [`./${plugin}skills`])
  assert.ok(existsSync(new URL(antigravity.logo, root)))
  assert.deepEqual(json('mcp_config.json'), { mcpServers: { crescreendo: { serverUrl: MCP_URL } } })
  // One release: every host installs the same version.
  assert.equal(versions.size, 1)
  assert.deepEqual(json(`${plugin}.mcp.json`), { mcpServers: { crescreendo: { type: 'http', url: MCP_URL } } })
  const codex = json('.agents/plugins/marketplace.json')
  const claude = json('.claude-plugin/marketplace.json')
  assert.equal(codex.name, 'crescreendo'); assert.equal(claude.name, codex.name)
  assert.equal(codex.plugins[0].source.path, './plugins/crescreendo')
  assert.equal(claude.plugins[0].source, codex.plugins[0].source.path)
  assert.ok(text(skill, 'agents/openai.yaml').includes(MCP_URL))
})

// Keep executable helpers in the bundled CLI. Each skill uses the same connection.
test('the skills ship no scripts and share the plugin endpoint', () => {
  for (const [dir, name] of [['screenshots-skill', 'appstore-screenshots'], ['localize-skill', 'appstore-localize']]) {
    const folder = source ? new URL(`../${dir}/`, import.meta.url) : new URL(`${plugin}skills/${name}/`, root)
    assert.equal(existsSync(new URL('scripts/', folder)), false)
    assert.ok(text(folder, 'agents/openai.yaml').includes(MCP_URL))
    assert.equal(text(folder, 'SKILL.md').match(/^name: (.+)$/m)?.[1], name)
  }
  const connection = text(skill, 'references/connection.md')
  for (const command of [`codex mcp add crescreendo --url ${MCP_URL}`, `claude mcp add --transport http --scope user crescreendo ${MCP_URL}`])
    assert.ok(connection.includes(command), command)
})

// The CLI ships inside the plugin (2026-12-14). A skill that fetched or built it elsewhere would be a
// download the user did not review.
test('the skills run the CLI the plugin carries and fetch no tools', () => {
  const tools = text(skill, 'references/tools.md')
  assert.ok(tools.includes('node <plugin folder>/cli/dist/crescreendo.mjs'))
  assert.doesNotMatch(tools, /git clone|npm (?:ci|install)|npx |public-cli\.js|github\.com/)
})
