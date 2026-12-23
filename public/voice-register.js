if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/voice-worker.js', { updateViaCache: 'none' })
    .catch(() => console.warn('Voice offline setup unavailable. Keep this page open.'));
}
