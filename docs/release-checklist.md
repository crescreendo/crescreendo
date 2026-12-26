# Verification and known limits

This plugin uses the hosted Crescreendo editor and remote MCP. It contains no editor
binary or browser installer. The plugin is MIT licensed; the hosted service is separate.

## Original designs

Check new design and translation separately. For a new design, try captures
with and without an account target, then verify a saved revision in the open editor.
Use a brief without UI to check that the result is labelled as a concept. The earlier
CLI and host checks below cover the original bundle before this skill was added.

## Artwork

Use simulated tools and balances to check the same brief under different conditions.
Judge whether the chosen approach serves the brief and honours the user's permissions.

- With both image routes available, request a specific source edit. Check that the
  editor receives the authorised pixels and inferred details are identified.
- With only `generate_picture`, request original art. Check automatic use of free credits,
  approval, decline and a lost response. Resume with the same request ID and
  attach the returned upload once to a revision of the same document.
- With neither route, or with generation declined, check that the agent can
  continue with supplied material and identify any essential missing asset.
- With a complete design, verify that tool availability alone triggers no call.
  Inspect any chosen art in the final render alongside the real UI.

## Plans

Verify the first cloud save and the free credit balance with a fresh account.
Check that exporting the first app's set changes nothing. Reopening the project must
preserve manual edits, exports, and existing languages. A second app should
take its own free set. A second set or a second language in one app should explain
the plan limit.
Check a sealed reference and a paid account separately.

## Version 0.3.1

- When the app needs you, for example to sign in, your agent asks in the editor with
  `crescreendo sim ask` and waits until you hand the app back.
- Your agent opens the app where you can watch it before it looks at it or captures it.
- With Codex, the editor shows when your agent is working and when it is waiting for you.
- The app runner no longer makes the simulator's home screen, or an app left open, quit
  unexpectedly when it ends.
- Every app gets one free set in one language, not only the first.

## Version 0.3.0

- While your agent uses the app in the iOS Simulator, the editor shows it live. You can take the
  app over and hand it back, look back over what was recorded, take a screenshot of the screen
  now or of an earlier moment, and cut parts out. Your agent is told what you did and kept.
- `crescreendo keyframes` leaves out the parts you cut.
- The CLI's public source passes its 120 tests and this repository its 61 (Node.js 20.19 and 22 on
  macOS arm64). Claude Code 2.1.358 validated and installed the plugin. From that installed copy
  the app runner and the live view were built and used on a new simulator with Xcode 26.3.

## Version 0.1.0

- The first release of this repository. The plugin carries the Crescreendo CLI as one bundled
  file with sharp on its WebAssembly build, so the skills no longer ask your agent to fetch or
  build tools.
- The CLI's document checks use the DesignDocument v2 schema the Cloud schema endpoint serves.
- `crescreendo sim` gives every action up to 10 seconds to change the screen, so a sheet from
  another process, such as the photo picker, is waited for. Every result has a screenshot, and a
  notice says when the element list cannot describe the screen. Typing is refused when the text
  does not show up. A new flow keeps the app's data from its first launch, so every run starts
  as the walk did.
- `crescreendo keyframes` keeps the lossless screenshot of a step marked to show as its still and
  names each still after the step whose settled screen it shows.
- A clean build of the CLI's public source passes its 66 tests with sharp's native build, again
  with its WebAssembly build, and again with the bundled file standing in for the CLI (Node.js
  20.19.6 on macOS arm64, with ffmpeg). The repository's own tests pass. Claude Code 2.1.346
  validated the plugin and the marketplace. Claude Code and Codex CLI 0.153.0 installed the plugin
  from the release tree in isolated settings: both copied it unchanged, `cli/` included, and the
  CLI ran from the installed copy.

Not repeated for this release: OAuth approval through the production MCP.

## Known limits

The CLI needs Node.js 20.19+. It was checked on macOS arm64; this repository's CI runs the
plugin's tests on Ubuntu and macOS with Node.js 20.19 and 22. Other platforms run the same files
but have not been checked.

iOS app capture needs macOS with Xcode and the iOS Simulator. Android app capture needs an Android emulator
and has been checked on macOS arm64 only. Apps that
need a login, secrets missing from the repository or a server that is not running depend on
the user to sign in or provide a demo mode. The app runner and flows were checked with
Xcode 26.3; other Xcode versions have not been. In iPad Simulator stills the status bar
shows 9:41 but the real date.

The editor tab must remain open and signed in for renders. The host may require a
new conversation after installation. OAuth renewal and reconnect behavior depends on
that host.

These checks validate the editing and transfer workflow, not the design quality of every
set. Image quality is reviewed separately. The full user journey
is covered by separate protocol, Development UI and packaging checks, not a claim of a
single automated end-to-end run through each published AI host.

See the [CI history](https://github.com/crescreendo/crescreendo/actions/workflows/ci.yml).
