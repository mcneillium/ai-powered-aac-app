import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, View, Text, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { usePaper } from '../design/usePaper';
import { Card, ActionButton, Notice } from '../design/components';
import { type, space } from '../design/tokens';
import { confirmAccountWords, previewAccountWords, recoveryAvailable, onRecoveryReset } from '../services/wordRecovery';
import { registerAccountDeletionStopper } from '../services/accountDeletionBarrier';

function skippedNotice(count) {
  if (!count) return '';
  const prefix = count === 1 ? '1 word was' : count + ' words were';
  return prefix + ' skipped because of unsupported data, duplicates, existing pictures or removed tiles.';
}

export default function RecoverWordsScreen() {
  const { user } = useAuth();
  const { c } = usePaper();
  if (!recoveryAvailable(user)) {
    return <View style={{ padding: space.lg, backgroundColor: c.paper }}>
      <Notice>Sign in to your own account to look for earlier words.</Notice>
    </View>;
  }
  return <AccountWords key={user.uid} user={user} />;
}

function AccountWords({ user }) {
  const { c } = usePaper();
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState([]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const serial = useRef(0);
  const scroll = useRef(null);
  const reset = useCallback(() => {
    serial.current++;
    setPreview(null);
    setSelected([]);
    setReview(false);
    setBusy(false);
    setMessage('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  useFocusEffect(useCallback(() => {
    const offLocal = onRecoveryReset(reset);
    const offAccount = registerAccountDeletionStopper(reset);
    return () => { offLocal(); offAccount(); reset(); };
  }, [reset]));

  async function run(save) {
    const start = ++serial.current;
    setBusy(true);
    setMessage('');
    try {
      if (save) {
        const count = await confirmAccountWords(preview, selected);
        if (serial.current !== start) return;
        reset();
        setMessage(count === 1 ? 'Added one word to this device.' : 'Added ' + count + ' words to this device.');
      } else {
        const plan = await previewAccountWords(user);
        if (serial.current !== start) return;
        if (plan.words.length && plan.capacity) {
          setPreview(plan);
        } else {
          const reason = plan.words.length
            ? 'Your board is full. No words were added. Your earlier copy is unchanged.'
            : 'No additional words were found.';
          setMessage([reason, skippedNotice(plan.skipped)].filter(Boolean).join(' '));
        }
      }
    } catch {
      if (serial.current !== start) return;
      reset();
      setMessage('Could not finish. Check your account, connection and device storage, then preview again. Your earlier cloud copy is unchanged.');
    } finally {
      if (serial.current === start) setBusy(false);
    }
  }

  const picked = row => selected.includes(row.tileId);
  const full = preview && selected.length >= preview.capacity;
  const toggle = id => setSelected(ids => {
    if (ids.includes(id)) return ids.filter(item => item !== id);
    return ids.length < preview.capacity ? [...ids, id] : ids;
  });
  const words = preview ? (review ? preview.words.filter(picked) : preview.words) : [];
  return (
    <ScrollView ref={scroll} style={{ backgroundColor: c.paper }} contentContainerStyle={{ padding: space.lg, gap: space.md }}>
      <Card title="Earlier Voice words">
        <Text style={[type.heading, { color: c.ink }]}>{user.email || 'Your signed-in account'}</Text>
        <Text style={[type.body, { color: c.inkSoft, marginVertical: space.md }]}>
          Earlier versions may have saved words from a shared device. Only copy words you recognise. Preview checks your account and may show a saved copy when offline. No words are uploaded or removed.
        </Text>
        <Notice>Anyone using Voice on this device can see the words you add, even after you sign out. Photos stay on the original device.</Notice>
      </Card>
      {message ? <Text accessibilityRole="alert" style={[type.body, { color: c.ink }]}>{message}</Text> : null}
      {!preview ? (
        <ActionButton label={busy ? 'Checking…' : 'Preview earlier words'} disabled={busy} onPress={() => run(false)} />
      ) : (
        <>
          <Card title={review ? 'Add these words to this device?' : 'Choose words to add'}
            caption={skippedNotice(preview.skipped) || undefined}>
            {!review && preview.words.length > preview.capacity && (
              <Text accessibilityLiveRegion="polite" style={[type.body, { color: c.ink, marginVertical: space.sm }]}>
                {full ? 'Selection full. Uncheck a word to choose another.' :
                  preview.capacity === 1 ? 'Choose one word. Your board has one space left.' :
                    'Choose up to ' + preview.capacity + ' words to fit your board.'}
              </Text>
            )}
            {words.map(row => review ? (
              <Text key={row.tileId} style={[type.heading, { color: c.ink, marginVertical: space.sm }]}>{row.word}</Text>
            ) : (
              <Pressable key={row.tileId} accessibilityRole="checkbox" disabled={full && !picked(row)}
                accessibilityState={{ checked: picked(row), disabled: full && !picked(row) }}
                accessibilityLabel={row.word} style={{ minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: c.line }}
                onPress={() => toggle(row.tileId)}>
                <Text style={[type.heading, { color: c.ink }]}>{picked(row) ? '☑ ' : '☐ '}{row.word}</Text>
              </Pressable>
            ))}
          </Card>
          <ActionButton variant="signal" disabled={!selected.length || selected.length > preview.capacity || busy}
            label={review ? (busy ? 'Adding…' : 'Add to this device') : 'Review selection (' + selected.length + ')'}
            onPress={() => {
              if (review) run(true);
              else { setReview(true); scroll.current?.scrollTo({ y: 0, animated: false }); }
            }} />
          <ActionButton label="Cancel" disabled={busy} onPress={reset} />
        </>
      )}
    </ScrollView>
  );
}
