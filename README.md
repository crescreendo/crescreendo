<h1 align="center">Crescreendo</h1>
<p align="center"><strong>Design App Store screenshots for your app with your own AI, then translate the set.</strong></p>
<p align="center">The <a href="https://crescreendo.com">Crescreendo</a> plugin for Claude Code and Codex.<br>One free set for every app.</p>
<p align="center"><a href="#install">Install</a> · <a href="#skills">Skills</a> · <a href="#use-it">Use it</a> · <a href="#pricing">Pricing</a> · <a href="#faq">FAQ</a></p>
<p align="center"><a href="https://github.com/crescreendo/crescreendo/actions/workflows/ci.yml"><img alt="Plugin checks" src="https://github.com/crescreendo/crescreendo/actions/workflows/ci.yml/badge.svg"></a> <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-black"></a> <a href="https://crescreendo.com"><img alt="crescreendo.com" src="https://img.shields.io/badge/web-crescreendo.com-black"></a></p>

![An agent taps through an app in the iOS Simulator and captures its screens, turns the app's own assets into new artwork, then builds a five-screenshot NetNewsWire set in the Crescreendo editor and changes it on request.](media/plugin-demo.webp)

<p align="center"><sub>Your AI tries your app, works with its assets and builds the set as editable layers.</sub></p>

Start with your iOS app, its repository, a recording or the screens you already have. Your AI designs a set around what someone can do with your app, even before the app is listed, and builds it as editable layers in the Crescreendo editor. Keep the editor open to render PNGs.

## Install

The plugin includes two skills, the Crescreendo connection and the local tools they use.

**Claude Code**

```bash
claude plugin marketplace add crescreendo/crescreendo
claude plugin install crescreendo@crescreendo --scope user
```

Then open `/mcp`, pick the Crescreendo server and approve it in your browser.

**Codex**

```bash
codex plugin marketplace add crescreendo/crescreendo
codex plugin add crescreendo@crescreendo
```

Then open the plugin in Codex, choose **Connect** and approve it in your browser.

**Antigravity**

```bash
agy plugin install https://github.com/crescreendo/crescreendo
```

Then open `/mcp`, choose the Crescreendo server and authenticate in your browser.

**Grok Build**

```bash
grok plugin install crescreendo/crescreendo#plugins/crescreendo --trust
```

Then open `/mcps`, select the Crescreendo server and press `i` to authenticate in your browser.

**Hermes Agent**

```bash
hermes mcp add crescreendo --url https://mcp.crescreendo.com/mcp --auth oauth
hermes skills install crescreendo/crescreendo/plugins/crescreendo/skills/appstore-screenshots
```

The skill comes without the CLI here, so your agent can't upload local files from Hermes.

**Other AI apps**

Add `https://mcp.crescreendo.com/mcp` as a remote MCP server or custom connector, then sign in. Without the skills, the server's own guidance and each tool's description lead your AI.

To save a set to the cloud, connect a Crescreendo account with access to your app. Without one, your agent can plan locally and tell you what remains. If the skills don't appear, start a new conversation. See [setup and troubleshooting](docs/setup.md).

## Skills

- **`appstore-screenshots`** creates a new design around what someone can do with your app. It can also capture an available build in the iOS Simulator or an Android emulator.
- **`appstore-localize`** makes your screenshot set in other languages: captions your agent writes, fonts for each language, your app's own screens in that language.

The plugin also connects your agent to the Crescreendo MCP server, `https://mcp.crescreendo.com/mcp`, which you approve in your browser. The skills run a small command-line tool that ships inside the plugin; see [what's inside](#whats-inside).

## Use it

### Design a new set

```text
Use appstore-screenshots to design an English iPhone set for my app from these
captures. Show why someone would use it. Keep the layers editable in Crescreendo.
```

You can also point to your app repository or supply a recording. With a brief alone, expect a concept, copy and a list of captures needed to finish it. If your app isn't available on the connection, your agent can continue locally and tell you what remains to render.

### Change it

Edit by hand in the editor, or ask your agent:

```text
Make the headline on the second screenshot shorter and move the phone up.
```

Your agent edits the saved design, and the open editor shows the change within a few seconds. Your own edits in progress come first.

**Export.** Download PNGs from the editor, without a watermark.

## Other languages

```text
Use appstore-localize to make this set in Korean, Japanese and German.
```

Your agent adds each language to your design, writes the captions in it, sets fonts with that language's letters and renders a folder per App Store language.

Each language after the first needs [Pro](#pricing).

## What you can edit

| Part of the design | What you can change |
| --- | --- |
| Headlines and captions | Words, font, size, color and position |
| Phone screens | Swap in your own screens; the phone keeps its angle |
| Tilted cards and images | Replace the image; the tilt and crop stay |
| Backgrounds and shapes | Color, size and position |

Photos and app screens stay images: the text inside them is not editable.

## Pricing

Editing with your own AI is free. So is one set for each of your apps, in one language. Your first app also gets 30 credits for Crescreendo pictures, including any drawn automatically for its set.

Pro adds more sets and languages, and monthly credits. Every account keeps editing by hand or with your own AI and PNG export without a watermark.

Your provider handles usage of your AI agent and its image tools. You can ask your agent to use only your own assets or tools. For new artwork, your agent can also use Crescreendo's `generate_picture` when available on your account. It draws from a text description. First-set pictures can use your first app's free credits immediately. For pictures that require approval, you decide in the editor.

The plugin never subscribes for you. See [pricing](https://crescreendo.com/pricing).

## Requirements

- Claude Code or Codex. Antigravity, Grok Build, Hermes Agent and other agents that can read images, use MCP and run commands may work, but aren't tested yet.
- Node.js 20.19 or newer.
- For extending an existing picture, a tool that can edit the source image.
- For live capture of an iOS app, use a Mac with Xcode and the iOS Simulator. For an Android app, use an Android emulator. You can use existing screens without them.

The comparison tools run locally. Their HTML can include entire screen images and notes. Keep those files private. A cloud draft sends design data and required resources to Crescreendo. Saving a recording can also send the video, selected stills, timing, notes and replay steps. Review them for personal information first.

## FAQ

**Does my app need to be on the App Store?** No. Your agent can start from a build, its repository, a recording or screens before launch.

**Can my agent use artwork it finds?** Only what you have the rights to. Another app's screenshots can inspire a design, but their images, logos and fonts stay their owners'.

**Is the editor open source?** No. This repository holds the plugin, MIT licensed, including the two skills, connection setting and local tools. The editor runs on crescreendo.com.

**Does saving publish my work?** No. Saved projects stay private to your account.

## What's inside

Everything lives in [`plugins/crescreendo`](plugins/crescreendo/README.md): the skills, the MCP setting ([`.mcp.json`](plugins/crescreendo/.mcp.json)) and the command-line tool ([`cli/`](plugins/crescreendo/cli/README.md)).

The command-line tool downloads App Store screenshots, compares renders, uploads the files your agent picks, and drives the iOS Simulator or an Android emulator. It is one readable JavaScript file, not minified, with the image library [sharp](https://sharp.pixelplumbing.com). It needs only Node.js and installs nothing. Package versions and checksums are in its [lockfile](plugins/crescreendo/cli/package-lock.json); more in the [tool notes](plugins/crescreendo/cli/README.md).

## Help

Open an issue with your agent and its version, the step that failed, and what you expected. See also [setup](docs/setup.md), the [technical reference](docs/reference.md) and [known limits](docs/release-checklist.md).

MIT license. The license covers this code, not third-party App Store artwork.
