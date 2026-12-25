---
name: appstore-localize
license: MIT
description: Make the user's Crescreendo App Store screenshot set in other languages. Add a language version of the project, translate and fit every caption yourself, set a font that has the language's letters, swap in the app's own screens in that language when they exist, render each language in the editor and save the PNGs in one folder per App Store locale. Use for a translation or another locale of an existing set. For a new design in the requested language use appstore-screenshots.
---

# App Store screenshots in other languages

A Crescreendo project can hold a version of its design for each language. Each language
starts as a copy of the original design; you write its captions, so the copy reads as if
written in that language, not translated word for word. Check
`get_project.aiAccess.canCreateLocale` before adding a language. If it is false or the
server refuses, tell the user the reason the server gives and its `plansUrl`.

## Before you start

- Check the Crescreendo connection with its `get_capabilities` tool. If it is not
  connected, follow the connection steps of the `appstore-screenshots` skill.
  `canCreateLocale` says whether this connection may add languages.
- The set to localize is the project or draft the user names (`list_projects` lists saved
  projects) or the one made earlier in this conversation. Read it with `get_project`
  without a language: that is the original design.
- Ask which languages, unless the user said. Offer first the languages the app itself ships:
  `crescreendo sim launch` lists them as `appLanguages`, and the `appstore-screenshots` hand-over
  names them. Use the App Store Connect locale codes, which
  are also the editor's language IDs: `en-US`, `en-GB`, `ko`, `ja`, `zh-Hans`, `zh-Hant`,
  `de-DE`, `fr-FR`, `fr-CA`, `es-ES`, `es-MX`, `pt-BR`, `it`, `nl-NL`, `ru`, `tr`, `ar-SA`,
  `he`, `th`, `vi`, `id`, `pl`, `sv`, `uk` and so on. The exported folders are named after
  them and upload as they are.
- Languages the project already has stay as they are: make only the ones it does not have yet,
  and redo one only when the user asks.
- The CLI ships inside the Crescreendo plugin, two folders above this skill's folder. The
  command is `node <plugin folder>/cli/dist/crescreendo.mjs`, written `crescreendo` below.
  Write that full command each time: a shell variable holding it does not run in zsh.
- Keep a working folder outside the user's repository for fonts, screens and exports.

## 1. Add the language

Call `create_locale` with the document ID, a new request ID, the language as `localeId`,
and the original's current `base` revision and hash. It copies the current design. Adding
a language that already exists fails: read it with `get_project` and the `localeId`
instead.

Each language keeps its own revision. Read and edit a language with its `localeId`, and
use the revision and hash `get_project` returned for that language as the `base` of the
next change. The original design is not touched.

## 2. The app's own screens in that language

Screens of the app in English under Korean captions look unfinished. Take the screens first:
the captions then name what the screens show in that language.

- Rerun the flow the set's screens came from: the one from this conversation, or the app's
  recording (`get_recording`, as "Make it again" in the `appstore-screenshots` app-run
  reference describes). Run it in the language:
  `crescreendo flow run <flow.json> --take <new-folder> --language ko --locale ko_KR --texts <texts.json>`.
- Text the flow typed (a name, a search, a message) is content of the screen too. Write it as a
  person using the app in that language would, in `<texts.json>` by step ID
  (`{"<step id>": "<text>"}`). The run lists any step that still typed the original text as
  `typedAsRecorded`.
- Look at each still at full size. The run says `appLanguageMissing` when the app ships nothing
  in that language. A language the app ships only a few strings in (its permission texts, say)
  can still show its screens in the original language. When the screens are not in that
  language, keep the original screens and say so.
- An app that translates in its own code (often Flutter and React Native) may list no
  language. Launch it in the language (`sim launch` with `--language`, `--locale` and `--no-live` on
  a new flow) and look.

Upload each screen as a new image resource with its own ID (for example `home-ko`), point
that language's screen layers and `assets` entries at it, and list the language's screens in
`screenshots` in the same order.

## 3. Write the captions

For every text layer, write the caption in that language: the same promise, the length a
native speaker would write, the store's tone. Keep product names and numbers as the app
has them, and name a feature as the app's own screens name it in that language. Do not translate a claim you would not
make in the original, such as "#1" or an award the app cannot back.

Then make it fit, layer by layer: German and French run longer, Chinese and Japanese
shorter and denser, Arabic and Hebrew read right to left (set `textAlign` to match).
Break lines by hand where a phrase should stay together. Reduce the size only when a line
truly cannot be shortened, and keep the same size across the set when you can.

## 4. Fonts for the language's letters

A font file the design uses must hold the language's letters, or the render fails rather
than falling back. Latin languages usually keep the original font. Korean, Japanese,
Chinese, Arabic, Hebrew, Thai, Devanagari and Cyrillic often need another one.

`search_assets` with `kind: font` shows what Crescreendo knows, but it gives no font file
(`binaryIncluded: false`). Get the file from a source whose license allows it, such as the
open-licensed fonts in the google/fonts repository (Noto Sans KR, Noto Sans JP, Noto Sans
SC, Noto Sans TC, Noto Sans Arabic, Noto Sans Hebrew, Noto Sans Thai and so on), pick the
weights the design uses, then upload it like any resource: `prepare_upload` with
`kind: font`, its `family`, `weight` and `style`; `crescreendo upload`; `finalize_upload`
(the `appstore-screenshots` cloud operations reference shows the exact upload steps).
Set that family on the language's text layers only.

## 5. Save the language

`apply_project_revision` with the `localeId`, the language's `base`, the whole edited
document, `resources` holding only the upload IDs of files added for this change (fonts,
screens; files already in the project stay), and `screenshots`. A stale base is refused:
read the language again and redo the edit on the latest revision.

## 6. Render and save the PNGs

Open the editor (`editorUrl`) as the `appstore-screenshots` skill describes, and switch
it to the language: the Language menu at the top of the editor's right-hand Properties
panel. The editor renders only the language it shows. Opening it can save a new revision,
so call `get_project` with the `localeId` just before `render_project`, and render the
revision and hash it returns (an older one is refused as `revision_conflict`). Poll
`get_render_result` until it succeeds. Its PNG links expire about a minute after it returns
them: download each frame at once into `<working folder>/screenshots/<localeId>/`, named in
order (`01.png`, `02.png`, ...), and ask `get_render_result` again for fresh links if one
has expired. Do the original language too, switching the editor back to it, into its own
folder (for example `en-US`).

Look at every rendered image at full size: captions cut off or crowded, wrong line breaks,
missing letters, text running into the device, screens in the wrong language. Fix the
language's document and render again.

## 7. Hand off

Tell the user where each language's folder is in `<working folder>/screenshots`.

Do not save the draft to a project, delete a language or change the original design
unless the user asks. A language the user no longer wants is deleted in the editor's
Language menu.
