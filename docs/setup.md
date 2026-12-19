# Setup

[README](../README.md)

Install the Crescreendo plugin for the AI you use. It brings two skills, the remote MCP
connection to `https://mcp.crescreendo.com/mcp` and the Crescreendo CLI the skills run.
Final rendering runs in the connected editor. Optional Simulator capture builds a local app runner with Xcode.

## Codex

```bash
codex plugin marketplace add crescreendo/crescreendo
codex plugin add crescreendo@crescreendo
```

Open the plugin in Codex and use **Connect**, then approve the AI connection in the
temporary editor. No Crescreendo account is needed to start. The plugin supplies the skills
and the server settings; do not also run `codex mcp add`. Start a new conversation if the
tools are not loaded.

## Claude Code

```bash
claude plugin marketplace add crescreendo/crescreendo
claude plugin install crescreendo@crescreendo --scope user
```

In Claude Code, open `/mcp`, select the plugin's Crescreendo server, and authenticate.
Restart the session if the skills or the server are missing. Ask in natural language or use
`/crescreendo:appstore-screenshots` for a new set or `/crescreendo:appstore-localize` for a
translation.
Do not also register a separate Crescreendo server.

## Antigravity

```bash
agy plugin install https://github.com/crescreendo/crescreendo
```

The repository root is the Antigravity plugin: the same two skills, the CLI and the server
in `mcp_config.json`. Open `/mcp`, choose the Crescreendo server marked as needing auth and
authenticate. Check what loaded with `agy plugin list`.

## Grok Build

```bash
grok plugin install crescreendo/crescreendo#plugins/crescreendo --trust
```

Grok Build reads the same plugin folder as Claude Code: the two skills, the CLI and the
server in `.mcp.json`. `--trust` lets it load them. Open `/mcps`, select the Crescreendo
server and press `i` to authenticate. Check what loaded with `grok plugin list`.

## Hermes Agent

```bash
hermes mcp add crescreendo --url https://mcp.crescreendo.com/mcp --auth oauth
hermes skills install crescreendo/crescreendo/plugins/crescreendo/skills/appstore-screenshots
```

Adding the server opens the sign-in; `hermes mcp login crescreendo` signs in again. Hermes
installs the skill and the guides it links, not the CLI, so local files can't be uploaded
from this install.

## Other AI apps

Any app that connects to a remote MCP server over streamable HTTP with OAuth can use
`https://mcp.crescreendo.com/mcp`, for example as a custom connector. Without the skills,
your AI works from the server's own guidance and each tool's description, and can't upload
local files.

## Access and first use

Ask your agent to check `get_capabilities` before using the cloud editor. A guest
connection is scoped to temporary work. For an original design, sign in and connect
the account that owns the app. Check that the app is visible through `list_apps`.
If you have no target yet, your agent can plan and compare locally. It can also
use an authorised recording to establish the app. With only a brief, it can
identify the screens you will need.

With an account and an app, your agent uploads the resources it needs, creates a draft
for that app and opens the returned editor URL. Keep that tab open while the AI renders
and checks the result. There is no sample-project, local-editor, or browser-download step.

You do not need to open Chrome beforehand. The agent reuses the draft's tab or opens
your browser using the host's tools. A remote/headless AI that cannot open a browser
on your computer instead provides the editor link. Reuse the browser that approved the
connection: the URL alone cannot open the document in another browser. OAuth uses one
callback popup; when blocked, finish in the same tab and reopen the returned editor URL.

**Save to project** asks you to sign in and then choose an existing app, an App Store
result or a manually named app. The document and its edits stay intact. Canceling sign-in
or save keeps the current work open.

## The CLI

The skills run `cli/dist/crescreendo.mjs` inside the installed plugin folder with
Node.js 20.19+. If your agent reports that the file is missing, reinstall the plugin.
To try it yourself, run `node <installed plugin folder>/cli/dist/crescreendo.mjs --help`.
What it contains and what it reads, writes and sends are listed in the
[CLI notes](../plugins/crescreendo/cli/README.md).

## Troubleshooting

- Installed an earlier Crescreendo plugin from another repository? That repository no longer
  exists. Remove the plugin and its `crescreendo` marketplace in your host, then install again
  with the commands above.
- Missing plugin commands: update the host; do not silently switch AI hosts.
- Existing Crescreendo server at another URL, or a disabled entry: review it in host settings.
- Missing tools after installation: refresh/restart the AI session. Reinstalling or
  repeatedly logging in does not hot-load tools into every running conversation.
- Expired/revoked access: reconnect through the host's connection controls.
  Claude Code also offers `claude mcp login crescreendo --no-browser` for headless terminals.
  Never paste tokens or cookies into chat.
- Upload expiry: repeat `prepare_upload` with the same request ID and exact bytes.
- Edit conflict: read the current revision and reconcile; never force overwrite.
- Waiting for render: open the returned editor URL on the requested document and
  language, and let pending edits save. No server browser runs in the background.
- Failed frames: inspect the diagnostics; missing fonts/models are not substituted.

## Tested versions

See [verification and known limits](release-checklist.md) for the host versions and
platforms this release was checked with.

Official references: [Codex plugins](https://developers.openai.com/plugins/build/plugins)
· [Codex MCP](https://developers.openai.com/codex/mcp/)
· [Claude Code plugins](https://code.claude.com/docs/en/plugins-reference)
· [Claude Code MCP](https://code.claude.com/docs/en/mcp)
· [Antigravity plugins](https://antigravity.google/docs/plugins/)
· [Grok Build plugins](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/09-plugins.md)
· [Hermes Agent MCP](https://hermesagent.com/docs/user-guide/features/mcp).

## Cost

The plugin, the connection and editing with your AI are free. So is one set for
your first app, in one language. Its automatic and approved pictures share 30
free picture credits. Every account keeps watermark-free export. Pro adds more
sets, languages and apps. See [Pricing](../README.md#pricing). Your AI
provider bills its own usage.

Image tools vary by session. For new artwork on an account document, check
`pictures` in `get_capabilities` for availability and current terms. Crescreendo's
optional `generate_picture` sends a text brief to an image model. A first-set
request can use the first app's free credits immediately. When approval is required, the editor
shows the cost and waits for your decision. You can keep working with existing
assets, editable shapes and type without generating pictures.
