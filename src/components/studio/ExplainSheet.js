// src/components/studio/ExplainSheet.js
// "Help me explain": quick repair phrases (spoken on tap) and other ways to
// say the current message. Alternatives are previewed and only replace the
// message after the user confirms; the original stays in Undo.

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Sheet, ActionButton, Card } from '../../design/components';
import { VisualMessage } from './VisualMessage';
import { usePaper } from '../../design/usePaper';
import { space, type, touch } from '../../design/tokens';
import { REPAIR_PHRASES, rephraseOptions } from '../../services/explain';
import { useOverlayScan } from '../../hooks/useOverlayScan';

export default function ExplainSheet({ visible, onClose, message, say, onReplace }) {
  const { c, r } = usePaper();
  const [preview, setPreview] = useState(null);
  const options = useMemo(() => rephraseOptions(message), [message]);
  const done = () => { setPreview(null); onClose(); };
  // Switch scanning: the confirm choices first while previewing, otherwise
  // repair phrases, rewordings, then Close.
  const focused = useOverlayScan(visible, preview ? [
    { id: 'keep', onSelect: () => setPreview(null) },
    { id: 'say', onSelect: () => say(preview.text) },
    { id: 'replace', onSelect: () => { onReplace(preview.text); setPreview(null); } },
  ] : [
    ...REPAIR_PHRASES.map((ph) => ({ id: `rep-${ph.id}`, onSelect: () => say(ph.text) })),
    ...options.map((o) => ({ id: `opt-${o.id}`, onSelect: () => setPreview(o) })),
    { id: 'close', onSelect: done },
  ]);
  const body = useRef(null);
  const offsets = useRef({});
  const remember = id => e => { offsets.current[id] = e.nativeEvent.layout.y; };
  useEffect(() => {
    if (!visible) return undefined;
    const frame = requestAnimationFrame(() => {
      if (preview) body.current?.scrollToEnd({ animated: false });
      else if (focused) {
        const top = offsets.current[focused] || 0;
        const group = focused.startsWith('rep-') ? offsets.current.repairs || 0 : 0;
        body.current?.scrollTo({ y: Math.max(0, group + top - space.sm), animated: false });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, preview, visible]);
  const ring = (id) => (focused === id ? { borderWidth: 3, borderColor: c.focus } : null);

  return (
    <Sheet bodyRef={body} visible={visible} onClose={done} title="Help me explain" subtitle="Repair a misunderstanding, or try other words." closeFocused={focused === 'close'} scanning={focused !== null}>
      <Text style={[type.caption, styles.cap, { color: c.inkSoft }]} accessibilityRole="header">SAY NOW</Text>
      <View onLayout={remember('repairs')} style={styles.repairs}>
        {REPAIR_PHRASES.map((ph) => (
          <Pressable
            key={ph.id} onLayout={remember('rep-' + ph.id)}
            onPress={() => say(ph.text)}
            accessibilityRole="button"
            accessibilityLabel={`Say: ${ph.text}`}
            style={({ pressed }) => [styles.repair, { backgroundColor: pressed ? c.signalSoft : c.card, borderColor: c.line, borderRadius: r.control }, ring(`rep-${ph.id}`)]}
          >
            <VisualMessage text={ph.text} compact />
            <Text style={[type.label, { color: c.ink, fontSize: 15 }]}>{ph.text}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={[type.caption, styles.cap, { color: c.inkSoft }]} accessibilityRole="header">SAY IT ANOTHER WAY</Text>
      {!message ? (
        <Text style={[type.body, { color: c.inkSoft }]}>Build a message first, then come back for other ways to say it.</Text>
      ) : (
        <>
          <Card style={{ marginBottom: space.sm }}>
            <Text style={[type.caption, { color: c.inkSoft }]}>YOUR MESSAGE</Text>
            <Text style={[type.heading, { color: c.ink, marginTop: 2 }]}>{message}</Text>
          </Card>
          {options.map((o) => (
            <Pressable
              key={o.id} onLayout={remember('opt-' + o.id)}
              onPress={() => setPreview(o)}
              accessibilityRole="button"
              accessibilityLabel={`${o.label}: ${o.text}. Preview`}
              style={({ pressed }) => [styles.option, { borderColor: preview?.id === o.id ? c.signal : c.lineStrong, backgroundColor: pressed ? c.signalSoft : 'transparent', borderRadius: r.control }, ring(`opt-${o.id}`)]}
            >
              <Text style={[type.caption, { color: c.inkSoft }]}>{o.label.toUpperCase()}</Text>
              <Text style={[type.body, { color: c.ink, fontSize: 17, marginTop: 2 }]}>{o.text}</Text>
            </Pressable>
          ))}
          <Text style={[type.caption, { color: c.inkSoft, marginTop: space.xs, letterSpacing: 0 }]}>
            Suggested wording from simple rules on this device. It only rewords what you wrote.
          </Text>
        </>
      )}

      {preview && (
        <View style={[styles.confirm, { backgroundColor: c.card, borderColor: c.signal, borderRadius: r.control }]} accessibilityLiveRegion="polite">
          <Text style={[type.body, { color: c.ink }]}>Replace your message with:</Text>
          <Text style={[type.heading, { color: c.ink, marginVertical: space.sm }]}>{preview.text}</Text>
          <View style={styles.confirmRow}>
            <ActionButton label="Keep mine" onPress={() => setPreview(null)} size={touch.min} focused={focused === 'keep'} />
            <ActionButton label="Say it" icon="volume-high" onPress={() => say(preview.text)} size={touch.min} focused={focused === 'say'} />
            <ActionButton label="Replace" variant="signal" onPress={() => { onReplace(preview.text); setPreview(null); }} size={touch.min} focused={focused === 'replace'} a11yLabel={`Replace message with: ${preview.text}. Undo brings yours back.`} />
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  cap: { marginBottom: space.sm, marginTop: space.sm },
  repairs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  repair: { minHeight: touch.min, paddingHorizontal: space.md, justifyContent: 'center', borderWidth: 1 },
  option: { borderWidth: 1.5, borderStyle: 'dashed', padding: space.md, marginBottom: space.sm, minHeight: touch.min },
  confirm: { borderWidth: 2, padding: space.md, marginTop: space.md },
  confirmRow: { flexDirection: 'column', gap: space.sm },
});
