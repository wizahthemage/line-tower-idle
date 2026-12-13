# tools/

Development helpers for Line Tower Idle. None of this ships to players; the game is still the single `linetd.html`.

All commands run from the project folder in PowerShell.

## Dev server

```powershell
powershell -ExecutionPolicy Bypass -File tools\devserver.ps1
```

Serves the project at http://localhost:8731/ (or `$env:PORT`). You need it for:

- **Install-as-app / offline play**: service workers don't run from `file://`.
- **Query flags**: `?bots=1` loads the bot harness, `?debug=path` shows the waypoint overlay.
- **Saving from the browser**: `POST /__save?name=<file>` writes to `tools/out/`. `compress-art.html` uses it, and so can any in-browser capture, e.g. saving the game canvas as a PNG to look at:

```js
const blob = await new Promise(r => document.getElementById('cv').toBlob(r, 'image/png'));
await fetch('/__save?name=shot.png', { method: 'POST', body: blob });
```

Claude Code's preview pane starts this server through `.claude/launch.json` (config name `linetd`).

## Adding a new batch of art

1. **Remove the background and resize** (raw DALL-E exports: opaque near-white or near-black backdrop):

   ```powershell
   .\tools\process-sprites.ps1 -InputDir Assets\StatusIcons -Size 128
   .\tools\process-sprites.ps1 -InputDir Assets\Emblems -Size 128 -Emblem   # non-square art
   ```

   Output goes to `<InputDir>\Resized\`. The table lists enclosed transparent pixels ("holes"); a handful is normal, but hundreds usually means a visible gap worth checking.

2. **Embed it** under the right block (adds new keys, replaces existing ones in place):

   ```powershell
   .\tools\embed-art.ps1 -Block STATUS_ICON_DATA -Map @{ slow = 'Assets\StatusIcons\Resized\Slow.png' }
   ```

3. **Compress**: with the dev server running, open http://localhost:8731/tools/compress-art.html, click **Compress**, then:

   ```powershell
   .\tools\apply-compressed-art.ps1
   ```

   This re-encodes everything as WebP at each block's target size (set in `TARGET` at the top of the page). It never upscales and only keeps a result that's smaller, so re-running it on art that's already compressed is harmless.

## Files

| File | What it is |
|---|---|
| `SpriteBgAuto.cs` | Background removal: border-seeded flood fill, so light areas inside the subject survive, plus edge-only feathering |
| `HoleDiag.cs` | Counts enclosed transparent pixels after removal |
| `art-common.ps1` | Shared helpers: finds every embedded image (block + key + line) in `linetd.html` |
| `process-sprites.ps1` | Runs the two above over a folder |
| `embed-art.ps1` | Puts image files into a `*_DATA` block |
| `compress-art.html` / `apply-compressed-art.ps1` | WebP re-encode in the browser, then write the result back |
| `devserver.ps1` | The local server |
| `out/` | Scratch output; git-ignored |
