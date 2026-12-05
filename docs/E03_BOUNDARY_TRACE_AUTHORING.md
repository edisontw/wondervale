# E03 M0 boundary trace authoring aid

This is a local authoring aid added to the existing review page. It does not change the playable E03 UI or store data in episode progress.

## Open the aid

From the repository root, run:

```sh
python -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173/e03/route-review.html` and select **M0 邊界描點工具**. The aid switches to `public/art/s01e03-market-lane-m0.webp`, hides route-review overlays, and records the current M0 file's SHA-256 and intrinsic size (`1672×941`).

## Record inputs and observations

1. Choose **開放折線** or **閉合外框**. These describe only the trace shape; they do not mean walkable area, obstacle, or clearance.
2. Click the visible M0 image in boundary order. Each point is mapped through the rendered image transform to intrinsic source-image pixels. Undo or clear points as needed.
3. At each actual browser viewport you want to document (390×844 portrait, 568×320 short landscape, 1366×900 desktop, or custom), optionally enter a display note and select **記錄目前顯示觀察**. This logs viewport size, image rectangle, fit scale, and device pixel ratio in a separate `displayObservations` array. It does not add a trace point.
4. To view the prior captured cart DOM display envelope, optionally import an existing `test-results/e03-cart-actual-forward-reverse-<width>x<height>.json` file. The aid renders the convex hull of consecutive captured DOM rectangles. This observation is labeled separately and does not represent wheel contact, yaw, or physical clearance. Older trace files lack an artwork hash, so the aid labels their art identity as dimension-only/unverified; it rejects a file that declares a different M0 hash.
5. Select **匯出 JSON**. The export keeps `traceInputs.orderedPoints` separate from `displayObservations`; it labels the trace as unreviewed and includes the source art hash.

## Coordinate mapping checks

```sh
node --test tests/e03-boundary-authoring-geometry.test.mjs
PLAYWRIGHT_BROWSERS_PATH=/tmp/wondervale-playwright-browsers node tests/e03-boundary-authoring-browser.mjs
```

The transform test covers responsive contain scaling, letterbox rejection, and cover-crop round trips. The Chromium smoke clicks the same synthetic test points at the three reference viewports, checks the exported coordinate plane and the separate display log, and verifies that the page leaves episode storage empty. Browser pointer quantization remains recorded as a display/input limitation.

The exported geometry remains a draft until an Owner supplies and approves the boundary semantics. This aid does not determine pavement, obstacle solidity, steering, tire footprint, device clearance, or Gate 3 status.
