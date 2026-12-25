# Crescreendo

Design App Store screenshots with your AI in [Crescreendo](https://crescreendo.com). Start with your own app, its repository, a recording or captures. Edit text, devices, shapes and images separately, translate the set and render PNGs in the editor. A new set for your own app needs account access to that app for cloud saving.

## Install

Claude Code 2.1.275 or later:

```text
/plugin install crescreendo --marketplace crescreendo/crescreendo
```

Or add the marketplace first:

```bash
claude plugin marketplace add crescreendo/crescreendo
claude plugin install crescreendo@crescreendo --scope user
```

Codex:

```bash
codex plugin marketplace add crescreendo/crescreendo
codex plugin add crescreendo@crescreendo
```

## What it contains

- `skills/appstore-screenshots` designs a new set from an app, captures, a recording or a brief. Live capture uses Xcode and the iOS Simulator on a Mac.
- `skills/appstore-localize`: instructions for making a design's language versions and rendering one folder per App Store language.
- `.mcp.json`: the Crescreendo MCP server, `https://mcp.crescreendo.com/mcp`. You approve each AI in your browser before it connects (OAuth); disconnect it in Crescreendo's Settings.
- `cli/` contains the bundled Crescreendo CLI and the WebAssembly build of sharp. Node.js 20.19+ runs it without installing packages. See [`cli/README.md`](cli/README.md).

The plugin has no hooks. The CLI and local comparison tools run when your agent calls them.

## What it runs, sends and fetches

- It calls the Crescreendo MCP server above. Tool calls read and change only the projects, apps and recordings your connection allows.
- The skills ask your agent to run the bundled Crescreendo CLI on your computer to capture App Store screenshots, compare renders, upload files you choose to Crescreendo through one-minute signed links, and drive the iOS Simulator with Xcode.
- The design helpers in `cli/design/` run locally. With `--online`, [reference search](cli/README.md) fetches the public Create catalog and selected thumbnails. Your query and screenshots stay local. Comparison files may contain entire screenshots and notes.
- A recording saved to your app can include video, approved stills, timing, descriptions and a replay file. Review the whole take and any typed text before sharing.
- It downloads rendered PNGs and recording flow files from Crescreendo links the server returns.
- With an App Store Connect API key you choose, `crescreendo store upload` and `crescreendo store text` call Apple's App Store Connect API (`api.appstoreconnect.apple.com`) from your computer; `store upload` sends your screenshots and preview videos to the upload links Apple returns, and `store text` reads or changes your listing text. They read the key file only to sign those requests; the key, the screenshots, the videos and the text never go to Crescreendo. Without `--apply` they only read.
- It never reads stored credentials.

For artwork, your agent may use its own image tools under your provider's terms. An account connection may also offer `generate_picture`, which sends a written brief to Crescreendo for a picture in your set. Automatic first-set pictures can use your first app's free credits immediately. You approve additional picture charges in the editor.

- Privacy: https://crescreendo.com/privacy
- Terms: https://crescreendo.com/terms
- Support: https://crescreendo.com/support
- License: MIT
