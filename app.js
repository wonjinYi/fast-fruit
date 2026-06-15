const MAP_COLS = 16;
const MAP_ROWS = 16;
const CELL_COUNT = MAP_COLS * MAP_ROWS;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 6;
const ZOOM_STEP = 1.2;

const els = {
  appTitle: document.getElementById("appTitle"),
  canvasMode: document.getElementById("canvasMode"),
  extractMode: document.getElementById("extractMode"),
  status: document.getElementById("status"),
  spriteFile: document.getElementById("spriteFile"),
  tileWidth: document.getElementById("tileWidth"),
  tileHeight: document.getElementById("tileHeight"),
  applyTileSize: document.getElementById("applyTileSize"),
  sheetCanvas: document.getElementById("sheetCanvas"),
  sheetGridCanvas: document.getElementById("sheetGridCanvas"),
  sheetShell: document.querySelector(".sheet-shell"),
  sheetZoomOut: document.getElementById("sheetZoomOut"),
  sheetZoomReset: document.getElementById("sheetZoomReset"),
  sheetZoomIn: document.getElementById("sheetZoomIn"),
  sheetZoomValue: document.getElementById("sheetZoomValue"),
  editorCanvas: document.getElementById("editorCanvas"),
  editorGridCanvas: document.getElementById("editorGridCanvas"),
  editorShell: document.querySelector(".editor-shell"),
  editorZoomOut: document.getElementById("editorZoomOut"),
  editorZoomReset: document.getElementById("editorZoomReset"),
  editorZoomIn: document.getElementById("editorZoomIn"),
  editorZoomValue: document.getElementById("editorZoomValue"),
  sheetMeta: document.getElementById("sheetMeta"),
  selectionMeta: document.getElementById("selectionMeta"),
  brushTool: document.getElementById("brushTool"),
  eraserTool: document.getElementById("eraserTool"),
  addLayer: document.getElementById("addLayer"),
  layerList: document.getElementById("layerList"),
  viewBackgroundColor: document.getElementById("viewBackgroundColor"),
  exportFileName: document.getElementById("exportFileName"),
  exportMode: document.getElementById("exportMode"),
  exportPng: document.getElementById("exportPng"),
  helpButton: document.getElementById("helpButton"),
  helpDialog: document.getElementById("helpDialog"),
  helpIntroText: document.getElementById("helpIntroText"),
  helpClose: document.getElementById("helpClose"),
};

const sheetCtx = els.sheetCanvas.getContext("2d");
const sheetGridCtx = els.sheetGridCanvas.getContext("2d");
const editorCtx = els.editorCanvas.getContext("2d");
const editorGridCtx = els.editorGridCanvas.getContext("2d");

const state = {
  mode: "canvas",
  image: null,
  imageName: "",
  tileWidth: 48,
  tileHeight: 48,
  tileCols: 0,
  tileRows: 0,
  selection: null,
  activeTool: "brush",
  nextLayerId: 2,
  currentLayerId: 1,
  isPainting: false,
  sheetZoom: 1,
  editorZoom: 1,
  sheetSelectionDrag: null,
  editorHoverCell: null,
  pan: null,
  viewBackgroundColor: "#f0f0f0",
  layers: [
    {
      id: 1,
      name: "레이어 1",
      visible: true,
      cells: createEmptyCells(),
    },
  ],
};

function createEmptyCells() {
  return Array.from({ length: CELL_COUNT }, () => null);
}

function setStatus(message, type = "") {
  els.status.textContent = message;
  els.status.className = `status${type ? ` ${type}` : ""}`;
}

function setCurrentLayer(id) {
  state.currentLayerId = id;
  updateLayerSelectionStyles();
}

function updateLayerSelectionStyles() {
  for (const row of els.layerList.querySelectorAll(".layer-row")) {
    row.classList.toggle("current", Number(row.dataset.layerId) === state.currentLayerId);
  }
}

function getCurrentLayer() {
  return state.layers.find((layer) => layer.id === state.currentLayerId) || state.layers[0];
}

function parseTileSize() {
  const tileWidth = Number.parseInt(els.tileWidth.value, 10);
  const tileHeight = Number.parseInt(els.tileHeight.value, 10);

  if (!Number.isInteger(tileWidth) || !Number.isInteger(tileHeight) || tileWidth < 1 || tileHeight < 1) {
    return null;
  }

  return { tileWidth, tileHeight };
}

function updateTileMetrics() {
  if (!state.image) {
    state.tileCols = 0;
    state.tileRows = 0;
    return;
  }

  state.tileCols = Math.floor(state.image.naturalWidth / state.tileWidth);
  state.tileRows = Math.floor(state.image.naturalHeight / state.tileHeight);
}

function resizeCanvases() {
  if (state.image) {
    els.sheetCanvas.width = state.image.naturalWidth;
    els.sheetCanvas.height = state.image.naturalHeight;
    els.sheetGridCanvas.width = state.image.naturalWidth;
    els.sheetGridCanvas.height = state.image.naturalHeight;
  } else {
    els.sheetCanvas.width = 320;
    els.sheetCanvas.height = 240;
    els.sheetGridCanvas.width = 320;
    els.sheetGridCanvas.height = 240;
  }

  els.editorCanvas.width = MAP_COLS * state.tileWidth;
  els.editorCanvas.height = MAP_ROWS * state.tileHeight;
  els.editorGridCanvas.width = els.editorCanvas.width;
  els.editorGridCanvas.height = els.editorCanvas.height;
  syncCanvasScales();
}

function drawSheet() {
  sheetCtx.clearRect(0, 0, els.sheetCanvas.width, els.sheetCanvas.height);
  sheetCtx.imageSmoothingEnabled = false;

  if (!state.image) {
    sheetCtx.fillStyle = state.viewBackgroundColor;
    sheetCtx.fillRect(0, 0, els.sheetCanvas.width, els.sheetCanvas.height);
    sheetCtx.fillStyle = "#647067";
    sheetCtx.font = "16px Arial";
    sheetCtx.fillText("이미지를 선택하세요.", 24, 36);
    return;
  }

  sheetCtx.drawImage(state.image, 0, 0);

  const selection = getVisibleSelection();

  if (isValidSelection(selection)) {
    const x = selection.col * state.tileWidth;
    const y = selection.row * state.tileHeight;
    const width = selection.width * state.tileWidth;
    const height = selection.height * state.tileHeight;
    sheetCtx.save();
    sheetCtx.lineWidth = Math.max(2, Math.floor(Math.min(state.tileWidth, state.tileHeight) / 16));
    sheetCtx.fillStyle = "rgba(255, 189, 46, 0.18)";
    sheetCtx.strokeStyle = "#ffbd2e";
    sheetCtx.fillRect(x, y, width, height);
    sheetCtx.strokeRect(x + 1, y + 1, width - 2, height - 2);
    sheetCtx.restore();
  }
}

function drawEditor() {
  const width = els.editorCanvas.width;
  const height = els.editorCanvas.height;

  editorCtx.clearRect(0, 0, width, height);
  editorCtx.imageSmoothingEnabled = false;
  renderLayers(editorCtx, 0, 0, MAP_COLS, MAP_ROWS, 0, 0);
  drawStampPreview();
}

function renderLayers(ctx, minCol, minRow, colCount, rowCount, destX, destY) {
  if (!state.image) {
    return;
  }

  for (const layer of state.layers) {
    if (!layer.visible) {
      continue;
    }

    for (let row = minRow; row < minRow + rowCount; row += 1) {
      for (let col = minCol; col < minCol + colCount; col += 1) {
        const tile = layer.cells[toIndex(col, row)];

        if (!isValidTile(tile)) {
          continue;
        }

        ctx.drawImage(
          state.image,
          tile.col * state.tileWidth,
          tile.row * state.tileHeight,
          state.tileWidth,
          state.tileHeight,
          destX + (col - minCol) * state.tileWidth,
          destY + (row - minRow) * state.tileHeight,
          state.tileWidth,
          state.tileHeight,
        );
      }
    }
  }
}

function isValidTile(tile) {
  return Boolean(
    tile &&
    Number.isInteger(tile.col) &&
    Number.isInteger(tile.row) &&
    tile.col >= 0 &&
    tile.row >= 0 &&
    tile.col < state.tileCols &&
    tile.row < state.tileRows,
  );
}

function drawStampPreview() {
  if (!state.image || !state.editorHoverCell) {
    return;
  }

  const { col, row } = state.editorHoverCell;

  if (state.activeTool === "eraser") {
    const x = col * state.tileWidth;
    const y = row * state.tileHeight;

    editorCtx.save();
    editorCtx.fillStyle = "rgba(181, 60, 53, 0.18)";
    editorCtx.strokeStyle = "#b53c35";
    editorCtx.lineWidth = Math.max(2, Math.floor(Math.min(state.tileWidth, state.tileHeight) / 12));
    editorCtx.fillRect(x, y, state.tileWidth, state.tileHeight);
    editorCtx.strokeRect(x + 1, y + 1, state.tileWidth - 2, state.tileHeight - 2);
    editorCtx.restore();
    return;
  }

  if (state.activeTool !== "brush" || !isValidSelection(state.selection)) {
    return;
  }

  const visibleWidth = Math.min(state.selection.width, MAP_COLS - col);
  const visibleHeight = Math.min(state.selection.height, MAP_ROWS - row);

  if (visibleWidth <= 0 || visibleHeight <= 0) {
    return;
  }

  const x = col * state.tileWidth;
  const y = row * state.tileHeight;
  const width = visibleWidth * state.tileWidth;
  const height = visibleHeight * state.tileHeight;

  editorCtx.save();
  editorCtx.fillStyle = "rgba(40, 122, 88, 0.14)";
  editorCtx.fillRect(x, y, width, height);
  editorCtx.globalAlpha = 0.5;
  editorCtx.imageSmoothingEnabled = false;

  for (let stampRow = 0; stampRow < visibleHeight; stampRow += 1) {
    for (let stampCol = 0; stampCol < visibleWidth; stampCol += 1) {
      editorCtx.drawImage(
        state.image,
        (state.selection.col + stampCol) * state.tileWidth,
        (state.selection.row + stampRow) * state.tileHeight,
        state.tileWidth,
        state.tileHeight,
        (col + stampCol) * state.tileWidth,
        (row + stampRow) * state.tileHeight,
        state.tileWidth,
        state.tileHeight,
      );
    }
  }

  editorCtx.globalAlpha = 1;
  editorCtx.setLineDash([8, 5]);
  editorCtx.lineWidth = Math.max(2, Math.floor(Math.min(state.tileWidth, state.tileHeight) / 12));
  editorCtx.strokeStyle = "#1d5f44";
  editorCtx.strokeRect(x + 1, y + 1, width - 2, height - 2);
  editorCtx.restore();
}

function toIndex(col, row) {
  return row * MAP_COLS + col;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getCanvasCell(canvas, event, cellWidth, cellHeight, maxCols, maxRows, clampToBounds = false) {
  const rect = canvas.getBoundingClientRect();
  let x = (event.clientX - rect.left) * (canvas.width / rect.width);
  let y = (event.clientY - rect.top) * (canvas.height / rect.height);

  if (clampToBounds) {
    x = clamp(x, 0, maxCols * cellWidth - 1);
    y = clamp(y, 0, maxRows * cellHeight - 1);
  }

  const col = Math.floor(x / cellWidth);
  const row = Math.floor(y / cellHeight);

  if (col < 0 || row < 0 || col >= maxCols || row >= maxRows) {
    return null;
  }

  return { col, row };
}

function normalizeSelection(start, end) {
  const col = Math.min(start.col, end.col);
  const row = Math.min(start.row, end.row);
  const maxCol = Math.max(start.col, end.col);
  const maxRow = Math.max(start.row, end.row);

  return {
    col,
    row,
    width: maxCol - col + 1,
    height: maxRow - row + 1,
  };
}

function getVisibleSelection() {
  if (state.sheetSelectionDrag) {
    return normalizeSelection(state.sheetSelectionDrag.start, state.sheetSelectionDrag.end);
  }

  return state.selection;
}

function isValidSelection(selection) {
  return Boolean(
    selection &&
    Number.isInteger(selection.col) &&
    Number.isInteger(selection.row) &&
    Number.isInteger(selection.width) &&
    Number.isInteger(selection.height) &&
    selection.width > 0 &&
    selection.height > 0 &&
    selection.col >= 0 &&
    selection.row >= 0 &&
    selection.col + selection.width <= state.tileCols &&
    selection.row + selection.height <= state.tileRows,
  );
}

function startSheetSelection(event) {
  if (event.button !== 0) {
    return;
  }

  if (!state.image || state.tileCols === 0 || state.tileRows === 0) {
    if (!state.image) {
      els.spriteFile.click();
      return;
    }

    setStatus("유효한 스프라이트 시트와 타일 크기를 먼저 설정하세요.", "error");
    return;
  }

  const tile = getCanvasCell(els.sheetCanvas, event, state.tileWidth, state.tileHeight, state.tileCols, state.tileRows);

  if (!tile) {
    return;
  }

  event.preventDefault();
  state.sheetSelectionDrag = { start: tile, end: tile };
  els.sheetCanvas.setPointerCapture(event.pointerId);
  drawSheet();
}

function updateSheetSelection(event) {
  if (!state.sheetSelectionDrag) {
    return;
  }

  const tile = getCanvasCell(els.sheetCanvas, event, state.tileWidth, state.tileHeight, state.tileCols, state.tileRows, true);

  if (!tile) {
    return;
  }

  state.sheetSelectionDrag.end = tile;
  drawSheet();
}

function finishSheetSelection(event) {
  if (!state.sheetSelectionDrag) {
    return;
  }

  state.selection = normalizeSelection(state.sheetSelectionDrag.start, state.sheetSelectionDrag.end);
  state.sheetSelectionDrag = null;
  updateMeta();
  drawSheet();
  setStatus(`타일 ${state.selection.width}x${state.selection.height} 선택됨`, "ok");

  if (els.sheetCanvas.hasPointerCapture(event.pointerId)) {
    els.sheetCanvas.releasePointerCapture(event.pointerId);
  }
}

function paintEditorCell(event) {
  if (!state.image) {
    setStatus("먼저 스프라이트 시트를 불러오세요.", "error");
    return;
  }

  const cell = getCanvasCell(els.editorCanvas, event, state.tileWidth, state.tileHeight, MAP_COLS, MAP_ROWS);

  if (!cell) {
    return;
  }

  const layer = getCurrentLayer();
  const index = toIndex(cell.col, cell.row);

  if (state.activeTool === "eraser") {
    layer.cells[index] = null;
  } else {
    if (!isValidSelection(state.selection)) {
      setStatus("배치할 타일을 먼저 선택하세요.", "error");
      return;
    }

    for (let stampRow = 0; stampRow < state.selection.height; stampRow += 1) {
      for (let stampCol = 0; stampCol < state.selection.width; stampCol += 1) {
        const destCol = cell.col + stampCol;
        const destRow = cell.row + stampRow;

        if (destCol >= MAP_COLS || destRow >= MAP_ROWS) {
          continue;
        }

        layer.cells[toIndex(destCol, destRow)] = {
          col: state.selection.col + stampCol,
          row: state.selection.row + stampRow,
        };
      }
    }
  }

  drawEditor();
}

function setTool(tool) {
  state.activeTool = tool;
  els.brushTool.classList.toggle("active", tool === "brush");
  els.eraserTool.classList.toggle("active", tool === "eraser");
  els.brushTool.setAttribute("aria-pressed", String(tool === "brush"));
  els.eraserTool.setAttribute("aria-pressed", String(tool === "eraser"));
  drawEditor();
}

function addLayer() {
  const layer = {
    id: state.nextLayerId,
    name: `레이어 ${state.nextLayerId}`,
    visible: true,
    cells: createEmptyCells(),
  };

  state.nextLayerId += 1;
  state.layers.push(layer);
  state.currentLayerId = layer.id;
  renderLayerList();
  drawEditor();
}

function deleteLayer(id) {
  if (state.layers.length <= 1) {
    setStatus("레이어는 최소 1개 필요합니다.", "error");
    return;
  }

  state.layers = state.layers.filter((layer) => layer.id !== id);

  if (!state.layers.some((layer) => layer.id === state.currentLayerId)) {
    state.currentLayerId = state.layers[state.layers.length - 1].id;
  }

  renderLayerList();
  drawEditor();
}

function renderLayerList() {
  els.layerList.replaceChildren();

  for (const layer of [...state.layers].reverse()) {
    const row = document.createElement("div");
    row.className = `layer-row${layer.id === state.currentLayerId ? " current" : ""}`;
    row.dataset.layerId = String(layer.id);

    const visible = document.createElement("input");
    visible.type = "checkbox";
    visible.className = "layer-visible";
    visible.checked = layer.visible;
    visible.title = "표시";
    visible.addEventListener("change", () => {
      layer.visible = visible.checked;
      drawEditor();
    });

    const name = document.createElement("input");
    name.type = "text";
    name.className = "layer-name";
    name.value = layer.name;
    name.addEventListener("focus", () => {
      setCurrentLayer(layer.id);
    });
    name.addEventListener("input", () => {
      layer.name = name.value.trim() || "이름 없음";
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "layer-delete";
    remove.textContent = "삭제";
    remove.disabled = state.layers.length <= 1;
    remove.addEventListener("click", () => deleteLayer(layer.id));

    row.addEventListener("click", (event) => {
      if (event.target === remove || event.target === visible || event.target === name) {
        return;
      }

      setCurrentLayer(layer.id);
    });

    row.append(visible, name, remove);
    els.layerList.append(row);
  }
}

function applyTileSize() {
  const parsed = parseTileSize();

  if (!parsed) {
    setStatus("타일 너비와 높이는 1 이상의 정수여야 합니다.", "error");
    return false;
  }

  state.tileWidth = parsed.tileWidth;
  state.tileHeight = parsed.tileHeight;
  updateTileMetrics();
  resizeCanvases();
  validateSelectedTile();
  updateMeta();
  drawSheet();
  drawEditor();

  if (state.image && (state.tileCols === 0 || state.tileRows === 0)) {
    setStatus("타일 크기가 이미지보다 큽니다.", "error");
    return false;
  }

  setStatus("타일 크기를 적용했습니다.", "ok");
  return true;
}

function validateSelectedTile() {
  if (!isValidSelection(state.selection)) {
    state.selection = null;
  }
}

function updateMeta() {
  if (!state.image) {
    els.sheetMeta.textContent = "없음";
  } else {
    els.sheetMeta.textContent = `${state.image.naturalWidth}x${state.image.naturalHeight}, ${state.tileCols}x${state.tileRows} 타일`;
  }

  els.selectionMeta.textContent = isValidSelection(state.selection)
    ? `${state.selection.col}, ${state.selection.row} / ${state.selection.width}x${state.selection.height}`
    : "없음";
}

function loadSpriteFile(file) {
  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.addEventListener("load", () => {
    const image = new Image();

    image.addEventListener("load", () => {
      state.image = image;
      state.imageName = file.name.replace(/\.[^.]+$/, "") || "fast-fruit";
      state.selection = null;
      state.sheetSelectionDrag = null;
      updateExportPlaceholder();

      if (applyTileSize()) {
        setStatus("스프라이트 시트를 불러왔습니다.", "ok");
      }
    });

    image.addEventListener("error", () => {
      setStatus("이미지를 읽을 수 없습니다.", "error");
    });

    image.src = reader.result;
  });

  reader.addEventListener("error", () => {
    setStatus("파일을 읽을 수 없습니다.", "error");
  });

  reader.readAsDataURL(file);
}

function renderFullScene() {
  const canvas = document.createElement("canvas");
  canvas.width = MAP_COLS * state.tileWidth;
  canvas.height = MAP_ROWS * state.tileHeight;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  renderLayers(ctx, 0, 0, MAP_COLS, MAP_ROWS, 0, 0);

  return canvas;
}

function cropCanvasToArtBounds(source) {
  const ctx = source.getContext("2d");
  const pixels = ctx.getImageData(0, 0, source.width, source.height).data;
  let minX = source.width;
  let minY = source.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      const alpha = pixels[(y * source.width + x) * 4 + 3];

      if (alpha > 0) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX < 0 || maxY < 0) {
    throw new Error("visible-pixels-empty");
  }

  const output = document.createElement("canvas");
  output.width = maxX - minX + 1;
  output.height = maxY - minY + 1;
  output.getContext("2d").drawImage(source, minX, minY, output.width, output.height, 0, 0, output.width, output.height);

  return output;
}

function exportArtBounds() {
  return cropCanvasToArtBounds(renderFullScene());
}

function exportUsedTiles() {
  const bounds = getUsedTileBounds();

  if (!bounds) {
    throw new Error("used-tiles-empty");
  }

  const colCount = bounds.maxCol - bounds.minCol + 1;
  const rowCount = bounds.maxRow - bounds.minRow + 1;
  const output = document.createElement("canvas");
  output.width = colCount * state.tileWidth;
  output.height = rowCount * state.tileHeight;

  const ctx = output.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  renderLayers(ctx, bounds.minCol, bounds.minRow, colCount, rowCount, 0, 0);

  return output;
}

function renderSelectedSheetArea() {
  if (!state.image || !isValidSelection(state.selection)) {
    throw new Error("sheet-selection-empty");
  }

  const output = document.createElement("canvas");
  output.width = state.selection.width * state.tileWidth;
  output.height = state.selection.height * state.tileHeight;

  const ctx = output.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    state.image,
    state.selection.col * state.tileWidth,
    state.selection.row * state.tileHeight,
    output.width,
    output.height,
    0,
    0,
    output.width,
    output.height,
  );

  return output;
}

function exportExtractSelection() {
  const selectedArea = renderSelectedSheetArea();
  return els.exportMode.value === "art" ? cropCanvasToArtBounds(selectedArea) : selectedArea;
}

function getUsedTileBounds() {
  let minCol = MAP_COLS;
  let minRow = MAP_ROWS;
  let maxCol = -1;
  let maxRow = -1;

  for (const layer of state.layers) {
    if (!layer.visible) {
      continue;
    }

    for (let row = 0; row < MAP_ROWS; row += 1) {
      for (let col = 0; col < MAP_COLS; col += 1) {
        if (!isValidTile(layer.cells[toIndex(col, row)])) {
          continue;
        }

        minCol = Math.min(minCol, col);
        minRow = Math.min(minRow, row);
        maxCol = Math.max(maxCol, col);
        maxRow = Math.max(maxRow, row);
      }
    }
  }

  if (maxCol < 0 || maxRow < 0) {
    return null;
  }

  return { minCol, minRow, maxCol, maxRow };
}

function sanitizeFileName(name) {
  return name
    .trim()
    .replace(/\.png$/i, "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+|\.+$/g, "")
    .trim();
}

function getDownloadFileName() {
  const mode = els.exportMode.value === "art" ? "art" : "tiles";
  const typedName = sanitizeFileName(els.exportFileName.value);

  if (typedName) {
    return `${typedName}.png`;
  }

  return `${sanitizeFileName(state.imageName || "fast-fruit") || "fast-fruit"}-${mode}.png`;
}

function updateExportPlaceholder() {
  els.exportFileName.placeholder = `자동: ${getDownloadFileName().replace(/\.png$/i, "")}`;
}

function updateViewBackgroundColor() {
  state.viewBackgroundColor = els.viewBackgroundColor.value || "#f0f0f0";
  document.documentElement.style.setProperty("--canvas-bg", state.viewBackgroundColor);
  drawSheet();
}

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  els.appTitle.textContent = mode === "extract" ? "Super Fast Fruit" : "Fast Fruit";
  els.canvasMode.classList.toggle("active", mode === "canvas");
  els.extractMode.classList.toggle("active", mode === "extract");
  els.canvasMode.setAttribute("aria-pressed", String(mode === "canvas"));
  els.extractMode.setAttribute("aria-pressed", String(mode === "extract"));
  els.helpIntroText.textContent = mode === "extract"
    ? "Super Fast Fruit는 스프라이트 시트에서 선택한 타일 영역을 캔버스 없이 PNG로 바로 내보내는 도구입니다."
    : "Fast Fruit는 스프라이트 시트를 타일로 잘라 16x16 캔버스에 찍고 PNG로 내보내는 도구입니다.";

  if (!state.image) {
    setStatus("스프라이트 시트를 불러오세요.");
    return;
  }

  setStatus(mode === "extract" ? "추출 모드입니다. 스프라이트 시트 영역을 선택하세요." : "캔버스 모드입니다.", "ok");
}

function getCanvasView(viewName) {
  if (viewName === "sheet") {
    return {
      canvas: els.sheetCanvas,
      gridCanvas: els.sheetGridCanvas,
      gridCtx: sheetGridCtx,
      shell: els.sheetShell,
      zoomKey: "sheetZoom",
      value: els.sheetZoomValue,
      showGrid: () => Boolean(state.image && state.tileCols > 0 && state.tileRows > 0),
      color: "rgba(29, 37, 32, 0.48)",
    };
  }

  return {
    canvas: els.editorCanvas,
    gridCanvas: els.editorGridCanvas,
    gridCtx: editorGridCtx,
    shell: els.editorShell,
    zoomKey: "editorZoom",
    value: els.editorZoomValue,
    showGrid: () => true,
    color: "rgba(29, 37, 32, 0.34)",
  };
}

function applyCanvasScale(viewName) {
  const view = getCanvasView(viewName);
  const zoom = state[view.zoomKey];
  const displayWidth = Math.max(1, Math.round(view.canvas.width * zoom));
  const displayHeight = Math.max(1, Math.round(view.canvas.height * zoom));
  view.canvas.style.width = `${displayWidth}px`;
  view.canvas.style.height = `${displayHeight}px`;
  view.gridCanvas.style.width = `${displayWidth}px`;
  view.gridCanvas.style.height = `${displayHeight}px`;
  view.value.textContent = `${Math.round(zoom * 100)}%`;
  drawGridOverlay(viewName);
}

function drawGridOverlay(viewName) {
  const view = getCanvasView(viewName);
  const zoom = state[view.zoomKey];
  const displayWidth = Math.max(1, Math.round(view.canvas.width * zoom));
  const displayHeight = Math.max(1, Math.round(view.canvas.height * zoom));
  const dpr = window.devicePixelRatio || 1;

  view.gridCanvas.width = Math.max(1, Math.round(displayWidth * dpr));
  view.gridCanvas.height = Math.max(1, Math.round(displayHeight * dpr));
  view.gridCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.gridCtx.clearRect(0, 0, displayWidth, displayHeight);

  if (!view.showGrid()) {
    view.gridCtx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }

  const scaleX = displayWidth / view.canvas.width;
  const scaleY = displayHeight / view.canvas.height;
  const cellWidth = state.tileWidth * scaleX;
  const cellHeight = state.tileHeight * scaleY;

  if (cellWidth < 2 || cellHeight < 2) {
    view.gridCtx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }

  view.gridCtx.save();
  view.gridCtx.beginPath();
  view.gridCtx.strokeStyle = view.color;
  view.gridCtx.lineWidth = 1;

  for (let x = 0; x <= displayWidth + 0.5; x += cellWidth) {
    const px = Math.round(x) + 0.5;
    view.gridCtx.moveTo(px, 0);
    view.gridCtx.lineTo(px, displayHeight);
  }

  for (let y = 0; y <= displayHeight + 0.5; y += cellHeight) {
    const py = Math.round(y) + 0.5;
    view.gridCtx.moveTo(0, py);
    view.gridCtx.lineTo(displayWidth, py);
  }

  view.gridCtx.stroke();
  view.gridCtx.restore();
  view.gridCtx.setTransform(1, 0, 0, 1, 0, 0);
}

function syncCanvasScales() {
  applyCanvasScale("sheet");
  applyCanvasScale("editor");
}

function setCanvasZoom(viewName, nextZoom, event = null) {
  const view = getCanvasView(viewName);
  const oldZoom = state[view.zoomKey];
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  const shellRect = view.shell.getBoundingClientRect();
  const viewportX = event ? event.clientX - shellRect.left : view.shell.clientWidth / 2;
  const viewportY = event ? event.clientY - shellRect.top : view.shell.clientHeight / 2;
  const logicalX = (view.shell.scrollLeft + viewportX) / oldZoom;
  const logicalY = (view.shell.scrollTop + viewportY) / oldZoom;

  state[view.zoomKey] = zoom;
  applyCanvasScale(viewName);

  view.shell.scrollLeft = logicalX * zoom - viewportX;
  view.shell.scrollTop = logicalY * zoom - viewportY;
}

function changeCanvasZoom(viewName, factor, event = null) {
  const view = getCanvasView(viewName);
  setCanvasZoom(viewName, state[view.zoomKey] * factor, event);
}

function resetCanvasZoom(viewName) {
  setCanvasZoom(viewName, 1);
}

function startPan(viewName, event) {
  if (event.button !== 1 && event.button !== 2) {
    return;
  }

  const view = getCanvasView(viewName);
  event.preventDefault();
  state.pan = {
    viewName,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    scrollLeft: view.shell.scrollLeft,
    scrollTop: view.shell.scrollTop,
  };
  view.shell.classList.add("dragging");
  view.shell.setPointerCapture(event.pointerId);
}

function updatePan(viewName, event) {
  if (!state.pan || state.pan.viewName !== viewName || state.pan.pointerId !== event.pointerId) {
    return;
  }

  const view = getCanvasView(viewName);
  view.shell.scrollLeft = state.pan.scrollLeft - (event.clientX - state.pan.startX);
  view.shell.scrollTop = state.pan.scrollTop - (event.clientY - state.pan.startY);
}

function finishPan(viewName, event) {
  if (!state.pan || state.pan.viewName !== viewName || state.pan.pointerId !== event.pointerId) {
    return;
  }

  const view = getCanvasView(viewName);
  state.pan = null;
  view.shell.classList.remove("dragging");

  if (view.shell.hasPointerCapture(event.pointerId)) {
    view.shell.releasePointerCapture(event.pointerId);
  }
}

function handleCanvasWheel(viewName, event) {
  event.preventDefault();
  changeCanvasZoom(viewName, event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, event);
}

function setEditorHoverFromEvent(event, redraw = true) {
  const cell = getCanvasCell(els.editorCanvas, event, state.tileWidth, state.tileHeight, MAP_COLS, MAP_ROWS);
  const changed = !state.editorHoverCell || !cell || state.editorHoverCell.col !== cell.col || state.editorHoverCell.row !== cell.row;
  state.editorHoverCell = cell;

  if (redraw && changed) {
    drawEditor();
  }
}

function clearEditorHover() {
  if (!state.editorHoverCell) {
    return;
  }

  state.editorHoverCell = null;
  drawEditor();
}

function isTypingTarget(target) {
  if (!(target instanceof Element)) {
    return false;
  }

  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function handleKeyDown(event) {
  if (isTypingTarget(event.target) || state.mode !== "canvas") {
    return;
  }

  if (event.key.toLowerCase() === "b") {
    event.preventDefault();
    setTool("brush");
    setStatus("브러시 선택됨", "ok");
  }

  if (event.key.toLowerCase() === "e") {
    event.preventDefault();
    setTool("eraser");
    setStatus("지우개 선택됨", "ok");
  }
}

function openHelp() {
  if (typeof els.helpDialog.showModal === "function") {
    els.helpDialog.showModal();
    return;
  }

  els.helpDialog.setAttribute("open", "");
}

function closeHelp() {
  if (typeof els.helpDialog.close === "function") {
    els.helpDialog.close();
    return;
  }

  els.helpDialog.removeAttribute("open");
}

function downloadCanvas(canvas) {
  canvas.toBlob((blob) => {
    if (!blob) {
      setStatus("PNG 생성에 실패했습니다.", "error");
      return;
    }

    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = getDownloadFileName();
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatus(`PNG를 내보냈습니다. ${canvas.width}x${canvas.height}`, "ok");
  }, "image/png");
}

function exportPng() {
  if (!state.image) {
    setStatus("먼저 스프라이트 시트를 불러오세요.", "error");
    return;
  }

  try {
    const output = state.mode === "extract"
      ? exportExtractSelection()
      : els.exportMode.value === "tiles" ? exportUsedTiles() : exportArtBounds();
    downloadCanvas(output);
  } catch (error) {
    if (error.message === "sheet-selection-empty") {
      setStatus("내보낼 스프라이트 시트 영역을 먼저 선택하세요.", "error");
      return;
    }

    if (state.mode === "extract" && error.message === "visible-pixels-empty") {
      setStatus("선택 영역에 내보낼 픽셀이 없습니다.", "error");
      return;
    }

    if (error.message === "visible-pixels-empty" || error.message === "used-tiles-empty") {
      setStatus("내보낼 표시 레이어의 타일이 없습니다.", "error");
      return;
    }

    setStatus("PNG 내보내기 중 오류가 발생했습니다.", "error");
    throw error;
  }
}

function bindEvents() {
  els.canvasMode.addEventListener("click", () => setMode("canvas"));
  els.extractMode.addEventListener("click", () => setMode("extract"));
  els.spriteFile.addEventListener("change", () => loadSpriteFile(els.spriteFile.files[0]));
  els.applyTileSize.addEventListener("click", applyTileSize);
  els.sheetCanvas.addEventListener("pointerdown", startSheetSelection);
  els.sheetCanvas.addEventListener("pointermove", updateSheetSelection);
  els.sheetCanvas.addEventListener("pointerup", finishSheetSelection);
  els.sheetCanvas.addEventListener("pointercancel", finishSheetSelection);

  els.brushTool.addEventListener("click", () => setTool("brush"));
  els.eraserTool.addEventListener("click", () => setTool("eraser"));
  els.addLayer.addEventListener("click", addLayer);
  els.viewBackgroundColor.addEventListener("input", updateViewBackgroundColor);
  els.exportMode.addEventListener("change", updateExportPlaceholder);
  els.exportPng.addEventListener("click", exportPng);
  els.helpButton.addEventListener("click", openHelp);
  els.helpClose.addEventListener("click", closeHelp);
  els.helpDialog.addEventListener("click", (event) => {
    if (event.target === els.helpDialog) {
      closeHelp();
    }
  });

  els.sheetZoomOut.addEventListener("click", () => changeCanvasZoom("sheet", 1 / ZOOM_STEP));
  els.sheetZoomReset.addEventListener("click", () => resetCanvasZoom("sheet"));
  els.sheetZoomIn.addEventListener("click", () => changeCanvasZoom("sheet", ZOOM_STEP));
  els.editorZoomOut.addEventListener("click", () => changeCanvasZoom("editor", 1 / ZOOM_STEP));
  els.editorZoomReset.addEventListener("click", () => resetCanvasZoom("editor"));
  els.editorZoomIn.addEventListener("click", () => changeCanvasZoom("editor", ZOOM_STEP));

  els.sheetShell.addEventListener("wheel", (event) => handleCanvasWheel("sheet", event), { passive: false });
  els.editorShell.addEventListener("wheel", (event) => handleCanvasWheel("editor", event), { passive: false });

  for (const [viewName, shell] of [["sheet", els.sheetShell], ["editor", els.editorShell]]) {
    shell.addEventListener("pointerdown", (event) => startPan(viewName, event));
    shell.addEventListener("pointermove", (event) => updatePan(viewName, event));
    shell.addEventListener("pointerup", (event) => finishPan(viewName, event));
    shell.addEventListener("pointercancel", (event) => finishPan(viewName, event));
    shell.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  document.addEventListener("keydown", handleKeyDown);

  els.editorCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    state.isPainting = true;
    els.editorCanvas.setPointerCapture(event.pointerId);
    setEditorHoverFromEvent(event, false);
    paintEditorCell(event);
  });

  els.editorCanvas.addEventListener("pointermove", (event) => {
    setEditorHoverFromEvent(event, !state.isPainting);

    if (state.isPainting) {
      paintEditorCell(event);
    }
  });

  els.editorCanvas.addEventListener("pointerup", (event) => {
    state.isPainting = false;

    if (els.editorCanvas.hasPointerCapture(event.pointerId)) {
      els.editorCanvas.releasePointerCapture(event.pointerId);
    }
  });

  els.editorCanvas.addEventListener("pointercancel", (event) => {
    state.isPainting = false;

    if (els.editorCanvas.hasPointerCapture(event.pointerId)) {
      els.editorCanvas.releasePointerCapture(event.pointerId);
    }
  });

  els.editorCanvas.addEventListener("pointerleave", () => {
    if (!state.isPainting) {
      clearEditorHover();
    }
  });
}

function init() {
  setMode("canvas");
  resizeCanvases();
  updateMeta();
  updateExportPlaceholder();
  updateViewBackgroundColor();
  drawSheet();
  drawEditor();
  renderLayerList();
  bindEvents();
}

init();
