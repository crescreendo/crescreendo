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

Before you design, check `canCreateSet` for the selected app in `list_apps`. An app that is not there
yet can take its first set. `aiAccess.firstApp` says how many picture credits remain for the account's first app. For edits, check the document’s
`aiAccess.canEditWithAi` in `get_project`. When the plan refuses something, explain the
limit, link the `plansUrl` from the reply and offer what the plan still allows, such as
working on the set they have. Keep the actual source and request ID.

- For a revision, read the existing document with `get_project` and follow the
  [revision path](#render-and-revise). Preserve its ID, bindings and manual edits.
- For a new set on an account connection, supply `app` in `create_draft`: the matching
  `appId` from `list_apps`, or the app described by its real name and its store ID or
  repository. Crescreendo finds that app or adds it to the account with the set. On
  `app_name_exists`, ask the user whether it is the app named there and send their answer
  as `sameName`. Never save to a different app. Reserve `source` and
  `complete_reconstruction` for reconstruction.
- With unavailable tools, tell the user how to connect their account. Recheck access when
  it changes. Continue with a [local handoff](#local-handoff) only if they
  decline or it cannot be connected.
- Explore fonts, models and decorations with `search_assets` or inspect local files.
  Search fonts by look as well as name. The reply lists the looks it knows and how to
  fetch a file for local drawing.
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

The editor's side panels offer the user what the set holds, on a slide or not. Bind the
app icon (`kind: 'appIcon'`), app artwork worth trying and every clean capture, the
captures in `screenshots`, even when the design leaves them out. A drawing is listed under
Images by itself. Mark one that shows an app feature's icon with
`extensions: {crescreendo: {role: 'featureIcon'}}` to list it under Icons.

Check the rows before saving. For a missing image compare the declared ID, reference and
resource descriptor. For `resource_mismatch` start with any IDs in `details.resources`.
If none are given, trace each upload to its earlier attachment and compare hashes and
sizes. A successful `create_draft` saves the set as a project of that app and
consumes the uploads.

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
  Check the render for unintended collisions, clipped corners and shadows.
- `results[].poses` contains the unrotated aperture `frame` and its centre rotation
  `angle` in source order. Add the [chosen body](device.md#check-the-box-before-tilting)
  about that centre. Set the paint order from `front` when building. For depth,
  recheck the projected details in the real export. Keep the starting marks so the
  next camera choice can be compared on the same evidence.

## Explore one idea

Use `cli/design/studio.mjs` locally. Register PNG, JPEG or WebP bytes in
screenshot order. Other artwork takes `{bytes,kind:'illustration',origin:'generated'}`.
Font faces take `{id,family,weight,style,bytes}` with a number or range for weight.

```js
import { createStudio, text, place, shoot } from '<plugin folder>/cli/design/studio.mjs'
import { writeFile } from 'node:fs/promises'

const studio = await createStudio({canvas, count, images, fonts})
const {sources,sheets,parts} = await studio.discover()
await writeFile('sources.json', JSON.stringify(sources))
for (const [i,png] of sheets.entries()) await writeFile('sources-'+i+'.png', png)
```

Open the PNGs. Numbers refer to sources and their details, starting at 1.
Each source has a `key`, pixel size, sampled palette and `details` with original
`rect:[x,y,width,height]`. These are texture and edge samples. Check crops
against the originals. Pass `{regions:{[key]:[rect,...]}}` to see your own.

**Sketch with the materials.** Use a board number (`parts['1.1']`), an image
key, a region `{key,rect}` or an editable layer as a reusable part. Use unique
placement IDs. List items back to front across the [spread](#build-a-shared-scene).
Each window can hold any number of items. Use one hex background or one per window.

```js
const first = await studio.sketch({parts, background, items:[
  {id:'spot',shape:'ellipse',color:ink,width:diameter,at:point},
  {id:'feature',use:'1.1',at:point,width},
]})
const next = await studio.sketch({base:first, items:([spot,feature])=>[
  {...spot,at:{on:'feature',uv:[1,0]}},
  {id:'device',use:'1',width,at:centre,angles},
  {id:'feature',use:feature.use,zoom:'device',width,offset},
]})
await writeFile('study.html',await studio.review([first,next]))
```

- `at:[x,y]` pins the centre by default. Owner defaults to the panel nearest
  the frame centre. Pass `home` for a specific cut. A region gives a loose
  crop. `zoom` links it to a mockup of that capture instead. For other items,
  `at:{on:id,uv:[u,v],offset:[dx,dy]}` follows a frame or zoom during authoring.
  Use `pixel:[x,y]` instead of `uv` for a source pixel on a mockup.
- For editable type, pass `type:{fontFamily,fontSize,color,...}` on the sketch,
  then `{id,text,at,width,style}` per item. Override `height` for wrapping.
  Rough shapes take `shape:'rect'` or `'ellipse'`, width and optional height.
  Replace one with `{id,use:art,at,width}` when ready.
- Insert `{camera:lens,items:[{id,use,home,width,at:[x,y,z],angles},...]}`
  for [shared depth](#compare-camera-views). Inspect `view.cameras` for conflicts.
  A branch inherits materials, type, background and items. Supply a new list
  or edit a copy in a function. Change any of them without altering the base.

**Compose existing layers or custom builders** with `studio.study({name,background,entries})`.

```js
// Example with shared depth. Supply your own subjects and camera settings.
const camera = shoot(subjects, lens)
const entries = [
  {home, layer:backdrop},
  ...camera.placements,
  {home, layer:studio.screen('detail',key,{surface:'image',crop,at,width}), scope:'home'},
  {home, layer:place(art,{at:camera.point(mark)})},
]
const sceneView = await studio.study({name,background,entries})
```

Use any subset. A [camera](#compare-camera-views) can drive the composition
from the outset. `mark` is a point in its 3D space. For an independent crop,
`at` is a point in the spread. To follow a device use a [linked zoom](#recompose-a-scene).
`home` is the zero-based owner. A root can cross cuts by default. Set
`scope:'home'` for a local cut, or `scope:'panorama'` to allow a continuation.

**Sample geometry** with `const {views,groups} = await studio.explore({panels,background})`.
This keeps a subject per window and reserves an upper or lower band for any title.

- Each panel needs a capture `key`. Optional `focus` is a source pixel rectangle,
  `title` a measured text layer and `companion` another capture key.
  `joinNext:true` aligns neighbours where possible. Scope defaults to `home`
  here. Use `panorama` for a subject that may cross a cut.
- `art` takes layers arranged together. The drawing moves with the subject
  at its supplied size. Relative positions and overlaps survive, including
  coincident centres. Use spread entries in `underlay` or `overlay` for
  independent elements, or compose their relationships directly in a study.
- `body` can set surface, angles, look, frameStyle or cutout as in `studio.screen`.
  Available `modes` are `['whole','close']` plus `'zoom'` and `'crop'` with a focus.
  A loose crop includes context unless `tight:true`. Check edge cuts and overlaps.
- `views` shows different spatial arrangements. `groups[i]` contains all studies
  nearest that view. `samples`, `limit` and `seed` adjust search size, preview
  count and starting offset. No view is ranked for quality. Primary IDs are
  `subject-1`, `subject-2`, … with `-zoom` and `-companion` where present.

**Work with any study**

- In `studio.screen(id,key,{surface,at,width,angles})`, `at` pins
  `anchor:[u,v]` (default centre). `width` keeps the source proportions.
  Pick a [surface](device.md#choose-the-surface-and-pose-independently) per use.
  `device` is `'iphone-17'` (default) or `'android-phone'`.
  `model` is the physical phone with optional `fov`, `hardware` or `screen`
  gives a measured front, `flat` a custom rim via `frameStyle`. Pass
  `look:{colorway,appearance,bezelColor}` for the body's colour and finish. Choose `cutout`
  for the actual capture (default `none`). `image` gives a loose layer with
  optional `crop:[x,y,width,height]` in source pixels. All accept XYZ `angles`
  in degrees. Use [shoot](#compare-camera-views) for a shared camera.
- Give text a `style` with `fontFamily`, `fontSize` and the intended weight,
  alignment and spacing. Reuse [SVG art](pictures.md#draw-editable-illustrations)
  with `place(art,{at,width,rotation})`. A root can also be any measured editor layer.
- Use `studio.vary(view,{replace,arrange})` with the original view in the same
  Studio. Replace by ID with a layer to keep the cut and paint order, an entry
  to change home or scope, or `null` to remove it. Use `arrange: entries => …`
  to insert or reorder roots. Keep the script and inputs to recompute later.
- Open the file with and without gaps. The notes and `studio.compare(a,b)`
  describe changes to roots, bounds and cuts. `sources` and `surfaces` list
  the one-based home panels with different captures and forms (e.g. crop
  or mockup), respectively. Check the pictures for emphasis and story.
  Widths are before projection. See `view.facts` for starts and poses.
  Pass one or more studies to a local Playwright browser, e.g.
  `const board = await studio.sheets(browser,[sceneView],{panelWidth:150})`.
  Save both PNGs with `writeFile` using `board.listing` and `board.joined`.
- After visual review, `studio.select(chosen)` returns `document`, `screenshots`,
  and used `images` and `fonts` IDs for [handoff](#local-handoff). Keep the files
  and any required models. Compare with the matching full-size editor PNG bytes via
  `studio.review([chosen,chosen],{renders:[null,pngs]})`. [Verify](#verify-the-export)
  the saved document and export separately.

## Keep the chosen direction

For a decision in chat, share a PNG, never the private review HTML. The same rows
can show just the relevant interval of slides, with the neighbouring layers in place.
Label the sketches in chat and identify any approximate device treatment. Before
waiting, save each option under its label in the private work folder with its
source, inputs and checkpoint. Keep the preview that the user actually saw.

```js
// browser is a Playwright browser supplied by the caller. first and last are
// zero-based and inclusive. Omit range for the entire set.
const {listing,joined} = await studio.sheets(browser,views,{
  analysis:false, panelWidth:240, range:[first,last]
})
await writeFile('options.png',listing,{flag:'wx'})
```

If no browser is available, use existing preview PNGs. Ask only about the choice
that matters. The user's latest instructions override the earlier direction.

```js
// Before sharing, save each option with a distinct ID.
for (const [i,view] of views.entries()) {
  await writeFile(`option-${i+1}.json`,JSON.stringify(studio.checkpoint(view)),{flag:'wx'})
}

// Once the user picks an option, keep their instructions with it.
const option = JSON.parse(await readFile(`option-${chosenId}.json`,'utf8'))
const checkpoint = {...option,keep:userWords}
await writeFile('choice.json',JSON.stringify(checkpoint),{flag:'wx'})

// Later, create a fresh Studio from the same files, canvas and count.
const saved = JSON.parse(await readFile('choice.json','utf8'))
const base = await studio.resume(saved)
const selected = studio.select(base)
```

Use `readFile` and `writeFile` from `node:fs/promises`. Resume verifies the chosen
document and resource identities. For sketches, branch with `studio.sketch({base,items})`
to retain pixel links and the camera. For direct studies, use `studio.vary`.
For custom builder functions, use `studio.resume(saved,buildOriginal)` with your
trusted original function receiving the fresh Studio. The checkpoint contains data
only. If inputs differ, reconcile them. Never replace newer editor work with a checkpoint.

## Keep layout choices open

For a [local sketch](#explore-one-idea) the width is the sum of the windows and gutters.
Use the actual aspect ratio, real screens and artwork. Keep guides out of the pixels.

- Check the [headline at listing size](art-direction.md#set-type-at-listing-size)
  with actual font files. When comparing faces, keep the surroundings
  and preview scale consistent. Check the glyphs.
  Some SVG renderers silently omit text or substitute a face.
  If that happens, use an available font-aware renderer, such as a local
  browser with loaded font faces or the editor, and inspect the new PNG.

- A simple rim can stand in for a device in a sketch. Identify approximations
  when sharing it. Preserve the [artwork](pictures.md#draw-editable-illustrations)
  as separate layers in the intended paint order.

Use the same pixels to inspect the continuous layout and a gallery with
spacing. In a local `.mjs` file, substitute the installed plugin path and
the actual dimensions and count. Use fresh paths for revisions.

```js
import { writeFile } from 'node:fs/promises'
import { spread } from '<plugin folder>/cli/design/spread.mjs'
import { proofStrip } from '<plugin folder>/cli/design/strip.mjs'
const canvas = { width: 1320, height: 2868 } // Google Play: 1080 × 1920
const scene = spread(canvas, 5)
const { joined, listing, panels } = await proofStrip(scene, 'wide.png')
await writeFile('sketch.png', joined)
await writeFile('sketch-listing.png', listing)
```

`panels` holds individual PNG buffers. For the final check, pass an array
of the saved PNG paths in export order in place of the wide PNG. Use
`{ panelWidth: 180, gap: 8 }` as the optional third argument to change
preview size or spacing. A single slide has identical views. If the
helper is unavailable, make the same crops and views locally.

Keep each source and its previews intact. Open both images in a tool that
shows the pixels. For a single slide, viewing one copy is enough.

### Compare the layouts

To see the composition map or compare existing previews, use a fresh
output name and pass the inputs
in the desired row order. Use one input type per sheet.

```sh
node <plugin folder>/cli/design/review-studies.mjs review.png draft
node <plugin folder>/cli/design/review-studies.mjs options.png first-listing.png revision-listing.png
```

- A render folder holds `snapshot.json` and numbered exports starting at
  `1.png`. The sheet shows the images beside their layer boxes.
- Document JSON files show just the layout maps. Check the actual render
  before judging the result.
- Matching PNG previews show broad light and dark areas. With no inputs,
  the helper finds `sketch-listing.png` and `sketch-*-listing.png` in the
  working folder. Pass explicit paths to select particular versions.
- For optional [imported layout comparisons](library.md#use-a-layout-map),
  pass the corresponding render folders or document JSONs first.

Compare the shapes first. On layer maps coral marks text, pale boxes mark
app screens, blue marks other layers and the bar shows a solid frame fill.
Maps approximate projected root planes across export windows, including XYZ
and camera when supplied. Groups stay together. Compare the actual exports
for joins, visible crops, artwork, gradients and text.

If a tool fails, try another available local render or viewing
method. If you cannot see a required image, report the limitation and
leave that decision open. Keep sketches private and separate from full-size renders,
without extra paid calls, uploads or cloud projects. Use the supplied editor
renderer for the chosen design when available.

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

Work in design pixels across all export windows. Window i starts at
`scene.windows[i].left` (zero-based). Use zero gutter for a continuous edge.
The document gutter omits artwork between exports. Preview spacing only
separates the pictures. Preserve the gutter on edits.

For a shared surface, choose one origin and axes. This example places two
editable devices along it and pins upright artwork to the same surface.
Move the origin or change the view once to recompose the whole scene.
Use any ordinary wide coordinates for independent objects.

```js
import { spread, plane, pin } from '<plugin folder>/cli/design/spread.mjs'
const scene = spread(document.canvas, document.frames.length)
const desk = plane({ origin: [scene.windows[1].left, document.canvas.height/2] })
const pair = [
  { home: 0, layer: desk.place(leftPhone, [-gap/2,0], [1,.5]) },
  { home: 1, layer: desk.place(rightPhone, [gap/2,0], [0,.5]) },
  { home: 0, layer: pin(illustration, desk.point([0,offset])) },
]
const room = scene.openings(pair, 0, [top,bottom])
const rows = scene.arrange([...pair, { home: 0, layer: headline, scope: 'home' }])
const frames = document.frames.map(frame => ({ ...frame, children: rows[frame.index] }))
```

- `plane` takes optional `rotation` (Z degrees) and `tilt: {rotationX,rotationY}`.
  Rotation carries positions and local turns together. Shared depth uses
  unposed physical mockups in orthographic projection. For a separate camera,
  flat card or upright type, `pin(layer, point, anchor)` preserves its own view.
  Both helpers take an optional anchor in original frame fractions, from
  `[0,0]` top left to `[1,1]` bottom right, default centre. Gap and offset are
  distances along the chosen axes.
- `openings` returns free [left,right] intervals in wide X coordinates over
  the given vertical band. Supply only the roots you want to avoid. It uses
  projected rectangular planes, clipping and gutters. Check transparent
  areas, thickness, shadows and actual type against the render.
- For new frames give `arrange` each root once in paint order, back to front.
  Give a spanning phone one binding and a home where it appears. Scope
  defaults to the layer setting or `panorama`. Use `home` to cut at the frame.
  The output stores ordinary independent layers with global `panoramaPaintIndex`.
  For revisions use `scene.on(i, layer, scope)` on individual new roots.
  Preserve existing order and bindings. Both helpers subtract the window's
  left edge from root X. Children stay local.

Run `node <plugin folder>/cli/design/spread.mjs document.json` for a list of adjacent
`joins`. The report counts panels from 1. Read the sources assigned to each frame.
`bothHomes` lists assets assigned on both sides. `spanningRoots` lists layers whose
root boxes reach both windows with projection enabled. Look for the continuous
shapes here too. A layer can span a cut with no duplicate assignment. The source
lists use explicit asset references from images, fills and bound screens, including
those inside groups. Look at the images to find out whether they actually show
different parts or states of the subject.

Compare `roots[].boxPanels` with `projectedPanels` after rotation and clipping.
`joins[].projectedRoots` names the root planes crossing each cut.
Check thickness, transparency, children and shadows in the [actual PNGs](#check-the-joins).

## Recompose a scene

Place only the elements that should follow each other in the same dependency
chain. For example, connect a detail to a device and rest a drawing on its edge.
Add these entries after the phone. A background can also depend on a later root.

```js
const linked = [
  {home:0, id:'detail', from:['hero'], make:source =>
    studio.zoom('detail',source,region,{width,offset})},
  {home:0, id:art.id, from:['detail','hero'], make:(detail,source) =>
    place(art,{at:studio.mark(detail,[1,1],source)})},
]
```

- List roots back to front. `from` supplies arguments in order. `region` is
  a rectangle in original pixels, `offset` a pair of spread distances.
  Use `studio.mark(layer,[u,v])` for frame fractions or `studio.pixel(phone,[x,y])`
  for a point inside the capture. When removing a source, also change its dependants.
- `studio.inspect(view,xy)` returns the window, edge distances and root bounds
  at a spread point in paint order. Transparent areas count. Shadows do not.
- Supply optional flat `tiles` keyed by root ID for groups, complex paints or
  special effects. Check wrapping, masks, edges, lighting and depth in the export.
  For custom hardware, `scene.mjs` and `scene-preview.mjs` accept measured
  aperture fractions through `screenMap` and the preview's `apertures` by phone ID.
- Relationships recompute in the script when you vary the study. The saved
  layers move independently in the editor. UI Zoom keeps its native link to
  the source image and pose.

## Compare camera views

Within one study, use measured physical MOCKUP layers with stable IDs and
screen bindings. `at` locates the centre relative to the pivot in design
pixels, right, down and towards you. `angles` overrides local XYZ degrees.

```js
import { shoot } from '<plugin folder>/cli/design/camera.mjs'
import { cameraSheet } from '<plugin folder>/cli/design/camera-sheet.mjs'
import { writeFile } from 'node:fs/promises'

// Use the scene from spread(), and your own layers, scale and captures.
const subjects = [
  { home:0, layer:leftPhone, at:[-510,180,240], angles:[18,-21,-14] },
  { home:1, layer:rightPhone, at:[540,-120,-130], angles:[6,22,-9] },
]
const origin = [scene.windows[1].left, scene.height/2]
const lenses = [{}, {turn:[8,12,0], focal:9000}, {focal:6000, distance:7500}]
const views = lenses.map(lens => shoot(subjects, { origin, ...lens }))
const { image } = await cameraSheet(scene, views, {
  [leftPhone.id]: 'left.png', [rightPhone.id]: 'right.png',
})
await writeFile('angles.png', image)
for (const view of views) console.log(view.measurements, view.conflicts)
```

`turn` rotates the arrangement around the pivot, projected at `origin`.
The shared view replaces local lenses.
Omit the lens for parallel rays. Focal length and camera distance use
design pixels. Equal values keep the scale at the pivot. Project an art
anchor with `view.point([x,y,z])` and use `pin` for an upright layer.

The sheet isolates poses with approximate rims and centre-filled captures.
For a [complete scene](#explore-one-idea), mix each view's `placements` with
the other layers in `studio.study`. Check framing, thickness, type and shadows
in the editor.
Keep the source script to change the camera later.

The editor stores individual centred cameras. `maxError` is the largest
distance in design pixels between the shared projection and the fitted
plane at nine samples per body. Compare it with your clearance at cuts.
For a closer match try increasing focal length and distance together.
`conflicts` lists intersecting planes or cyclic paint order. Inspect the
overlap and move the bodies if a single layer order loses part of the scene.

## Compare rotations

The `spread.mjs` report lists `rotations` across the strip, including UI crops and
nested layers. Each entry gives the home slide, ID, type, parent IDs and local X, Y, Z
angles in degrees. Hidden branches are skipped. Parent transforms, scene cameras,
pixels already tilted in an image and actual visibility after clipping need visual review.

For an optional [pose comparison](device.md#compare-the-finished-poses), choose the IDs that carry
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

For an enlarged detail linked to a mockup, [build a UI Zoom](#recompose-a-scene).
Its source rectangle is stored in percentages. For a loose FILL crop, use
`captureCrop(id, assetRef, size, region, width, center)` from `scene.mjs`.
It takes original pixels and a centre in spread coordinates. No device is required.

To check the saved values, run
`node <plugin folder>/cli/design/inspect.mjs document.json measurements.json`.
Supply original pixel sizes by asset ID. Measure each subject in the original image
independently of the crop. Give its image layer ID and optional bounds as
`[left, top, width, height]`. When several edges are plausible, name the one you
measured. For a soft shadow, check the space beyond the stroke separately.

```json
{"sources":{"home":[1080,2400]},"subjects":{"detail":{"rect":[80,600,420,160],"edge":"outer button stroke and label"}}}
```

For FILL images and UI Zooms, compare the source rectangle and percentages with the original.
`suppliedSubject` repeats your input. The script reads no pixels. Its `gaps` are distances
in source pixels to that boundary. A negative gap means the crop crosses it. Check
unequal margins against the intended alignment. These are
local rectangles before corner clipping, transforms or overlaps. Check those effects
and the [apparent shape](device.md#read-the-outline) in the actual PNG. Follow each
added stroke around the detail and read the content underneath it. For a UI Zoom
the script follows the source binding and measures the visible rectangle after resizing.

## Save the whole set

Save once every slide has its headline, artwork and screen, or an empty phone where the user
adds the screen later. Upload the images first, so that one `create_draft` holds it all: the
`app`, its name as the `title`, the document, its `resources` and `screenshots`.

If you used the iOS Simulator, run `crescreendo sim live <editorUrl>`: the page the user watches goes
on to the set, or it gives the `url` to open if they closed it. Otherwise
[open the returned `editorUrl`](tools.md#open-the-editor) at once. Keep it open.
The first time, they watch the whole set being made on the canvas. Tell them which app the set
is in and whether that app was added just now (`app` in the reply).

Everything after that is a revision of this one set. The open editor draws each on the canvas
piece by piece, so save at steps worth seeing. Keep a layer's `id` when you move, restyle or
reword it, so it changes in place. Give new layers new IDs. On `editor_busy` the user is
editing. Wait, then carry their edit into your next save.

## Render and revise

1. Inspect any device boxes adjusted on save. Keep the editor available. Read back the saved project. Compare the saved device,
   tilt, framing, materials and layer order with the selected study. Recheck any adjusted
   frame in its neighbours. Preserve existing manual screen framing on revisions.
2. Use `render_project` on its revision. Poll `get_render_result` for that same job. A missing
   editor needs the tab opened or reloaded. Save all successful PNGs immediately in a folder
   for this revision and job. Frame links last a minute. Use the [export check](#verify-the-export) for a complete set.
   For partial renders check returned indices, hashes and diagnostics. If available, use `preview_listing` on a job with the opening three
   slides together (all slides for a shorter set). Use the listing's reported scale for context. It's an approximation.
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

## Review with the user

Everything you ask, and everything the user answers, stays in this conversation. Show the
final PNGs here and open or share `editorUrl`. Say in a sentence or two why the set looks
this way. Then ask one question, with choice buttons when the host has them: keep the set,
or one of the changes someone could really want in it. Leave room for their own words.

When they want a change, keep what they liked. Read the latest project, including any
manual changes, before [applying the revision](#render-and-revise). Show the verified
update and ask again.

When the finished render returned `colours` and `present_set` is available, you can offer
the set in up to four `colourSchemes` drawn from the app. Each gives some of the listed
`slots` a new `hex`. The user switches between them under Colors, so tell them they are
there. `readings` leaves out text over a picture or screen, so judge that contrast on the
exported PNGs. Skip this when no other colours would suit the set.

## Verify the export

Run `node <plugin folder>/cli/design/verify-render.mjs <folder> [...]` on
complete exports after rendering. For example, run it once with `first final`
to verify both folders. The command reads local files only.

- Use a folder per revision with `1.png`, `2.png`, … in frame order,
  `snapshot.json` and `receipt.json`. An offline renderer may already supply
  these files with a saved document and a `results` array. Keep its `in.json`,
  listing and any adjacent `<folder>.lock` digest list for comparison.
- For cloud exports use the saved project's `document` and `revision` in the
  snapshot. Save the completed result's `status`, `ok`, `revision` and `frames`
  in the receipt, keeping index, ok, sha256, bytes and diagnostics for each
  frame. Omit private links, tickets and unrelated fields.
- A nonzero exit means a technical failure. Check the named files or renderer
  errors, repair and rerun. Read notes for warnings and unavailable checks.
  Layer counts, alpha, actual opacity and projected joins describe the result.
  Decide visually which overlaps and cuts serve the composition.

When files are unavailable, report the missing checks. Use the workspace CLI
below to validate project resources before packing.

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
limiting marks from zero. Recheck the intended details and cuts in the render.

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
and label simulated previews. Read each frame's render diagnostics when available.
A successful PNG can still have a text layer that overflows its editable box.
Check the measured bounds, adjust affected layers and verify the revised render.
If rendering is unavailable, identify what is unchecked.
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
