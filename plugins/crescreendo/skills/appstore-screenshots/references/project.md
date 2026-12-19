# Save and review the editable project

The installed plugin folder is two levels above this skill's folder. Substitute
its actual path in commands and quote paths containing spaces. Node.js 20.19+
runs both the bundled CLI and the optional tools under `cli/design/`.
Use new output paths in a private working folder. HTML studies may embed whole
screenshots, even when only cropped details appear.

## Establish the target

Read the connected service's `get_capabilities` for authentication, the document
schema and available operations. Names may have a host prefix. For connection
issues see the bundled [connection guide](connection.md).
Use [file transfer](tools.md#transfer-files)
and [editor instructions](tools.md#open-the-editor)
from the same plugin. For new work, check that the service supports `create_draft.app`.

Check `canCreateSet` and `aiAccess.firstApp` for the selected app. `firstApp`
says whether it is the account's first app and how many picture credits remain. For edits, check the document’s
`aiAccess.canEditWithAi` in `get_project`. If access runs out, preserve the work,
explain the limit and offer a local handoff. Keep the actual source and request ID.

- For a revision, read the existing document with `get_project` and follow the
  [revision path](#render-and-revise). Preserve its ID, bindings and manual edits.
- For a new set on an account connection, use the matching `appId` from `list_apps`.
  Supply `app: { appId }` in `create_draft`. Reserve `source` and `complete_reconstruction`
  for reconstruction. If saving a real recording is part of the job,
  [add_recording](app-run.md#7-put-the-recording-in-the-app) can supply the app ID.
- Guest draft access alone does not give access to account apps. With a guest
  connection, unavailable tools or no matching app, continue with a
  [local handoff](#local-handoff). For a cloud save, explain which account
  connection or app selection is missing. Recheck access when it changes.
  Never invent a recording or start a paid adaptation to get an app ID.
- Explore fonts, models and decorations with `search_assets` or inspect local files.
  Try the actual words alongside the UI. Check coverage, weight, wrapping and
  the rendered face. Report any substitutions. See the [device guide](device.md).

## Bind images to the set

For [Crescreendo pictures](pictures.md#draw-a-picture-in-crescreendo),
plan the space in the design and save a working set with the assets you have.
Add the returned upload to a revision of that document. Leave out unresolved
image references.

For local files, including artwork made with the host, keep a row per input with
its file, byte count, SHA-256, `resource.id`, intended destination
and finalised `uploadId`. Use the exact file described to `prepare_upload`. Run
`node <plugin folder>/cli/dist/crescreendo.mjs upload <project-directory> --prepared <private-response.json> --origin <verified-app-origin>`,
then `finalize_upload`. Keep tickets private. Each binding to a new draft needs its own
upload, even when `add_recording` used identical bytes. Give that distinct transfer a new
request ID.

| Destination | Example for an image with resource ID `home` |
| --- | --- |
| `document.assets[].id` | `home` |
| Image or device screen `assetRef` | `asset:home` resolves to the declared asset `home` |
| `screenshots[appImageIndex]` | `home` in screen order, independent of the asset array |
| `create_draft.resources` | Finalised upload UUIDs for this draft's resources, including artwork |

Check the rows before saving. For a missing image compare the declared ID, reference and
resource descriptor. For `resource_mismatch` start with any IDs in `details.resources`.
If none are given, trace each upload to its earlier attachment and compare hashes and
sizes. A successful `create_draft` saves the set as a project of that app and
consumes the uploads. Use the intended title and real set on the first save.

## Sample colours

To [trace a colour](art-direction.md#trace-the-palette), run
`node <plugin folder>/cli/design/palette.mjs samples.json new.html` and open the result
locally. It embeds the full PNGs. Keep it private. Paths are relative to the JSON file.
Start with just `file` and `label` for each image. Tap a picture or enter a coordinate.
Save useful locations in `points` to repeat the reading. Add exports as images beside
the sources and any independently verified sRGB hex colours under `values`.

```json
{
  "values": { "Declared selection tint, light": "#245AA4" },
  "images": [
    { "label": "Inbox", "file": "inbox.png", "points": { "Selected tab": [80, 950] } },
    { "label": "Slide 1", "file": "1.png", "points": { "Headline": [92, 160], "Paper": [92, 136] } }
  ]
}
```

Use zero-based pixels from the top left. Check flat interiors and nearby points at full
size. The browser reads one pixel through an sRGB canvas. Wide gamut, transparency,
antialiasing and colour management can change the reading. Selecting a swatch compares
its relative luminance with each opaque sample. A ratio describes just those two pixels.
Where the background varies, check the weakest visible spot on the actual export.
Without a browser, use a local colour picker or record the visual relationship and
leave unmeasured values open.

## Sketch a pair

For a flat study of two details with text on both panels, use
`node <plugin folder>/cli/design/studies.mjs pair.json new.html > poses.json` with
your own local file paths. Keep the HTML private. It embeds the complete PNGs, including
pixels outside crops. Start with two details in reading order. Each `rect` is
`[x,y,width,height]` in the original PNG. This tool shares sources and copy across its studies.
The editor can also show different copy, text-free layouts or several devices. This example assumes a 1000 × 2000 capture.

```json
{
  "canvas": { "width": 1000, "height": 2000 },
  "details": [
    { "file": "day.png", "name": "Day", "rect": [100,240,420,120], "copy": "Pick a day." },
    { "file": "day.png", "name": "Entry", "rect": [100,1480,800,240], "copy": "Read it." }
  ],
  "studies": [
    { "name": "Apart", "type": [[70,180,115],[70,180,115]],
      "views": [{"at":[350,800],"width":850},{"at":[1500,1200],"width":850,"crop":[0,1380,1000,450]}] },
    { "name": "Together", "type": [[70,180,115],[70,180,115]],
      "via": [[420,730],[1460,1390]] }
  ]
}
```

- Place the centre of each detail on the [wide canvas](#build-a-shared-scene). With
  `via`, those two points determine the position, uniform scale and rotation of a
  single capture. With `views`, give each its own `at`, displayed `width` and optional
  clockwise `angle` in degrees. The width applies to the crop if given. For two
  different states, use two views in **both** studies. Move their targets and
  change which sits in front with `front` (0 for the first, 1 for the second).
- Each `type` triple gives the local left, first baseline and size in that panel.
  Use `\n` in the copy for line breaks. Optional `background` and `ink` take six-digit
  hex colours including #. Compare the sketches with and without type and spacing.
- Compare **Originals and marked details** with **Details** in the sketches.
  Margins measure the entire projected mark against its intended
  panel. Check negative edges, cuts at the source crop and intersections with the
  front view. The geometry uses full rectangular planes, even outside the windows.
  Read the pixels for text collisions, rounded edges, shadows and actual legibility.
- `results[].poses` contains the unrotated aperture `frame` and its centre rotation
  `angle` in source order. Add the [chosen body](device.md#check-the-box-before-tilting)
  about that centre. Set the paint order from `front` when building. For depth,
  recheck the projected details in the real export. Keep the starting marks so the
  next camera choice can be compared on the same evidence.

## Keep layout choices open

While exploring, share resources and measurements freely. A helper that always
puts a title in the same box makes it hard to see what another idea could do.
Let the scene choose the box independently of the type style, or the
[device treatment](device.md#choose-the-surface-and-pose-independently) independently
of the screen. If a helper overwrites a choice, adapt it or place the layer directly.
Keep deliberate defaults and user edits. On a saved draft, the optional
`node <plugin folder>/cli/design/spread.mjs document.json` report shows what survived:

- `layout[].scope` lists top-level IDs by effective projection. Omitted scope allows
  panorama. Follow a nested layer to its top-level parent for clipping.
- `text` gives local boxes, alignment, explicit breaks, layer styles and any
  linked style IDs and overrides. Inspect the render for actual fonts and wrapping.
- `layout[].visuals` lists local boxes for non-text layers, including groups,
  with a direct image or screen reference where present. Both box lists use
  `[x, y, width, height]`. Compare placement and scale even when sources differ.
  Check parent transforms, clipping and actual visible content in the images.
- `devices` gives the specified frame and material settings. Inspect painted
  bezels, lighting and shadows in the export.

Use these facts to check a choice against the intended design. Repetition alone
doesn't establish how it got there or whether it helps.

## Build a shared scene

Keep the normal slide dimensions. Sketch across adjacent windows of width W and
height H. With document gutter G (default 0), window i starts at `i * (W + G)`
from the start of the study, counting from zero. A span of n windows is
`n * W + (n - 1) * G` wide. The gutter is artwork omitted between exports.
Use G = 0 for a continuous edge. A preview's visual gap does not change the artwork.
Preserve an existing deck's gutter when adjusting one scene.

For local coordinate calculations you can import `spread` from the plugin's
`cli/design/spread.mjs`. This example uses consecutive frames `left` and `right` and new top-level
layers positioned in the wide drawing. Here the ground covers both frames.

```js
const scene = spread(document.canvas, 2)
ground.frame = { x: 0, y: 0, width: scene.width, height: scene.height }
left.children.unshift(scene.on(0, ground, 'panorama'))
left.children.push(scene.on(0, phone, 'panorama'))
right.children.push(scene.on(1, headline, 'home'))
```

The optional third argument sets projection on that root only. Omit it to retain
the input setting. The helper subtracts the chosen window's left edge from the root x. Indices are local
to this scene, even in the middle of a deck. Child positions stay local to their group.
Store each root **once**. The editor projects its visible parts into adjacent windows.
Keep a single binding for a spanning phone. Give separate devices their own layer IDs
and bind each screen to its source. Keep the ordinary frame order and indices.

In a fresh document, put the continuous ground first in the leading frame. Give each
device the home where it chiefly appears. Use `scene.on(1, rightPhone)` to move its
wide coordinates into the second frame. A device registered far from its visible
part can raise `mockup-not-visible` on its home export. Check the actual output there.
Later frames normally paint over earlier ones. For the opposite overlap, set the
root paint order independently of the homes. On revisions check existing root
metadata under `extensions.crescreendo`. A `projectionScope` of
`home` clips at that frame. Explicit `panoramaPaintIndex` takes precedence over
`panoramaPaintOrder` bands. Preserve the saved stacking scheme and check the render.

Run `node <plugin folder>/cli/design/spread.mjs document.json` for a list of adjacent
`joins`. The report counts panels from 1. Read the sources assigned to each frame.
`bothHomes` lists assets assigned on both sides. `spanningRoots` lists layers whose
root boxes reach both windows with projection enabled. Look for the continuous
shapes here too. A layer can span a cut with no duplicate assignment. The source
lists use explicit asset references from images, fills and bound screens, including
those inside groups. Look at the images to find out whether they actually show
different parts or states of the subject.

Under `roots`, follow the ground and devices from `home` to `boxPanels`.
`offsetFromHomeCentre` and `anglesXYZ` help spot a helper that keeps the same placement.
These are untransformed boxes. A posed corner, group child or shadow can reach a window
that the root box misses. [Check the joins](#check-the-joins) in the actual PNGs.

## Compare rotations

The same `spread.mjs` report lists `rotations` across the strip, including UI crops and
nested layers. Each entry gives the home slide, ID, type, parent IDs and local X, Y, Z
angles in degrees. Hidden branches are skipped. Parent transforms, scene cameras,
pixels already tilted in an image and actual visibility after clipping need visual review.

For a [pose comparison](device.md#compare-the-finished-poses), choose the IDs that carry
the gesture. Use a group ID for a group turn. Select a child too only if its own turn
is part of the comparison. Respect fixed artwork and user choices.

```sh
node <plugin folder>/cli/design/spread.mjs document.json --level phone card > upright.json
```

Use real IDs and a fresh output path. The result is a bare design document, even for
a snapshot input. It zeros only the chosen layers' local rotations. Render locally
with the same resources. Keep the saved project intact. Check linked and separately
positioned details after rendering. For a new layout, move those pieces together.

## Hide a layer

To [see what a detail contributes](art-direction.md#test-the-hierarchy), hide it in a
copy. Choose visible layer IDs from the document. A group hides its children.
One panorama layer disappears everywhere it projects. Separate layers such as
a label or shadow have their own IDs.

```sh
node <plugin folder>/cli/design/spread.mjs snapshot.json --hide label shadow > study.json
```

Use a fresh output path. Render this bare document with the original resources.
Keep layer IDs stable. Rebuilding with new IDs can change noise patterns even
on untouched backgrounds. Check what changed outside the area of interest.
The preview leaves space where the layers were. Edit a copy to try a new layout.

## Frame a detail

Locate the visible outer stroke, label and state in the original pixels. Choose which
belong together. Use the clear space on each side to place the cut. Follow rounded
corners and translucent areas into their surroundings. A control may need its parent
heading, the place that opens it or the affected content. Check which of those clues
survives at the final size. Match the claim to the visible state.

For an enlarged detail that should follow its mockup, use an IMAGE with a
`linkedMagnifier` presentation, the original `sourceLayerId` and a percentage `sourceRect`.
For a separate FILL crop from a W × H source into a w × h box, the painted scale is
`s = max(w/W, h/H) * crop.scale`. A crop starting at source pixel (u, v) needs
`crop.x = 100*u/(W-w/s)` and `crop.y = 100*v/(H-h/s)`. When an axis fits exactly,
its only valid start is zero and the focus can stay at 50. If there is no room for the
intended crop, resize the box or change zoom.

To check the saved values, run
`node <plugin folder>/cli/design/inspect.mjs document.json measurements.json`.
Supply original pixel sizes by asset ID. Measure each subject in the original image
independently of the crop. Give its image layer ID and optional bounds as
`[left, top, width, height]`. When several edges are plausible, name the one you
measured. For a soft shadow, check the space beyond the stroke separately.

```json
{"sources":{"home":[1080,2400]},"subjects":{"detail":{"rect":[80,600,420,160],"edge":"outer button stroke and label"}}}
```

For ordinary FILL images, compare the source rectangle and percentages with the original.
`suppliedSubject` repeats your input. The script reads no pixels. Its `gaps` are distances
in source pixels to that boundary. A negative gap means the crop crosses it. Check
unequal margins against the intended alignment. These are
local rectangles before corner clipping, transforms or overlaps. Check those effects
and the [apparent shape](device.md#read-the-outline) in the actual PNG. Follow each
added stroke around the detail and read the content underneath it. Linked
magnifiers use their own source rectangle and are outside this calculation.

## Render and revise

1. For a new set, send `create_draft` with the target `app`, title, request ID, document, resources and
   screenshots. Inspect any device boxes adjusted on save. Open the returned `editorUrl`
   and keep the editor available. Read back the saved project. Compare the saved device,
   tilt, framing, materials and layer order with the selected study. Recheck any adjusted
   frame in its neighbours. Preserve existing manual screen framing on revisions.
2. Use `render_project` on its revision. Poll `get_render_result` for that same job. A missing
   editor needs the tab opened or reloaded. Save all successful PNGs immediately in a folder
   for this revision and job. Frame links last a minute. Verify the hashes and frame indices.
   Check failures and diagnostics. If available, use `preview_listing` on a job with the opening three
   slides together (all slides for a shorter set). If the sheet would give away
   the ending, [preview the images in order](art-direction.md#compare-exports)
   first. Use the listing's reported scale for context. It's an approximation.
3. Follow the [visual review](../SKILL.md#review-the-saved-result). When the
   result has `review`, skip the contact sheet if `sheetFirst` is true to find the individual
   images in `indices` order. Read the same job again while `remaining` shrinks. Open the
   saved PNGs for details and whenever individual previews are absent. Before presenting,
   check the saved revision still matches. If the user edited it, reconcile.
4. For a change, read `get_project`. Preserve existing bindings. Send only new or replacement
   uploads in `apply_project_revision.resources` with the complete revised document, screen
   order and latest `base` revision and hash. Repeat the render and review. Retry an uncertain
   mutation with the identical request and request ID. On `editor_busy`, let the user finish.
   If `render_project` offers `frameIndices`, you can recheck changed slides and affected
   neighbours by zero-based index. On `render_review_required`, finish any pending images
   or render the listed indices on the latest base revision. Inspect those images before
   presenting again. Export the complete final set from one saved revision.

## Check the joins

Inspect the assembled exports. For intended connections, follow the contour, gradient,
edge thickness and shadow across the cut with and without a gap.
With the optional [comparison viewer](art-direction.md#test-the-whole-strip),
choose **Adjacent pair**, then **Join at 1:1** and scroll down both
edges together. Switch versions at a detail to compare its position. The
view starts at the top, aligns the original PNGs there and removes preview spacing.
Return to **Fit pair** and toggle **Spacing** to see how the path reads with a gap.
Check that each slide preserves the details it needs to communicate.
For unexpected intrusions,
trace the layer to its furthest visible point, including the ends of rows and controls.

Could a horizontal move alone keep two details on one rigid object inside their
respective windows? Measure their left and right edges **after projection**. Include
the desired breathing room. Use wide coordinates at document scale, adding the
window origin of the export where each edge appears. Assign the intended destination
of each mark with a zero-based panel index, even if the mark missed it.

```js
const study = spread({ width: 1320, height: 2868 }, 2)
const range = study.shiftRange([
  { panel: 0, left: 1340, right: 1380 },
  { panel: 1, left: 1350, right: 1470 },
])
```

The first mark needs at least 60 px leftward. The second allows only 30 px.
Here `minDx` is −30, `maxDx` is −60 and `shortfall` is 30. Recompose and measure
again. When the range intersects, any shift from `minDx` to `maxDx` keeps the
marked extents inside (positive moves right). `lowerMark` and `upperMark` index the
limiting marks from zero. Recheck the render for occlusion, vertical cuts and legibility.

If the cause is unclear, temporarily hide the suspected layer in a local study or render
the affected frame in isolation. Keep the same canvas, fonts, framing and bindings. A
partial export of a deck can still include its neighbours. Confirm that the hidden
object disappeared and the other layers stayed put. Compare both images. When the
next panel should be unaffected, a pixel difference there can reveal a small intrusion.
Inspect what changed, including shadows. Adjust the responsible layer, cut or stacking
order while preserving the intended connection. For a clean break after a spread, a
new background layer above the previous scene can end it at the intended edge.
Recheck every affected window and both outer neighbours in the assembled deck.
Keep diagnostic changes out of the user's saved project.

## Local handoff

The bundled CLI checks and packs documents. Final PNG rendering needs the open
Crescreendo editor. When the schema or resources are missing, provide the supported
copy, layout, asset list and any labelled sketches. Say which part is pending.
For a brief without visible UI, follow [partial evidence](art-direction.md#work-with-partial-evidence).

When you can build a document, give the user the editable file,
screen order, source notes and any build script. Review local exports at listing size
and label simulated previews. If rendering is unavailable, identify what is unchecked.
Where files and licences allow, include a checked ZIP.
The local CLI needs the actual image, font and model files, even for editor-supplied
fonts and models. Match the faces used by layers and styled ranges, including
nested text. Check that the file for each face covers its weight and style.
Put them under the workspace. In `spec.json` provide `title`, file
descriptors in `resources` with workspace-relative paths, `screenshots` in screen order and
any supporting files in `attachments`. Keep tickets and private responses out of the package.

Run the plugin CLI (`node <plugin folder>/cli/dist/crescreendo.mjs`) with these arguments
in order, using a fresh workspace and a new archive path.

```text
init <workspace> --document <document.json> --spec <spec.json>
check <workspace>
pack <workspace> <project.zip>
```

Resolve `check` issues before packing. If a file cannot be shared, identify the missing
dependency and hand over the available sources. Resume the requested cloud save
and visual checks when the target is known.
