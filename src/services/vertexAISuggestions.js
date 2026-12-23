// Compatibility for older callers. Local suggestions use suggestionEngine.
export async function getAACPhraseSuggestions() { return []; }
export async function getImageAACPhrases() { return []; }
export async function getOCRAACPhrases() { return { extractedText: '', phrases: [] }; }
