// Keep all older callers inert, including on upgrades with online suggestions
// enabled. This release has no provider endpoints or Firebase AI session.
export const ENDPOINTS = Object.freeze({
  caption: null,
  phraseSuggestions: null,
  imageToAAC: null,
  ocrToAAC: null,
});

export async function callAIBackend() {
  return null;
}
