---
name: appstore-screenshots
license: MIT
description: Design a new editable App Store or Google Play screenshot set for the user's app in Crescreendo, including before launch. Start from an app, repository, recording, captures or brief. Use appstore-localize to translate an existing set.
---

# Design a new App Store set

Build an editable set for this app. Honour the requested audience, language, device,
length and direction, including what the user [kept or excluded](references/library.md#start-with-the-users-choice)
from a reference. For an existing design, start from the latest `get_project`
and preserve manual edits. Use a new private work folder for each set.

## Start with the user

Find the app's real name and any screenshots of it, and [check that the account can take
the set](references/project.md#establish-the-target). Then ask once, before other work,
whatever they haven't told you, with choice buttons when the host has them.

- **No screenshots of the app?** You can run it in the iOS Simulator (on a Mac with Xcode) or an
  Android emulator and take them, they can send some, or you [design now with empty phones](references/art-direction.md#work-with-partial-evidence)
  and they add them later.
- **How many slides?** Lead with the number you would choose and why.

Design in the work folder, and tell them now and then what you found in their app and what
you are making. This skill, its files and its steps are yours to follow and mean nothing to them.

## Find what matters

- **App or repository.** [Inspect its original assets](references/pictures.md#find-the-apps-own-art).
  [Open the app where the user can watch](references/app-run.md#1-build-and-install) before you look at it
  or capture it, then [follow a real task](references/app-run.md#find-what-matters) to its outcome.
  Confirm the feature is reachable in this build. Keep existing logins intact.
- **Recording or captures.** Use the [actual frames](references/app-run.md#5-pull-the-keyframes).
  A visible control alone does not establish an outcome. Keep unrelated examples distinct.

For public apps when research is allowed, [check both stores](references/pictures.md#check-both-stores).
[Find or make artwork](references/pictures.md#find-or-make-the-missing-picture) with permitted
sources and tools, including the web, editable SVG and image generation. Preserve real UI,
never invent a screen, respect brand ownership and keep campaign art distinct from controls.
Keep one source note for the material used, rights, attribution and important limits on claims.

Keep private projects, credentials and personal data private. Leave sign-in to the user.
Obtain any other missing permission before changing their repository, using restricted assets,
spending money or contacting anyone. Explain what goes where. Saving is not publishing.

## Design and choose

Compose real screens, lettering, devices and art together. [Studio](references/project.md#explore-one-idea)
supports independent frames and a shared scene across cuts. [Material sheets](references/project.md#explore-one-idea),
[Create](references/library.md), [device tools](references/device.md) and
[art direction](references/art-direction.md) are available as needed.

When the app or the user's taste invites energy or depth, try a phone that
[leans, runs large or lies across a cut](references/art-direction.md#compose-across-the-strip)
before settling on an upright phone per slide. Keep it if it beats the calmer layout at listing size.

Usually compare your own sketches and go on to the finished set. If an unresolved choice
would be expensive to reverse and you have genuinely different directions,
[show the relevant sketches](references/project.md#keep-the-chosen-direction) once before
detailed production, with real captures at the same scale and a brief recommendation.
Let the user pick, combine, redirect or delegate, and wait for their answer. Keep what
they liked through revisions.

When every slide is ready, [save the whole set and open it](references/project.md#save-the-whole-set).
The user watches it come in all at once.

## Review the saved result

[Render the finished set](references/project.md#render-and-revise) from the open project.
Run `node <plugin folder>/cli/design/verify-render.mjs <export-folder> [...]` and
[read the report](references/project.md#verify-the-export). Inspect the listing and actual
PNGs against the brief, exclusions and source. Fix unintended clipping, joins, distortion
or misleading claims. Recheck affected images and deliver one complete verified revision.
Follow [Apple's screenshot guidance](https://developer.apple.com/help/app-review/guideline-reference/2-3-3-screenshots/)
and show the app in use in the majority of images for each device and language.

## Hand over

Show the finished PNGs with the editor link and [ask here](references/project.md#review-with-the-user)
whether to keep the set or what to change. Silence is never approval. Include source notes, any
requested recording or flow, and disclose missing resources or checks. Offer `appstore-localize`
for the app's other languages (`appLanguages`) without interrupting the review. If the user
declines the connection or it cannot be made, deliver [local files](references/project.md#local-handoff).
