// Do not load the optional native camera here. Its web implementation
// requests an external QR decoder even before anyone opens Camera.
import React from 'react';
import { usePaper } from '../design/usePaper';

export default function CameraScreen({ navigation }) {
  const { c } = usePaper();
  return (
    <main style={{ background: c.paper, color: c.ink, padding: 24, font: '1.2rem/1.5 system-ui', overflow: 'auto', flex: 1 }}>
      <h1>Camera unavailable in this browser</h1>
      <p>The offline web board works without camera access. Use the Android app to add pictures.</p>
      <button type="button" style={{ padding: 14, font: 'inherit', background: c.signal, color: c.card, border: 0, borderRadius: 10 }} onClick={() => navigation.goBack()}>
        Go back
      </button>
    </main>
  );
}
