# Running the user's app

How to build the user's app, use it in the iOS Simulator or an Android emulator through Crescreendo's app runner,
record it and keep the walk as a flow that runs again in another language, on another device
or after an app update. Use the stills as candidates for the set.

## Find what matters

Start with the person and the job in the brief. What do they come here to do,
and when do they get the payoff? Use onboarding, primary controls, sample
content and the app's own copy as leads. If source is available, trace a
promising path to its entry point and the conditions that enable it in this
build. A feature name in code alone tells you little about who can use it.

Walk the likely path with representative, nonprivate content. Follow one
recognisable item from its starting state through an action to the visible
consequence. For an experience built around looking, listening or waiting,
try it long enough to tell what someone would come back for. When the value
depends on a later visit, return and check what actually remains. Explore
other plausible uses while access is available, including a less prominent
route when it might be the reason to choose this app.

What would this audience lose if that feature went away? Compare the answer
with the brief and the other ways you used the app. A striking setup screen,
a prominent button or a clever shortcut can point to a deeper benefit. Let a
familiar everyday task lead when it is the strongest answer. One walk shows
what is possible, with little evidence of how popular a feature is.

If the best moment is invisible in the stills, capture a telling state or
comparison now. Mark the key step, its conditions and what changed in the flow
notes. Only the moments that help tell the story need a place in the set.

If a route is blocked, keep what you learned and
[continue with partial evidence](art-direction.md#work-with-partial-evidence).
State what you could verify in this build and what remains uncertain.

## Before you start

- This needs a host that runs shell commands, and a Mac with Xcode for iOS or, on any computer,
  the Android SDK with an emulator. Where unavailable, state that limit and use the
  [supplied material](art-direction.md#work-with-partial-evidence).
- The tools ship inside the Crescreendo plugin, two folders above this skill's folder. The
  command is `node <plugin folder>/cli/dist/crescreendo.mjs`, written `crescreendo` below.
  Write that full command each time: a shell variable holding it does not run in zsh.
- Find the app in the user's repository (Xcode project or workspace and scheme, Gradle project, or the
  React Native, Flutter or Expo project). Ask only when several apps fit.
- Use the set's working folder (outside the repository): the flow file, sample data and take
  folders all go in it, and uploads are sent from it.
- For iOS, the first `sim` or `flow` command builds Crescreendo's app runner (an Xcode UI test project
  inside the tools) for this Xcode, which takes about a minute; later commands reuse it. A new
  simulator then takes minutes to start it, so [start it early](#1-build-and-install). If it
  does not build, tell the user what failed. You can still record (`record start`/`record stop`)
  while the user uses the app in the Simulator window, or while you use the host's own
  Simulator tools if it has them. That take has no flow.

## 1. Build and install

- Use the requested device. For a new iPhone run, select a suitable simulator with
  `xcrun simctl list devices available` and boot it with `xcrun simctl boot <udid>`
  if needed. For Android, the `<udid>` below is a name from `emulator -list-avds`, and `sim start`
  boots it. Keep each device's take separate. Pass `--device <udid>` on each run.
  Prefer a dedicated test simulator for sample data and replays. Preserve existing sessions.
- Once the device is chosen, run `crescreendo sim start --device <udid> --name <app>` before you look at
  the app or capture it, even when it is already open there. Build the app side by side in the background.
  `sim launch` waits for the runner if it is still starting.
  For iOS, the user's browser opens and shows them the app as you use it. They can press **Take over**
  there and use it themselves: your next command waits, then tells you what they did in `user`.
  If they close it, carry on.
  Meanwhile [design the slides](project.md#explore-one-idea).

- Build for the Simulator with the project's own tooling, for example
  `xcodebuild -scheme <scheme> -destination 'platform=iOS Simulator,id=<udid>' -derivedDataPath <working-folder>/build build`,
  the framework's iOS Simulator build, or a debug APK (`./gradlew assembleDebug`): only a debug
  build's data can be read, set or put back. Keep build output out of the repository, except a
  build folder the project already ignores (Flutter's `build/`). A build that runs CocoaPods
  (`pod install`, as Flutter and React Native iOS builds do) can change tracked project files
  and add `Podfile.lock`. Build in a copy if those changes are outside the request.
- A build without signing (`CODE_SIGNING_ALLOWED=NO`) drops the app's entitlements. An app
  that uses an app group then fails as soon as it starts. Sign the built app ad hoc with only
  the app groups taken from the project's own entitlements file, in the working folder:
  `codesign --force --sign - --entitlements <working-folder>/sim.entitlements <path/App.app>`.
- When the installed Xcode is older or newer than the project expects and the build fails for
  that reason, tell the user which version the project uses and what failed. Fix it only in a
  copy of the repository in the working folder, or in their repository with their permission.
- A brand font that comes from a private package can be missing from the build, so the app's
  screens show a system font. Ask the user for the font files and their permission to use them.
- If the build fails, or a core feature is blocked by the app's own settings (a missing
  permission description or entitlement, or a permission switched off in its build
  settings, which `--allow` cannot turn on), tell the user what and why. Change their
  repository only with their permission.
- A Simulator build of a Flutter or React Native app is a debug build. Overflow stripes,
  red error screens and debug banners in it are the app's own errors: tell the user what
  and where, and never offer a still that shows one.
- Install: `xcrun simctl install <udid> <path/App.app>` or, with the emulator's serial,
  `adb -s <serial> install <path/app.apk>`. `sim launch` starts it.
- Explore relevant signed-in states when accessible. Use a separate simulator for
  first launch and preserve existing logins. If a missing state
  matters, try an available demo or supplied capture. Ask the user for the smallest
  remaining step, such as signing in. Never type a password or secret. Tell them here, and for iOS run
  `crescreendo sim ask "Sign in to <app>" --flow <flow.json>` in the background: the editor shows them those
  words beside **Take over**. Go on with what needs no app, then wait for the command. It ends once they
  hand the app back, with what it shows then. In an emulator they do it in its window and tell you here.

## 2. Choose how it starts

These are fixed by the first `sim launch` of a flow and used by every run of it.

- **Language.** Use the target language and locale, for example `--language en --locale en_US`.
  If the build lacks that language, report which UI you could verify. `sim launch` lists the
  languages the installed app ships as `appLanguages`: each with how many strings it holds, or
  `null` when the app only declares it. Keep them for the hand-over.

- **Sample data:** if a claim needs a populated screen, use realistic, invented content.
  No still shows the user's real details (an email, an account name, contacts, messages). Use the app's own screens (as steps of the flow), a demo or
  debug option the app already has (`--arg=<flag>`), or files you make in a folder beside the
  flow: `--setup <folder>` copies that folder into the app's data container before every launch,
  so every run starts the same. Say how you made the files in `--setup-notes`; the folder itself
  is not uploaded, and another Mac makes it again from the notes.
  - Some steps go out of the app to other people or cost money: posting, following, sending a
    message or an invitation, buying. Check for permission first, including on replay. Explain what would go
    out and where if permission is missing.
  - Without `--setup`, the first `sim launch` keeps the app's data as it is then (sample content
    you entered through the app beforehand included) in `<flow name>-start/` beside the flow, and
    every launch of the flow puts it back. A run then starts as the walk did, even after the walk
    added items or moved a setting. That folder is not uploaded either.
  - The folder stands for the container itself: put files under `Documents/`, `Library/` and
    so on (`files/`, `shared_prefs/` on Android), as the app keeps them.
  - Each top-level folder in it replaces the app's folder of the same name, with everything the
    app had there. Use a fresh test device if the installed app contains data to preserve.
  - The container moves when the app is installed again, so data that stores absolute paths
    to its own files does not carry over.
- **Microphone and camera:** in the Simulator they use the Mac's real microphone and camera.
  Do not record real sound or video of the user's surroundings; use made sample files (for
  speech, macOS `say` can make them). When the app takes such input only live and cannot open a
  file, ask the user before adding a way to load your sample (debug builds only): it is a change
  to their app.
- **Permissions.** Only grant access required and authorised for the task. Options include
  `--allow microphone,photos`, from calendar, contacts-limited, contacts, location,
  location-always, photos-add, photos, media-library, microphone, motion, reminders and siri.
  On Android, name the permission: `--allow RECORD_AUDIO`.
- **Sound:** the Simulator plays the app's sound on the Mac's speakers. If the app keeps a
  sound setting in user defaults, override it for these runs with a launch argument and leave
  the saved setting alone: `--arg=-<key> --arg=NO` for the key you find in the app's code.
  If there is no such setting, tell the user before any step that plays sound, and leave such
  steps out unless they agree.

```bash
crescreendo sim launch --app <bundle-id> --flow <working-folder>/flow.json --device <udid> \
  --language en --locale en_US --allow <services> --arg=<flag> \
  --setup <working-folder>/sample --setup-notes "<how the sample files were made>" \
  --note "<what the first screen shows>"
```

`sim launch` again on the same flow restarts the app (and adds a launch step).

## 3. Walk the app

- `crescreendo sim look --flow <flow.json> --device <udid>` lists what is on screen, one
  element per line (`button #identifier "label" =value [x, y, width, height]`, in points), and
  saves a screenshot to view. Look at the screenshot before you decide what to press. The
  commands below take the same `--flow` and `--device`.
- Act on what you saw. Each action returns the elements of the settled screen that follows and a
  `screenshot` of it:
  - `sim tap --id <identifier>` when the element has one (the same in every language),
    else `--label <label>`.
  - `--contains <part>` when part of the label changes between runs (a date, a count, a
    time): give the part that stays.
  - `--point x,y` for an element without a name: the centre of its listed frame. The step also
    keeps the texts beside the element and a picture of it, so a run can find it again.
  - Tap the control itself. In some apps a control's caption is a separate `text` element
    next to it; `--label` with that caption taps the text, not the control.
  - `sim long-press`, `sim swipe --from x,y --to x,y`, `sim type --text <text>`, `sim home`, `sim back` (Android),
    `sim open-url <url>`, `sim wait <seconds>`.
- Each action gives the app up to 10 seconds to change the screen: a sheet another process draws
  (the system photo picker) can take a few seconds to come. `screen.changed` false means nothing
  changed in that time.
- A `notice` in a result says what the element list cannot. When the system is asking something over the
  app, answer that first. Otherwise act from the screenshot with `--point`: the list is empty
  (another process draws the screen, or it is still loading), the app refused it, or one element
  covers most of the screen with nothing inside it listed. In the last case the app groups the screen for accessibility (in React Native, a Touchable or
  Pressable around it), and fields inside cannot be typed into. Tell the user; with their
  permission, `accessible={false}` on that parent and `testID` on the controls fix it.
- `sim type` returns the field's value after typing. Tap the field first: typing is refused when
  nothing has keyboard focus (`no-keyboard-focus`) or the text did not show up (`not-typed`).
- On every step that brings a new screen, add `--note "<what it shows and why it matters>"`
  in the app's own words. Notes name the stills and become their descriptions.
- When one thing a user does in the app is done, name that part of the walk by what they do or get there,
  in a few of the app's words: `sim section "<name>" --best <the step whose screen shows it best>`.
- Take every screen for the set with `--show` on the action that brings it, or later with
  `sim look --shot <file.png>`: the still is lossless and the user sees it arrive. If you captured one
  any other way, take it again like this. `--rest <seconds>` is how long a recording stays on the screen (2 by default; longer for a screen people should read).
- Each action returns once the screen has settled, or after 10 seconds while it keeps moving
  (playback, a timer or an animation can leave `screen.rest` at `unsettled`). A still can
  settle on an empty view while content loads. Open the saved still and check the detail you
  need. If it arrives later, capture it on a wait step while it is visible and replay the flow.
- Revisit the [promising moments](#find-what-matters) with the actual captures
  side by side. Check that the action, content and result still belong together.
- A refused action adds nothing to the flow. `not-on-screen` means no such element: look
  again. `more-than-one` lists the matches: tap the one you mean with `--point`. Real-time apps (games, timers) are better shown through a
  demo or slow mode the app has.

## 4. Record

Use a new folder for each take. Before replay, inspect the actions and setup files.
Replaying can repeat external actions or replace app data. Use `flow check` to
validate a flow file without walking the app.

- **Run the walk again (better):** take out the steps where you wandered (opened the wrong
  screen and came back) by deleting them from the flow file; leave the other steps as they are.
  Then:
  ```bash
  crescreendo flow run <working-folder>/flow.json --device <udid> --take <working-folder>/take-1
  ```
  It walks at the app's speed, rests on each screen, saves a lossless still for each `--show`
  step, and proves the flow runs again. Without `--take` it still performs the walk. It waits for
  each screen to settle as your walk did, so its timing can differ from your walk where a
  screen kept moving.
- **Record as you walk:** `crescreendo record start <working-folder>/take-1 --device <udid>`
  before `sim launch`, then the `sim` steps, then `crescreendo record stop <working-folder>/take-1`.
  Your thinking time stays in the video as a still screen; fine when stills are all you need.

A take holds `recording.mp4`, `upload.mp4` and `run.json` (when each step happened).
`recording.mp4` stays on this Mac for keyframes. `upload.mp4` is what goes up to the app: the same
recording, encoded again when the screen kept moving (a game) so it fits one upload, with every frame
at the same moment. When the result has `uploadIssue`, the take cannot go up as it is: record it
again with fewer steps or shorter rests, or tell the user what failed.

When `flow run` stops, it did not guess: a step's target was not clearly on the screen
(`not-found`, `more-than-one-match`, `picture-not-clear`), the screen did not react
(`no-reaction`), or typed text did not show up (`not-typed`, `no-keyboard-focus`). A flow
without `setup.directory` (made before `sim launch` kept start states) says `startState` when it
stops: the app began with what the last run left. Walk it again into a new flow file. It writes `failed-<step>.json` (what it looked for, what is there now) and
`failed-<step>.png` in the take folder; the result gives both paths. Look at both, then fix
the flow and run into a new take folder. Do not loosen a step until anything matches.

- Edit that step in the flow file when the fix is in its target: a new label or identifier,
  `contains`, or a dialog to close first.
- Otherwise walk it again. The app is still on the screen the run reached, just before the
  failing step. Delete that step and every step after it from the flow file, then go on from
  that screen with `sim` commands on the same flow file and device: they add steps at its end.
- An element without a name is found by the texts beside it and its picture. When another
  element of the same kind shares them (on a larger screen, say), the run stops with
  `more-than-one-match`. Walk that step again there, or, with the user's permission, give the
  element an accessibility label in the app.

The flow you upload is the one the take ran, edits included. Its header keeps the device
and language it was first walked on.

## 5. Pull the keyframes

```bash
crescreendo keyframes <take>/recording.mp4 <take>/keyframes
```

It reads `run.json` beside the recording. It writes full-size stills to `keyframes/frames/`, a
numbered `contact-sheet.png`, and `keyframes.json`. Candidates are screens that rested
("rested 4.2s" on the sheet, `kind` `settled`: the screen stayed visibly the same that long,
even if a small part such as a pulsing button moved) and, from stretches of continuous motion,
moments that look unlike the rest ("in motion", `kind` `moment`). Each candidate names the step
that led to it and its note. A take without `run.json` needs `--rotate 90` (or `270`) in a new
folder if its stills are sideways.

For each `--show` step, the `shot` path in `run.json` points to the lossless capture relative
to the take. A candidate with `from: "shot"` uses that capture. A matching step name or
`alsoShows` alone can refer to a video frame at a different moment. Compare the two when
the screen keeps loading. Choose the moment with the content in place and use its own time
and file together. A still screen can still be waiting for images.

## 6. Choose the stills

Read the contact sheet for what changes. A new menu may leave the same large illustration
underneath. Note the shared scene and the part that changes, including any artwork you
might also use outside the device. While the app is available, collect another useful state
or a clear view of the changed detail. Keep a before/after pair when the comparison earns
it. Leave out loading, empty, error and system screens unless one is the point.
Open candidates at full size. Visual defects may never reach a log.

## 7. Put the recording in the app

Only for a requested cloud save with account access. Check the entire take,
approved stills, notes, typed text and replay files before transfer. Keep any
private material local. If the user only wants a set, the [project guide](project.md#establish-the-target)
covers using captures without uploading a recording.

1. Check `list_apps`. Use its `appId` for a match. Otherwise use the app description
   accepted by `add_recording` if creating that app is authorised. Check the returned
   `iconUrl`. When there is none, or it
   is not the app's icon (an app made from a GitHub repository starts with the account's profile
   picture), tell the user they can add the icon on the app's page.
2. From the working folder, upload the recording, each approved still and any recorded flow:
   `prepare_upload` (the recording as kind `video`, path `take-1/upload.mp4`; each still as
   kind `image`; the flow file as kind `flow`, path `flow.json`), then `crescreendo upload`
   with the private response, then `finalize_upload` (see
   [file transfer](tools.md#transfer-files) for the exact steps). Upload the flow exactly as the take ran it. For a
   supplied recording use its actual video file and the same timeline used for the stills.
3. `add_recording` with a new `requestId`, the app, the recording's upload ID, the
   `candidates` of `keyframes.json` as `keyframes`, the approved stills in order (each with its
   upload ID, its moment `t` in seconds and your one-line note). Include the take's
   `run.json` as `run` when available. Only pass `flow` with its matching `run`.
   For a standalone video omit both and supply the known `language` and `device`.
   When a run omits the language, pass it separately.
   Repeat a call that failed uncertainly with the same `requestId`.
4. Keep the returned `appId` for the draft. The recording and its stills now belong to that app.

For document uploads and revisions, follow [the project guide](project.md#bind-images-to-the-set).

## Make it again

When the user wants the screens again in another language, on another device (an iPad), or
after an app update:

1. `list_apps`: the app's `latestRecordings` say which have a flow. `get_recording` with that
   recording ID gives its device, language, steps, stills and `flowUrl`.
2. Save the file at `flowUrl` as `flow.json` in a new working folder at once; the link works
   for one minute (call `get_recording` again for a new one).
3. If the flow has `setup.directory`, make that folder again beside the flow from
   `setup.notes`. A folder `sim launch` kept (its notes say so) is in the first working folder
   on this Mac: copy it over. Elsewhere, make the app's data again by hand, or ask the user.
4. Build and install the current app on the device you want, as in "1. Build and install".
5. Run it into a take, changing only what was asked; otherwise it keeps the flow's own
   language and locale:
   `crescreendo flow run <working-folder>/flow.json --device <udid> --take <working-folder>/take-1 --language de --locale de_DE`.
   Text the flow typed is typed as it was recorded unless you write it in the new language:
   `--texts <file>` with `{"<step id>": "<text>"}`. Later steps find what it made by the new text.
   Elements are found by identifier first, then by label through the app's own translations.
   Apps that keep their translations in code (often Flutter and React Native) leave only the
   picture and the nearby texts to go by in another language, so expect to fix steps there.
6. When a step stops, see why: the app changed there, or the step's name is not in that
   language. Fix the flow as "4. Record" describes, and tell the user what changed in their app.
7. Select new keyframes and upload only as authorised. `get_recording` describes the earlier stills
   (moment and note), not their pictures: offer the same screens by those notes. In
   `add_recording`, also pass `retakeOf`: the recording ID you started from.

## Finish

- `crescreendo sim stop --device <udid>` (the runner also stops itself after 30 idle minutes).
- On the test device, terminate the app you launched with
  `xcrun simctl terminate <udid> <bundle-id>`, and clear your status bar overrides
  with `xcrun simctl status_bar <udid> clear`. Leave an emulator running. Preserve the user's existing session.
- The working folder (flow, takes, keyframes) stays on this computer for the user.
