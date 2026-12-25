# Crescreendo CLI

The local tools the plugin's skills run: App Store screenshot capture, working files and their
checks, pixel comparison, scoped binary upload to Crescreendo, keyframes from app recordings, and
app flows in the iOS Simulator. Run `node dist/crescreendo.mjs --help` for the commands; the skills
write that command as `crescreendo`.

| Path | What it is |
| --- | --- |
| `dist/crescreendo.mjs` | The CLI as one readable file. Crescreendo's TypeScript sources and the packages zod and fflate, bundled by esbuild without minifying. Module comments name each source file. |
| `node_modules/` | The image library sharp 0.35.5 on its WebAssembly build (`@img/sharp-wasm32`) and the packages it needs, as published on npm. No native binary is included, so the same files run on every platform. |
| `design/` | Local Node.js helpers for [finding app artwork](../skills/appstore-screenshots/references/pictures.md#find-the-apps-own-art), [drawing layered SVG illustrations](../skills/appstore-screenshots/references/pictures.md#draw-editable-illustrations), [composing across the whole set](../skills/appstore-screenshots/references/project.md#build-a-shared-scene) with `spread.mjs`, [previewing the cuts](../skills/appstore-screenshots/references/project.md#keep-layout-choices-open) with `strip.mjs`, measuring crops, sampling colours and comparing PNGs. |
| `ios-runner/` | Crescreendo's app runner: an Xcode UI test project (Swift) that `crescreendo sim` builds for your Xcode on first use. It listens only on this Mac's loopback with a per-run token. |
| `package.json`, `package-lock.json` | The exact versions and npm checksums of everything in `node_modules/`. `npm ci --omit=optional --ignore-scripts` in this folder reproduces it. |

Start with [design/studio.mjs](../skills/appstore-screenshots/references/project.md#explore-one-idea).
Register image and font bytes. Inspect source regions with `studio.discover()`.
Reuse numbered parts in `studio.sketch()`, compose layers in `studio.study()`
or sample poses in `studio.explore()`. Compare changes with `studio.compare(a,b)`.
Refine or select any study directly.
PNG sheets use a caller-provided Playwright browser. Keep previews private as
they embed source material.

To check a complete export locally, run `node design/verify-render.mjs <folder> [...]`
from here. See [input files and report](../skills/appstore-screenshots/references/project.md#verify-the-export).

For [multiple depths and camera views](../skills/appstore-screenshots/references/project.md#compare-camera-views),
`design/camera.mjs` fits the scene to editable mockups and reports projection
differences. Compare the fitted views locally with `design/camera-sheet.mjs`.

Review a local design with `node design/review-studies.mjs review.png draft`.
Supply one or more render folders, document JSON files or matching sketch PNGs.
Use one type per sheet. With no input paths, the helper looks for
`sketch-listing.png` and `sketch-*-listing.png` in the working folder.

For a [Create comparison](../skills/appstore-screenshots/references/library.md#compare-at-listing-size),
`node design/references.mjs view comparison.png ID --with draft/1.png draft/2.png`
shows your draft above the example. When you want the actual geometry,
[load a layout](../skills/appstore-screenshots/references/library.md#use-a-layout-map)
with `compositions.mjs single` or two with `pair`. Use `--layout layouts/a.json`
or `--pair layouts` before the review output path to compare the corresponding
first render folders or JSONs against their maps. Check thickness and lighting in the render.

It needs Node.js 20.19+ and installs nothing. `capture` reads App Store pages and images from
`apps.apple.com` and Apple's image servers; `upload` sends a file only to the upload link the
Crescreendo MCP server returned for it. The CLI writes inside the folders you give it, temporary
folders, and `~/Library/Caches/Crescreendo` for the app runner. The Simulator commands need macOS
with Xcode; `keyframes` reads videos with `ffmpeg` when it is installed and otherwise with the
Mac's own AVFoundation.

The [Create library helper](../skills/appstore-screenshots/references/library.md)
searches the set descriptions and visual details on your machine. It reads
`create-library/index.json` and `create-library/<sha256>.webp` in the working folder.
With `--online` it fetches the public index from `crescreendo.com/api/create/reference-library`
and selected thumbnails from `assets.crescreendo.com`. It verifies each image hash
before drawing a comparison. It never uploads your query, app or comparison.

The CLI is MIT licensed ([LICENSE](LICENSE)). zod and fflate are MIT licensed; their notices are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The packages in `node_modules/` keep their own
license files: sharp is Apache-2.0, and `@img/sharp-wasm32` is Apache-2.0 AND LGPL-3.0-or-later AND
MIT because it contains libvips.
