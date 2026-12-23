import React, { useEffect, useRef, useState } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { usePaper } from '../design/usePaper';
import { MAX_FILE_BYTES, parsePortableBoard } from '../services/portable-board-format';
import {
  createPortableBoard, previewImport, applyPortableImport, subscribePortableReset,
} from '../services/portable-board-files';

function download(board) {
  const json = JSON.stringify(board, null, 2);
  parsePortableBoard(json);
  const blob = new Blob([json], { type: 'application/json' });
  if (blob.size > MAX_FILE_BYTES) throw new Error('Vocabulary exceeds the 20 MB file limit.');
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'voice-vocabulary.json';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export default function PortableBoardScreen() {
  const { c, scale } = usePaper();
  const { settings } = useSettings();
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const running = useRef(false);
  const revision = useRef(0);
  const locked = settings.editLock === true;

  useEffect(() => {
    const invalidate = () => { revision.current++; };
    const unsubscribe = subscribePortableReset(() => {
      invalidate();
      setPreview(null);
      setStatus('Personal data cleared. Choose a file again.');
    });
    return () => { invalidate(); unsubscribe(); };
  }, []);

  async function run(operation) {
    if (running.current) return;
    running.current = true;
    const started = revision.current;
    const current = () => revision.current === started;
    setBusy(true);
    setStatus('');
    try {
      await operation(current);
    } catch (error) {
      if (current()) setStatus(error.message || 'Could not open the vocabulary file.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function save() {
    return run(async current => {
      const { board } = await createPortableBoard({ columns: settings.gridSize || 3 });
      if (!current()) return;
      download(board);
      setStatus('Download requested. Check your downloads for voice-vocabulary.json.');
    });
  }

  function choose(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || locked) return;
    setPreview(null);
    return run(async current => {
      if (file.size > MAX_FILE_BYTES) throw new Error('Choose a file smaller than 20 MB.');
      const board = parsePortableBoard(await file.text());
      if (!current()) return;
      if (board.personalWords.some(item => item.photo)) {
        throw new Error('This file includes pictures. No words were added. Use the mobile app or export another copy without pictures.');
      }
      const plan = await previewImport(board);
      if (!current()) return;
      setPreview({ ...plan, board });
      setStatus('Review the words below. Nothing has been added yet.');
    });
  }

  function confirm() {
    if (locked || !preview?.add.length) return;
    return run(async current => {
      // Only submit reviewed additions. A skipped word may have been deleted
      // since preview and must not silently become eligible for restoration.
      const approved = { ...preview.board, personalWords: preview.add };
      setPreview(null);
      const result = await applyPortableImport(approved, { confirmLocalImport: true });
      if (!current()) return;
      const added = result.added.length;
      const skipped = result.skipped.length + preview.skipped.length;
      setStatus(`Added ${added} ${added === 1 ? 'word' : 'words'}. Skipped ${skipped}. Your existing layout was kept.`);
    });
  }

  const button = { font: 'inherit', fontWeight: 600, minHeight: 48, padding: '10px 16px',
    color: c.onSignal, background: c.signal, borderRadius: 12, border: 0, cursor: 'pointer' };
  const panel = { background: c.card, padding: '1em', borderRadius: 16, marginBottom: '1em' };

  return (
    <main style={{ flex: 1, overflowY: 'auto', background: c.paper, color: c.ink,
      font: (16 * scale) + 'px/1.5 system-ui, sans-serif', overflowWrap: 'anywhere' }}>
      <div style={{ maxWidth: 720, margin: 'auto', padding: '1em' }}>
        <h1 style={{ fontSize: '1.6em' }}>Vocabulary files</h1>
        <p>Transfer personal words, categories and tile IDs using Voice JSON. Files stay on this device unless you share them.
          The browser version excludes photos, scenes, history, learning and saved phrases. Use the mobile app for pictures and printing.</p>
        <section style={panel}>
          <h2 style={{ fontSize: '1.2em', marginTop: 0 }}>Save a copy</h2>
          <p>Keep your download private. Clearing browser data does not delete downloaded files.</p>
          <button type="button" style={button} onClick={save} disabled={busy}>Download words without photos</button>
        </section>
        <section style={panel}>
          <h2 style={{ fontSize: '1.2em', marginTop: 0 }}>Add words from a file</h2>
          {locked ? <p>Editing is locked. Unlock editing in Personalise to import words.</p> : <>
            <p>Choose a Voice file up to 20 MB without pictures. New words go at the end. Existing tiles and the number of columns stay unchanged.</p>
            <label>Voice JSON file
              <input type="file" accept=".json,application/json" disabled={busy} onChange={choose}
                style={{ display: 'block', width: '100%', minHeight: 48, paddingTop: 10, font: 'inherit' }} />
            </label>
          </>}
          <p role="status" aria-live="polite">{status}</p>
          {preview && !locked && <>
            <h3>New words ({preview.add.length})</h3>
            <ul>{preview.add.map(item => <li key={item.word}>{item.word} ({item.category})</li>)}</ul>
            <h3>Skipped ({preview.skipped.length})</h3>
            <ul>{preview.skipped.map((item, i) => <li key={i}>{item.word} — {item.reason}</li>)}</ul>
            <p>Anyone using this browser profile can see imported words.</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {preview.add.length > 0 && <button type="button" style={button} disabled={busy} onClick={confirm}>
                Confirm and add {preview.add.length} {preview.add.length === 1 ? 'word' : 'words'}
              </button>}
              <button type="button" disabled={busy} style={{ ...button, color: c.ink, background: c.paper }}
                onClick={() => { setPreview(null); setStatus('Import cancelled.'); }}>Cancel import</button>
            </div>
          </>}
        </section>
      </div>
    </main>
  );
}
