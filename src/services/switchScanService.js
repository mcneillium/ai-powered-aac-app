// src/services/switchScanService.js
// Switch scanning service for users with motor disabilities.
//
// Supports two scanning modes:
// 1. AUTO-SCAN: Highlights items one by one on a timer. User presses a single
//    switch (mapped to spacebar or volume button) to select the current item.
// 2. STEP-SCAN: User presses one switch to move to the next item, and another
//    switch (or long-press) to select.
//
// Architecture:
// - The service manages scan state (current index, running, mode)
// - Screens register their scannable items via setScanItems()
// - The service emits events when selection changes or an item is activated
// - UI components listen via onScanChange and onScanSelect callbacks
//
// This service is intentionally decoupled from UI — it works with any
// FlatList, grid, or custom layout that provides an ordered item list.

let scanItems = [];
let currentIndex = -1;
let isRunning = false;
let scanMode = 'auto'; // 'auto' | 'step'
let scanSpeed = 1500; // ms between auto-scan steps
let timer = null;

// The board can refresh behind a modal (e.g. a new situation changes the
// suggestions). Keep its latest list available, without replacing the
// overlay's items while the overlay owns the callbacks.
let boardOwner = null;
export function ownsBoardScan(owner) {
  return boardOwner === owner;
}

let onChangeCallback = null;
let onSelectCallback = null;

export function setScanItems(items) {
  // Preserve the scan position when the item list is materially unchanged
  // (same ids in the same order). Without this, any re-render that rebuilds
  // the list resets auto-scan to the start and the scan never advances.
  const sameIds =
    items.length === scanItems.length &&
    items.every((it, i) => it?.id === scanItems[i]?.id);
  scanItems = items;
  if (!sameIds) {
    currentIndex = -1;
  }
}

/**
 * Save the current scan context (items + callbacks + running state) so an
 * overlay can temporarily take over scanning and hand control back afterwards.
 * Used by QuickRepairOverlay; without save/restore the overlay would
 * permanently steal the AAC board's scan callbacks.
 */
export function saveScanContext() {
  return {
    items: scanItems,
    boardOwner,
    onChange: onChangeCallback,
    onSelect: onSelectCallback,
    wasRunning: isRunning,
  };
}

export function restoreScanContext(ctx, { resume = true } = {}) {
  if (!ctx || ctx.boardOwner?.detached) return;
  stopScan();
  boardOwner = ctx.boardOwner || null;
  scanItems = boardOwner?.items.current || ctx.items || [];
  onChangeCallback = ctx.onChange || null;
  onSelectCallback = ctx.onSelect || null;
  currentIndex = -1;
  if (resume && ctx.wasRunning && (!boardOwner || boardOwner.enabled) && scanItems.length > 0) {
    startScan();
  }
}

export function setScanMode(mode) {
  scanMode = mode;
}

export function setScanSpeed(ms) {
  scanSpeed = Math.max(500, Math.min(5000, ms));
}

export function getScanState() {
  return {
    isRunning,
    currentIndex,
    scanMode,
    scanSpeed,
    itemCount: scanItems.length,
  };
}

export function onScanChange(callback, owner = null) {
  boardOwner = owner;
  onChangeCallback = callback;
}

export function onScanSelect(callback) {
  onSelectCallback = callback;
}

function emitChange() {
  if (onChangeCallback) {
    onChangeCallback({
      currentIndex,
      currentItem: scanItems[currentIndex] || null,
      isRunning,
    });
  }
}

function emitSelect() {
  if (onSelectCallback && currentIndex >= 0 && currentIndex < scanItems.length) {
    onSelectCallback({
      index: currentIndex,
      item: scanItems[currentIndex],
    });
  }
}

export function startScan() {
  if (scanItems.length === 0) return;
  isRunning = true;
  currentIndex = 0;
  emitChange();

  if (scanMode === 'auto') {
    clearInterval(timer);
    timer = setInterval(() => {
      advanceScan();
    }, scanSpeed);
  }
}

export function stopScan() {
  isRunning = false;
  currentIndex = -1;
  clearInterval(timer);
  timer = null;
  emitChange();
}

export function advanceScan() {
  if (!isRunning || scanItems.length === 0) return;
  currentIndex = (currentIndex + 1) % scanItems.length;
  emitChange();
}

export function selectCurrent() {
  if (!isRunning || currentIndex < 0) return;
  emitSelect();
}

// Handle hardware key events (spacebar, enter, volume buttons)
// Call this from the root component's onKeyPress handler
export function handleScanKeyEvent(event) {
  if (!isRunning) return false;

  const { key } = event.nativeEvent || event;

  if (scanMode === 'auto') {
    // In auto-scan: any key selects the current item
    if (key === ' ' || key === 'Enter' || key === 'Space') {
      selectCurrent();
      return true;
    }
  } else if (scanMode === 'step') {
    // In step-scan: space/volume advances, enter selects
    if (key === ' ' || key === 'Space' || key === 'ArrowDown') {
      advanceScan();
      return true;
    }
    if (key === 'Enter' || key === 'ArrowRight') {
      selectCurrent();
      return true;
    }
  }

  return false;
}

export function cleanup() {
  stopScan();
  scanItems = [];
  boardOwner = null;
  onChangeCallback = null;
  onSelectCallback = null;
}
