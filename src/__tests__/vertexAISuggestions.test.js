import { getAACPhraseSuggestions, getImageAACPhrases, getOCRAACPhrases } from '../services/vertexAISuggestions';
import { callAIBackend } from '../services/aiBackend';

jest.mock('../services/aiBackend', () => ({ callAIBackend: jest.fn() }));

test('legacy suggestion and photo APIs return empty results without invoking a provider', async () => {
  await expect(getAACPhraseSuggestions(['test'], ['synthetic'])).resolves.toEqual([]);
  await expect(getImageAACPhrases('synthetic')).resolves.toEqual([]);
  await expect(getOCRAACPhrases('synthetic')).resolves.toEqual({ extractedText: '', phrases: [] });
  expect(callAIBackend).not.toHaveBeenCalled();
});
