Export behavior:
The PNG exporter must support two crop modes.

1. Default mode: Crop to Art Bounds
- This is the default export mode.
- It crops the exported PNG to the actual non-transparent pixels of the final rendered image.
- It must render all visible layers to an offscreen canvas first.
- It must scan the alpha channel of the rendered result.
- It must find the smallest pixel-level bounding box where alpha > 0.
- It must export only that pixel bounding box.
- This mode can crop inside individual tiles.
- Transparent margins inside a tile must be removed.
- The exported width and height do not need to be multiples of tileWidth and tileHeight.

Example:
If a 48x48 tile is placed on the canvas but the actual artwork inside that tile only occupies a 32x28 area, the exported PNG should be cropped close to 32x28, based on the visible pixels.

2. Tile mode: Crop to Used Tiles
- This mode crops the exported PNG by tile cells, not by pixels.
- It must find the smallest grid-aligned bounding box containing all placed tiles on visible layers.
- It must export that tile-cell area.
- Transparent margins inside each tile must be preserved.
- The exported width and height must always be multiples of tileWidth and tileHeight.

Example:
If one 48x48 tile is placed on the canvas, the exported PNG should be 48x48 even if the actual artwork inside the tile is smaller.
If tiles are placed across a 2x3 tile area, the exported PNG should be 96x144.

General export rules:
- Grid lines must never be included in exported PNGs.
- Transparent background must be preserved.
- Only visible layers should be included in export.
- If there are no visible pixels or no placed tiles, show an error or export a 1x1 transparent PNG.

Implementation notes:
- For Crop to Art Bounds:
  1. Render all visible layers to an offscreen canvas at full canvas size.
  2. Read pixel data with getImageData().
  3. Scan alpha values.
  4. Find minX, minY, maxX, maxY where alpha > 0.
  5. Create a new output canvas with width = maxX - minX + 1 and height = maxY - minY + 1.
  6. Draw the cropped region into the output canvas.
  7. Export the output canvas as PNG.

- For Crop to Used Tiles:
  1. Check all placed tiles on visible layers.
  2. Find minTileX, minTileY, maxTileX, maxTileY.
  3. Convert tile bounds to pixels:
     cropX = minTileX * tileWidth
     cropY = minTileY * tileHeight
     cropWidth = (maxTileX - minTileX + 1) * tileWidth
     cropHeight = (maxTileY - minTileY + 1) * tileHeight
  4. Render only that grid-aligned area to the output canvas.
  5. Export the output canvas as PNG.

Final summary:
Export PNG with two crop modes: pixel-perfect crop to visible art bounds by default, or grid-aligned crop to used tile cells.