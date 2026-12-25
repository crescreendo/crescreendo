# Direct a screen in Crescreendo

## Compose the pose

What should feel closest? In the [sketches](project.md#explore-one-idea),
try changing the relationship between the viewer and the subject. A direct
view can emphasise one action. A close crop can turn a detail into the hero.
For several screens, a [shared surface](project.md#build-a-shared-scene)
can align them, or [one camera](project.md#compare-camera-views) can bring
one forward and let others recede. Adjust the camera, devices, lettering
and artwork together. Stay frontal when reading the screen matters more than
the energy or depth a turn would bring.

## Compare the finished poses

Check [the rendered result](#check-the-actual-result). If unsure what a turn adds,
[level a copy](project.md#compare-rotations) and compare both at listing size.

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

Decide what the device is made of along with the world around it. Compare a few
bodies in the scene, including no body at all, before keeping the default. When the
idea needs one the editor lacks, draw the rim as [art](pictures.md#draw-editable-illustrations)
around a `flat` surface with no bezel, or bring a GLB you may use as a project model.
Its front faces -Z and the display's material is named `Screen`.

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

- Inspect the silhouette, reflections, overlaps, apparent thickness and
  neighbouring images. Check a specific control if the story relies on it.
- Inspect cutouts in the source. On iPhone, choose `device.cutout` deliberately. A capture
  with its own island may need `"none"`. Check the status bar, corners and home indicator.
  Trace both inner and outer corners at source resolution, especially after adding relief.
  Keep existing user framing. Inspect the saved aspect and actual aperture after changing models.
- A cloud result marked `native` uses the editor's resources. Check `requires` for additional
  files. For a standalone project check `portableRequires` when returned and verify locally.
  Recheck the model if you change device or cutout. Never infer missing hardware from an
  empty search or a missing embedded binary. Report any unresolved substitution.
