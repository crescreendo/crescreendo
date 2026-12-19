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
  art and intended composition. Label any proposed visuals. Specify which state,
  sample content and gesture would let the owner capture the missing evidence.

If a missing fact could change the lead, look for it in the supplied material and
ask only for the remaining detail. Keep a viable version based on what is known.

## Choose a story

What would someone come here for if the most photogenic screen disappeared?
Sometimes that picture is the point. A small change after an action, the language
of an empty screen or what remains on a return visit can be more revealing.

Let the pictures challenge your premise. Consider the material without assuming
a cover, phone or slide order. What becomes apparent when two things meet?
What could the viewer discover by waiting for the next image? Follow a promising
relationship far enough to see what it says about using this app.

Let the premise change the pictures too. Type can convey the pace of an action.
Scale can let someone discover what the app helps them find. A still, direct
view might do it best. Test a new promise against the brief and real experience.

## Choose between studies

Sketch where a possibility could win. Include the setup for a reveal or the actual
details for a comparison. For a local question hold the rest steady. When the premise
changes, let the copy, sequence and staging follow. If ideas converge, which
choices fit each idea and which came from the starting file?

Use [the viewer](#compare-exports) or compare at a similar size and level of finish.
Set the explanations aside. What can you tell at a glance? What feels unmistakably
like this app? What would you miss from the earlier version? A single sketch can
settle the question. If only one detail improves, try it in the stronger set.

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

Try the width as [one surface](project.md#build-a-shared-scene) when it helps.
Account for the gap and for each image seen alone. A reference may suggest a useful
relationship. Test it with the actual content. Check rights separately. A shared scene
can connect two states or imply a connection between unrelated events.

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

Try [a small preview](#compare-exports) before zooming. Could the picture still read
the same way without the key feature? Find the words, shape or change that distinguishes
the product. A small label can reward inspection when the idea already reads clearly.

### Test the hierarchy

If meaning depends on zoom, try leading with the result, bringing related states together
or letting a few words carry the distinction. Preserve enough context to identify the
subject. [Hide a distraction](project.md#hide-a-layer) and compare at the same size.
What became clearer? What character or context disappeared? A concept should convey the
benefit even while the interface is unknown.

## Test the whole strip

Follow the first thing you read, the shape that dominates and where your eye goes
next. **Any pair** puts distant slides side by side. A familiar arrangement can make
a change obvious or give the set a rhythm worth keeping across every slide.

Different arrows, underlines or drawings can repeat the same emphasis. Include art
already in the UI. Hide a later occurrence with its shadow or try the group together.
Check the whole strip and each image alone. If the subject can carry the emphasis,
give it that space and compare again. Keep a refrain that earns its return.

Where does the reason to care change? If a stronger story emerges, follow it through.
If a screen interrupts the idea, try moving or omitting it when length is open.
Reconnect artwork and recheck the new neighbours.

### Read the ending

Before the last image, what feels settled and what are you waiting for? Reveal it,
then look away. What would you tell someone about the app? Compare that expectation
with the real experience. Try the original UI as another set using **Compare picks**.

If they diverge, find the first moment where the impression changed. Test a repair
there. A final image can resolve a question, surprise or give a quiet pause. It needn't
introduce another feature. Compare the best versions in sequence. A self-check alone
cannot establish user preference.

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
- `node <plugin folder>/cli/design/inspect.mjs document.json` lists shared assets,
  vector names and identical path or SVG content in `repeats`. Match these and
  [rotations](project.md#compare-rotations) by slide and layer ID. A name and a
  path can flag the same layer. Look for visual echoes the reports miss.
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
