# Cloud operations

Use the actual connected Crescreendo MCP schema and read each tool's own description.
The connection uses the production service. Its `protocolVersion` is a wire-contract
identifier, not the public plugin's release version; read current capabilities instead
of inferring features from that name. If tools are unavailable, follow the
[connection guide](connection.md). Report any remaining connection blocker before
starting the work.

## Transfer files

Uploads transfer binary bytes directly using the returned, limited authorization.
Do not put large base64 files in the conversation or provide a server with a local path.
Hash, size, media validation and finalization must succeed before use.

Write the `prepare_upload` response to a private temporary JSON file and transfer its
exact resource from the project directory with the CLI the plugin carries:

```bash
node <plugin folder>/cli/dist/crescreendo.mjs upload <project-directory> --prepared <private-response.json> --origin <verified-Crescreendo-app-origin>
```

The plugin folder is two folders above this skill's folder. If that file is missing, the
plugin installation is incomplete: ask the user to reinstall the Crescreendo plugin. A skill
installed on its own has no CLI: tell the user which files can't be sent from this install.
Do not fetch or build tools from anywhere else.

Use the app origin advertised by the connected service, not an origin guessed from a
web page. The command verifies the local hash and destination, sends binary parts,
and returns an upload ID without its ticket. Call `finalize_upload` next. Remove the
temporary ticket file after transfer. The ticket lasts a minute, so prepare a file or two,
send them, then prepare the next. If one runs out, repeat `prepare_upload` with the same
request ID and resource and run the same upload with the new response. It names the parts the server already stored,
and only the rest are sent. Resume the same operation.

Read a target before changing it. On revision conflict, re-read and reconcile rather
than force overwrite. Retry an uncertain mutation with the same request ID and input;
never mint a new ID to work around an unknown result. `editor_busy` means human input
has priority; wait and retry the same change after the editor is ready.

## Open the editor

Open the returned `editorUrl` yourself, where the user can watch it. With a browser beside the
conversation, use that. In a terminal, open it in the user's own default browser with the
system's opener (`open` on macOS, `xdg-open` on Linux, `start` on Windows). They approved the
connection there, so they are usually signed in already. In a remote or headless shell, give
the user the link to open. Reuse the same tab on retries instead of opening duplicates.

Verify the requested document is loaded when browser inspection is available.
An opener command's success alone does not prove the editor is ready; without inspection,
use the render job's progress as confirmation. The connection's tokens do not sign a
browser in: the user signs in there with their account.

Open the editor before calling `render_project`; keep the requested document and language
visible. `execution: editor_browser` requires that authorized editor tab.
While queued, `requiredAction: keep_editor_open` means open/resume the tab and let pending
edits save; it is not a request to start a local server. If the tab closes, capture pauses
until an eligible tab takes the expired lease. Poll the same job instead of creating duplicates.
On `render_wait_timeout` or `render_retry_exhausted`, reopen the editor, read the latest
revision and retry deliberately. On missing resources, fix the named resources first.
Completed jobs remain addressable by ID; a new request does not reuse another browser's
pixels automatically.

A render succeeds only when all requested frames succeed. Missing fonts, models and
images are failures, not reasons to substitute silently. Render diagnostics are
technical observations, not design approval. The editor URL comes from the server.

## Access

`get_project.aiAccess` reports current actions and revision. On a rate limit, respect
`Retry-After`; polling and token refresh do not extend a session's lifetime.
