# Direct a screen in Crescreendo

## Compose the pose

Choose a view that suits the whole composition. Scale, rotation, thickness, material
and light can work together. Give text and imagery room to respond to that choice.
A single glance might follow a diagonal across several screens, settle on a carefully
framed detail, or take in a still, quiet view.

For depth, consider what projects in front and what remains visible behind. A rim
can pass over quiet space or reveal a change of state. Follow shadows and corners
to catch accidental tangencies or hidden labels. Shared viewpoints and light can
make several devices feel like they occupy one space. For tight cuts you can
[measure available movement](project.md#check-the-joins).

## Compare the finished poses

Follow the silhouettes of phones, cards and UI details together. Alternating
directions can repeat the same gesture. Where does the slope take your eye?

In a copy, [level the subject](project.md#compare-rotations) with its attached
parts. Compare the same crop and scale in context. A turn might reveal the
cards behind the front one, link two scenes or give a moment energy. Weigh
that gain against slanted text, tight edges and competing directions. A tilt
that helps a stack may do little for a single card later in the set.

If the change creates a collision, the original layout depended on the angle.
Give the alternative a fair placement before deciding. View each side of a
shared scene alone as well as together. Preserve the stronger composition,
including any expressive angle that makes it work.

## Read the outline

At thumbnail scale, trace the outside shape before reading the text. If it reads as
a whole phone, compare its proportions with the matching device, including a plain
IMAGE with a status bar and rounded corners. For a part view, let the handset continue
past a canvas edge at its real aspect. For a standalone detail, find the natural bounds
of the content and [keep the context it needs](project.md#frame-a-detail). Include system
chrome when it explains the interaction.

## Check the box before tilting

The screenshot fits the display. The 3D layer and a flat hardware layer fit the **body**,
including the rim. A flat screen-only model fits its **aperture**. A custom flat frame
has its own proportions. Local export can stretch a model to the supplied box even when
the document and PNG pass validation.

When a save reports a correction, match `deviceBoxes.layers[].layerId` and use the
`fitted` width and height. For local work, size the layer from the matching model in its
chosen orientation before camera, tilt and rotation. Check the model's actual
body or aperture dimensions. If those dimensions are unavailable, report the
proportions as unverified and check the result in the editor when possible.

In the [inspection input](project.md#frame-a-detail), pass the measured pair by layer ID,
e.g. `{"modelBoxes":{"phone":[951,1975.404]}}`. Use the measurements for your own device.
The script compares the layer to the pair you supply. It cannot verify the source of
that pair. In `devices`, check `heightAtWidth` and `heightDeltaPercent`. A positive value
means taller than the reference. `missingModelBox` means unverified. Device scenes use
their own geometry. Inspect screen cuts and joins again in the saved render.

## Choose the surface and pose independently

Use the connected document schema and `search_assets` with kind `model`. Start from a matching
MOCKUP layer. If the name returns nothing, try the device ID, a shorter term or the unfiltered
model list. A study helper with fewer controls cannot establish what the editor supports.
If the helper fixes the pose or material, carry the selected screen binding into an editable
MOCKUP and check the result there. If a dependency is unavailable, choose a feasible
treatment and report the limitation.

| Intent | Editable controls |
| --- | --- |
| Graphic outline | `device.frameStyle: "flat"`, omit `device.flatStyle`. Set top-level `frameStyle.bezelWidth`, `borderRadius`, `cornerCurve` and `bezelColor`. For a painted rim, `bezelFills` takes precedence over that colour. A gradient plus `bezelEffects` inner shadows can catch light. |
| Flat with relief | Same plane. Short, aligned, hard `DROP_SHADOW` layer effects with `render: "ink"` can build a visible lip. Separate the lip from a soft cast shadow. This is an optical edge with no physical sidewall. |
| Measured frontal presentation | `device.frameStyle: "flat"` with `device.flatStyle: "hardware"` or `"screen"` needs a model. The rendered front tilts as a single plane. Custom flat rim paints do not draw on it. |
| Physical side and material | `device.frameStyle: "mockup"`, omit `flatStyle`. Choose a supported `device.colorway`, optional `device.appearance` such as `"clay"` or `"polished-steel"`, and optional `device.bezelColor` for the front rim. Omit appearance for the model's own materials. Side thickness comes from the model and view. |

Both flat and 3D use layer `rotation` for Z and `tilt.rotationX`, `tilt.rotationY` in degrees.
A plane foreshortens orthographically. On a 3D mockup, try `camera.verticalFovDegrees`
only if near and far edges should differ. Omitting the camera keeps orthographic projection.
Use `groundShadow` only with model geometry. Match light and edge contrast to the surrounding
scene. Change the editable layer, keeping the screenshot bound and undistorted.

## Check the actual result

- Inspect the silhouette, legibility of the far side, reflections, overlaps,
  apparent thickness and any neighbouring images.
  Losing the key control is a reason to try a different angle, scale or view.
- Inspect cutouts in the source. On iPhone, choose `device.cutout` deliberately. A capture
  with its own island may need `"none"`. Check the status bar, corners and home indicator.
  Trace both inner and outer corners at source resolution, especially after adding relief.
  Keep existing user framing. Inspect the saved aspect and actual aperture after changing models.
- A cloud result marked `native` uses the editor's resources. Check `requires` for additional
  files. For a standalone project check `portableRequires` when returned and verify locally.
  Recheck the model if you change device or cutout. Never infer missing hardware from an
  empty search or a missing embedded binary. Report any unresolved substitution.
