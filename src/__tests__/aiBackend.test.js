// Tests for the retired AI transport.

import { callAIBackend, ENDPOINTS } from '../services/aiBackend';

const mockGetIdToken = jest.fn();
jest.mock('firebase/auth', () => ({ signInAnonymously: jest.fn() }));
jest.mock('../../firebaseConfig', () => ({
  auth: {
    get currentUser() {
      return { getIdToken: mockGetIdToken };
    },
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn();
});

test.each(Object.keys(ENDPOINTS))('%s cannot request a token or transmit data', async key => {
  expect(ENDPOINTS[key]).toBeNull();
  await expect(callAIBackend(ENDPOINTS[key], { image: 'synthetic' })).resolves.toBeNull();
  expect(mockGetIdToken).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
