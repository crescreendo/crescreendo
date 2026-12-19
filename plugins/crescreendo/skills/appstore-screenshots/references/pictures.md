# Artwork for a screenshot set

## Choose by the job

Start with what the viewer should notice. What must stay exact? What can you
invent? A photograph might carry the story across a swipe. A few editable
paths might express the same motion. You can combine media or leave the art out.

Check what this session's built-in and connected tools can actually do. Can
they generate from words, edit supplied pixels, preserve transparency and
return a file you can place? An image viewer alone can't do these jobs.
Even without a built-in generator, check `pictures` in Crescreendo's
`get_capabilities` when connected.

- For a particular face, object or recurring detail, look for authorised source
  art you can reuse or edit. To extend existing art, use a tool that accepts the
  actual pixels. A fresh drawing from a description may drift.
- For original art, weigh fit, control, privacy and cost. Respect the user's
  choice of provider. For equally suitable results, favour sharing less data
  and spending fewer credits. Host tools have their own terms.
- If a route is unavailable, preserve the intent with the material you have.
  If a specific asset is essential, show what works so far and ask for that asset.

Before sending anything, check the user's scope and budget. Explain any new
destination or charge and obtain missing permission, including for automatic
credit use. Send only the necessary brief or authorised source material.
Respect a refusal across providers.

## Direct the picture

Brief the tool on the role of the image in the composition. Where does the eye
land, what will overlap it, where will it be cropped, and how does the light
carry into the next frame? Specify what matters and leave the rest open.
Generate the artwork alone. Keep real app screens, brand marks and editable
copy separate. Never use generated imagery as evidence of an app feature.

## Draw a picture in Crescreendo

Use this option for new art from words on an existing, editable account
document. Look for `pictures.available` and the `generate_picture` tool.
Check `pictures.firstSet`, `pictures.otherwise` and the latest `get_project`
permissions and `aiAccess.firstApp` credits. An eligible first-set request can
draw immediately and use the first app's free credits. Never call it to check availability
or price. If the tool or permission is missing, use another permitted approach.

Use that `documentId`, a fresh UUID `requestId` and the live `picture` schema.
Choose an unused resource `id`, `kind` (photo or illustration), `background`
(scene or transparent) and `shape`. Describe `purpose`, `subject`, `style` and
`composition`. Add `textRoom`, `colors` or `avoid` where useful.

- For `waiting_for_user`, relay the quoted credits and open the returned
  `editorUrl` for the user's decision. Only the user can approve.
- For `drawing`, a lost response, a decision or an expired link, resume with
  the same request ID, document and picture. On `declined`, continue without
  that picture. On `failed`, check the reason before considering alternatives.
  Never retry a paid failure automatically.
- On `ready`, inspect the one-minute `url`. If using the picture, put its
  finished `uploadId` in `apply_project_revision.resources`. Declare
  `{ id: resource.id, kind: "generated" }` in `document.assets` and use
  `resource.id` as the IMAGE layer's `assetRef`. Keep the screen order intact.
  Reconcile the latest revision before saving. No second upload is needed.

## Judge it in place

Use the actual returned artwork. For a local result, keep the file and use
the [normal upload](tools.md#transfer-files) for a cloud save. Note the source,
tool used and any inferred detail. Compare the rendered strip and the full
image with the intended effect. Check edges, joins, legibility and any implied
product claims. Keep, reframe, edit or drop the art on its merits.
