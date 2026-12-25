# Using the Create library

## Start with the user's choice

An @reference from Create includes the captured images in order. Open
those images when permitted. The live store listing may have changed.
Use the user's selected qualities, such as mood, scale or technique, and
respect their exclusions even when the source shows those elements.
Import geometry only when it serves the request. If a required image
cannot be opened, say what is missing and work from the available
direction. For a targeted edit keep the existing composition.

## Consult Create when helpful

For an open brief, let the app suggest the first composition. You can
finish without opening Create. If a concrete question comes up, search
for the visual relationship in short English phrases, across categories.
For example, how can one object join consecutive panels? In an offline
project, use only the resources the user allows.

Use the plugin folder two levels above this skill. With a local
`create-library/index.json` in the working folder the commands are offline.
Otherwise, if public lookups are allowed, put `--online` immediately before
`find` or `view` to read the public Create index and selected thumbnails.
Search runs locally. No project or search terms are sent.

```sh
node <plugin folder>/cli/design/references.mjs find "visual terms"
node <plugin folder>/cli/design/references.mjs view references.png ID1 ID2
```

Open any relevant set as an image. Each row shows the full sequence.
Follow the eye from one panel to the next. What survives when a slide
stands alone? Take only the insight that fits this app.
The examples supply no product evidence, copy, brand assets or artwork to reuse.

If the index is unavailable and a connected search is permitted, use
`search_reference_decks` when offered, inspect the returned sheet and follow
its ordered image links for the rest. If neither source is available, work
from supplied material and note the limitation. Respect offline requests.

## Compare at listing size

Keep your independent version. To check whether an example does something
better, put the ordered panels of a sketch or export beside it. Use
individual images (`proofStrip` returns `panels` you can save as PNGs).
For a supplied reference you can compare the images directly.

```sh
node <plugin folder>/cli/design/references.mjs view comparison.png ID --with draft/1.png draft/2.png draft/3.png
```

Include every panel and add other relevant IDs before `--with` if useful.
Open the PNG. Your draft is first, with equal slide widths across sets.
Which work makes its promise clearer? What would be lost by following the
example? Keep the original if it works better. If you change the design,
compare it with the original. Keep example
images and comparison sheets out of the design.

## Use a layout map

When specific placement matters, you can bring in a measured layout.
Replace PLUGIN with the plugin directory. Use the same offline or
permitted `--online` option as for search.

```sh
node PLUGIN/cli/design/compositions.mjs list
node PLUGIN/cli/design/compositions.mjs single layouts ID:1,2,4
```

Use a fresh folder and a matching Create ID. Page numbers are one-based
and ordered, one per output. Omit the colon and numbers to use the full set.
Open `layouts/sources.png` to check the strip above its approximate map.
Coral marks titles, pale boxes mark screens or details, blue marks artwork.
The map supplies positions and layer order. Choose the subject, words,
imagery, colours and emphasis for this app.

```js
import { readFile } from 'node:fs/promises'
import { compose } from './plugin/cli/design/compositions.mjs'
const map = JSON.parse(await readFile('layouts/a.json', 'utf8'))
const rows = await compose(map, {width: W, height: H}, async slot => {
  const {role, home, frame, rotation, id} = slot
  // home is zero-based. frame is local to that slide, in pixels.
  // Implement these four functions for this app. Return one layer, an
  // array in paint order, or null for a deliberately omitted slot.
  if (role === 'phone') return makePhone(home, frame, rotation)
  if (role === 'detail') return cropRealUI(home, frame, id)
  if (role === 'title') return setHeadline(home, frame)
  return drawArtwork(home, frame, id)
})
// rows[i] contains editable roots ready for that frame.
```

Keep the real device aspect and size it from the slot width. Phone slots
can supply estimated `tilt` and `camera` for the primary mockup. Perspective
requires `device.frameStyle: "mockup"`. Override frame, rotation, tilt or camera
on the returned layer as needed. Use zero angles and `camera: undefined`
for a frontal view. The helper assigns the root IDs, home clipping and
panorama order. A slot scoped to
`panorama` spans cuts, so do not duplicate that layer on the next panel.
The slot data is editable. Leave the imported files intact for comparison.

To inspect changes, use `node PLUGIN/cli/design/review-studies.mjs --layout layouts/a.json review.png draft`.
Supply a render folder or document JSON. Check moved and unlinked slots
against the actual pictures. You can also load two different sources with
`compositions.mjs pair layouts ID1:1,2 ID2:2,3` and compare them with
`review-studies.mjs --pair layouts review.png draft-1 draft-2`. The maps
apply to the first two inputs. Append independent drafts as desired.

### Trace another Create set

To add or refine a map, open its images and run
`node PLUGIN/cli/design/compositions.mjs trace custom.json ID`. Fill the
selected entries of `panels` from the images, in back-to-front order.
Each entry is a list of `[role,x,y,width,height,rotation]` boxes.
Use `title`, `phone`, `detail` or `art`. Measure x and width as percentages of
one slide width, y and height as percentages of one slide height, before
rotation in degrees. Add `"panorama"` as a seventh field for a shared object.
For a phone you can append `[rotationX,rotationY]` or
`[rotationX,rotationY,verticalFovDegrees]` after `"home"` or `"panorama"`.
The sixth field is Z. Leave unobserved depth out. Treat poses traced from
pixels as estimates. Compare the projected outline with the original.
Append the trace file to the `single` or `pair` command. For a reference
outside the library, work from the supplied pictures directly.
