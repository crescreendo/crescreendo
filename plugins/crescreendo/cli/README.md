# Crescreendo CLI

The local tools the plugin's skills run: App Store screenshot capture, working files and their
checks, pixel comparison, scoped binary upload to Crescreendo, keyframes from app recordings, and
app flows in the iOS Simulator. Run `node dist/crescreendo.mjs --help` for the commands; the skills
write that command as `crescreendo`.

| Path | What it is |
| --- | --- |
| `dist/crescreendo.mjs` | The CLI as one readable file. Crescreendo's TypeScript sources and the packages zod and fflate, bundled by esbuild without minifying. Module comments name each source file. |
| `node_modules/` | The image library sharp 0.35.5 on its WebAssembly build (`@img/sharp-wasm32`) and the packages it needs, as published on npm. No native binary is included, so the same files run on every platform. |
| `design/` | Local Node.js helpers for measuring crops and device boxes, sampling colours, sketching across slides, and comparing PNGs. They do not render a Crescreendo project. See the [project guide](../skills/appstore-screenshots/references/project.md). |
| `ios-runner/` | Crescreendo's app runner: an Xcode UI test project (Swift) that `crescreendo sim` builds for your Xcode on first use. It listens only on this Mac's loopback with a per-run token. |
| `package.json`, `package-lock.json` | The exact versions and npm checksums of everything in `node_modules/`. `npm ci --omit=optional --ignore-scripts` in this folder reproduces it. |

It needs Node.js 20.19+ and installs nothing. `capture` reads App Store pages and images from
`apps.apple.com` and Apple's image servers; `upload` sends a file only to the upload link the
Crescreendo MCP server returned for it. The CLI writes inside the folders you give it, temporary
folders, and `~/Library/Caches/Crescreendo` for the app runner. The Simulator commands need macOS
with Xcode; `keyframes` reads videos with `ffmpeg` when it is installed and otherwise with the
Mac's own AVFoundation.

The CLI is MIT licensed ([LICENSE](LICENSE)). zod and fflate are MIT licensed; their notices are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The packages in `node_modules/` keep their own
license files: sharp is Apache-2.0, and `@img/sharp-wasm32` is Apache-2.0 AND LGPL-3.0-or-later AND
MIT because it contains libvips.
