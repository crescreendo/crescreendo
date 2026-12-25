# Art direction

Start where the material gives you an idea. Use these prompts when they help a decision.

## Find the brand boundary

Imagine someone else's account, photos and data in this app. What would still feel
like the product? Notice how the team frames the content, how it speaks and what
happens after an action. An icon or a striking photo can suggest a campaign without
defining the brand. Let an illustration be a one-off when that fits. If the art draws
more attention than the product, check what it promises.

## Work with partial evidence

A plain view may show the most valuable feature. Trace the owner's priorities to a
moment you can describe precisely. If sources disagree, prefer the target build and
keep unresolved claims out of the copy.

- Follow the same item across a recording. Cuts, loading and account changes can hide steps.
- With stills, compare controls, labels and visible states. A single detail may carry
  the idea. A wider view can supply context. Let the brief and strength of the story
  determine length. Two crops of one scene may leave the same impression.
- With words or code alone, show where the benefit would be felt. Develop the copy,
  art and composition with claims the code supports. Place each phone where its screen
  will go with `studio.screen(id,null,{...})`. Let the headline and artwork carry the
  slide until then. At hand-over, say which screen and sample content belongs in each
  phone, that the user adds it under Screens in the editor or sends it to you, and that
  the set needs them before it goes to the App Store.

If a missing fact could change the lead, look for it in the supplied material and
ask only for the remaining detail. Keep a viable version based on what is known.

## Set type at listing size

Try the opening words in the scene at about 180 px per panel. Keep the
capture and main visual in view. Name the look the idea calls for and
[search for it](project.md#establish-the-target) beyond the fonts already
at hand. Compare a few faces of clearly different character on the same
words. Use the requested language
and check glyph coverage. Choose a face with a reason you can see, such
as open counters at small size, the way a particular word fits, or a
rhythm that matches the subject. The first available font and the app's
menu font deserve the same scrutiny.

Start big. On a 1320 px wide portrait canvas, try a headline around
180–200 px, roughly 25–27 px in a 180 px preview. Judge apparent size
in the actual face and script. Adjust freely for the composition.
Break at natural phrases. Shorten copy you control before shrinking it.
Avoid a stranded word and check accents, line collisions and side margins.
Let the image guide the position. Keep the hierarchy clear even if the
headline moves between slides.

Let the picture carry the supporting detail. Omit the small line of text
above or below the headline, the masthead and its separator. Keep a
necessary qualification legible. Respect supplied branding, required text
and user direction. Leave the app's own controls and labels untouched.

## Compose with the interface

Find the smallest truthful demonstration of the promise. A whole phone
establishes context. A crop can make the decisive result readable. What
does the actual content suggest about the shape of the scene? An edge in
a photo might continue beyond the display. A route might lead the eye
from a place in the illustration to its arrival time on the screen.
Keep the UI itself intact and the campaign art distinguishable.

Work in both directions. Move the artwork to make room for a telling
detail, or reframe the capture so a gesture, shape or line of type can
continue across the composition. Try a different surface or angle when
that changes what someone sees. Keep the parts that work together.

## Choose between studies

[Compare](project.md#keep-the-chosen-direction) at the same scale when there
is a decision to make. Refer to the user's brief and exclusions. A comparison
of layer data describes edits, not a preference.

## Trace the palette

Trace a theme token to its visible use, including mode and tint overrides. With stills,
compare controls and surfaces across states. [Sample pixels](project.md#sample-colours)
when a match matters. Distinguish observed colours from campaign choices.

Read the large colour areas of the strip including UI, art and type. Light and dark
areas swapping places can interrupt even a consistent palette. A different hue can
preserve the relationship. Where the rhythm feels accidental, try carrying the light
across the cut or letting it change at a meaningful turn. Preserve captured colours.
The viewer's **Colour areas** and **Light and dark** simplify this check. Return to
**Full detail** to judge local contrast and the meaning of status colours.

## Compose across the strip

Start each study on [one surface for the whole set](project.md#build-a-shared-scene).
Mark the cuts. Place the most telling moments from the app wherever they
give the story shape. Look from the opening to the ending, then back.
Which relationship holds the set together when the viewer can only see
a few slides at once?

Move type, screens and illustration together. A contour in the capture can
carry the eye across a cut. A repeated axis can turn separate views into
a collection. When that thought ends, let the next scene find its own shape.

When an element reaches a cut, decide whether carrying it across or
clipping it to its own slide helps the whole composition.
A device lying across a cut can show a different part of one screen on each
slide. Move, turn and scale it until each side holds what its headline names.
Keep crucial words, gestures and identifying details clear
of cuts. Check each panel alone, the opening group at store spacing and
the unbroken strip. A shared scene can connect two states or imply a
connection between unrelated events. Check the meaning against the app.

If an overlap hides a key detail, locate it in the source. [Stage the pair](project.md#sketch-a-pair)
to test what stays visible. For depth, use the editor to check perspective, material
and shadows. Follow a gesture, gaze or cue to its actual target and check the clearance.

## Check what the art says

Read the export before the notes. What action, fact or result does the drawing imply?
Read back a value from its geometry, checking direction, units, scale and rounding.
Check paths and pictures even if no text was detected. For a sequence, verify the item
and state across the cut. Preserve expressive abstraction when the metaphor is clear.
If a literal reading misleads, change the art, staging or claim and check again.

## Make the promise visible

Try [a small preview](#compare-exports) before zooming. A chart silhouette can
say “track your progress” even when the numbers are tiny. If the concept hinges
on a specific change in score, make that difference clear. Judge each scene
by the impression it needs to leave, including scenes that work as a group.

### Test the hierarchy

If the intended impression gets lost, try a different crop, a stronger
contrast in scale or a shift in emphasis. You can [hide a distraction](project.md#hide-a-layer)
to see what character or context disappears with it.

## Test the whole strip

Inspect [joins](project.md#check-the-joins) and the separate exports at the intended size.
When editing a shared element, check neighbouring frames too.

### Compare exports

These tools ship in `cli/design/` under the plugin folder, two levels above
the installed skill. Quote paths containing spaces. Use new output files and
keep the HTML private. It contains the supplied PNGs.

- For a first look, try `node <plugin folder>/cli/design/compare.mjs first.html --first-look 112 a.png b.png --against c.png`.
  Choose the simulated slide width in CSS pixels for your target. Each study
  starts with its opening alone. Reveal more at your own pace. **Hide images**
  lets you check what stayed with you. **Open full review** brings up the
  usual tools and any notes. Put `--notes` after the width if using both.
  Without a browser, open small copies in order before looking at a contact sheet.
  Already seen the whole set? Treat the comparison as a reread.
- `node <plugin folder>/cli/design/inspect.mjs document.json` lists `sharedBoxes`
  across slides even when the words and images differ. It matches layer type,
  exact [x, y, width, height] and enclosing group boxes before transforms.
  Check the named layers in the rendered strip. Similar placements can look
  different and different coordinates can look alike. `repeats` separately
  lists reused assets, vector names and identical path or SVG content.
- `node <plugin folder>/cli/design/compare.mjs review.html 1.png 2.png 3.png` embeds the
  local PNGs in a new private HTML file. Append `--against a.png b.png` for another
  study of any length, even a single sketch. **Compare sets** shows all strips at the
  same slide width. **Hide last** and **Reveal last** let you see what the final
  image changes without moving earlier ones. **Compare endings** lines up each
  set's last two images, even for different lengths. Single images stay visible.
- Pick one image per strip and use **Compare picks** to see those moments together.
  Within a set, **Any pair** shows distant slides. **Omit one** starts with the last
  image hidden. Artwork already exported in neighbouring slides stays in place.
- For a rough story comparison, try `node <plugin folder>/cli/design/compare.mjs ideas.html --notes ideas.json a.png b.png --against c.png a.png`.
  Supply a JSON array of plain strings, one per study. Each can describe the idea
  and where the viewer sees it. Images can be evidence for several moments or
  just one part of a scene. **Hide notes** to read the pictures alone. The HTML
  still contains the notes. Keep private working files out of the handoff.
