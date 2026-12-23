import React, { useState, useRef } from 'react';
import {
  ScrollView, View, Text, TextInput, TouchableOpacity,
  Alert, StyleSheet, ActivityIndicator,
} from 'react-native';
import { ref, push } from 'firebase/database';
import { auth as cloudAuth, db as cloudDb } from '../../firebaseConfig';
import { useAuth } from '../contexts/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../contexts/SettingsContext';
import { useNetwork } from '../contexts/NetworkContext';
import { getPalette } from '../theme';
import { isAccountDeletionPaused, accountDataGeneration, trackAccountDataOperation } from '../services/accountDeletionBarrier';

// Legacy offline drafts have no reliable owner. Never transmit them.
// Local data deletion still clears the legacy storage key.
export default function FeedbackScreen() {
  const { user, accountBusy } = useAuth();
  const { settings } = useSettings();
  const palette = getPalette(settings.theme, settings.boardLayout);
  if (!cloudDb || !user?.uid || user.isAnonymous !== false || user !== cloudAuth?.currentUser || accountBusy) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <Text style={{ color: palette.text }}>
          {cloudDb ? 'Sign in to your own Voice account to send feedback.' : 'Sending feedback is unavailable in this build.'}
        </Text>
      </View>
    );
  }
  return <FeedbackForm key={user.uid} user={user} />;
}

function FeedbackForm({ user }) {
  const sending = useRef(false);
  const { settings, loading: settingsLoading } = useSettings();
  const { isOnline } = useNetwork();
  const [feedback, setFeedback] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('user');
  const [submitting, setSubmitting] = useState(false);
  const palette = getPalette(settings.theme, settings.boardLayout);

  if (settingsLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  const submitFeedback = () => {
    if (sending.current) return;
    if (isAccountDeletionPaused() || cloudAuth?.currentUser !== user) {
      return Alert.alert('Feedback paused', 'Check your account before sending feedback.');
    }
    if (!isOnline) return Alert.alert('Offline', 'Return online and tap Submit to send your feedback.');
    if (!feedback.trim()) return Alert.alert('Feedback needed', 'Enter your feedback first.');
    const generation = accountDataGeneration();
    const current = () => !isAccountDeletionPaused() && generation === accountDataGeneration()
      && cloudAuth?.currentUser === user;
    sending.current = true;
    setSubmitting(true);
    const send = async () => {
      try {
        await push(ref(cloudDb, 'feedback/' + user.uid), { name, email, role, feedback, timestamp: Date.now() });
        if (!current()) return;
        setFeedback('');
        Alert.alert('Thank you!', 'Your feedback has been submitted.');
      } catch {
        if (current()) Alert.alert('Delivery unconfirmed', 'Check your connection before trying again.');
      } finally {
        sending.current = false;
        setSubmitting(false);
      }
    };
    return trackAccountDataOperation(send());
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.background }]}
      nestedScrollEnabled
    >
      <Text style={[styles.title, { color: palette.text }]}>We value your feedback</Text>

      <Text style={{ color: palette.text, marginBottom: 12 }}>
        Sending as {user.email || 'your signed-in account'}. Your name and email are optional.
        Leave out private conversations. Unsent text is lost when you leave this form.
      </Text>
      {!isOnline && (
        <View style={[styles.offlineNote, { backgroundColor: palette.warning + '20', borderColor: palette.warning }]}>
          <Ionicons name="cloud-offline-outline" size={16} color={palette.warning} />
          <Text style={[styles.offlineText, { color: palette.text }]}>
            Offline — feedback will be saved and sent later
          </Text>
        </View>
      )}

      <TextInput
        style={[styles.input, { color: palette.text, borderColor: palette.inputBorder, backgroundColor: palette.inputBg }]}
        placeholder="Your Name"
        placeholderTextColor={palette.textSecondary}
        maxLength={100}
        value={name}
        onChangeText={setName}
        accessibilityLabel="Your name"
        autoComplete="name"
      />
      <TextInput
        style={[styles.input, { color: palette.text, borderColor: palette.inputBorder, backgroundColor: palette.inputBg }]}
        placeholder="Your Email"
        keyboardType="email-address"
        placeholderTextColor={palette.textSecondary}
        maxLength={200}
        value={email}
        onChangeText={setEmail}
        accessibilityLabel="Your email"
        autoComplete="email"
        autoCapitalize="none"
      />
      <TextInput
        style={[styles.input, { color: palette.text, borderColor: palette.inputBorder, backgroundColor: palette.inputBg }]}
        placeholder="Role (user or caregiver)"
        placeholderTextColor={palette.textSecondary}
        maxLength={30}
        value={role}
        onChangeText={setRole}
        accessibilityLabel="Your role"
      />
      <TextInput
        style={[styles.input, { height: 120, color: palette.text, borderColor: palette.inputBorder, backgroundColor: palette.inputBg }]}
        multiline
        numberOfLines={5}
        placeholder="Your Feedback"
        placeholderTextColor={palette.textSecondary}
        maxLength={5000}
        value={feedback}
        onChangeText={setFeedback}
        accessibilityLabel="Your feedback"
        textAlignVertical="top"
      />

      {submitting ? (
        <ActivityIndicator size="large" color={palette.primary} />
      ) : (
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: palette.primary }]}
          onPress={submitFeedback}
          accessibilityRole="button"
          accessibilityLabel="Submit feedback"
        >
          <Ionicons name="send-outline" size={20} color="#FFF" />
          <Text style={[styles.submitText, { color: palette.buttonText }]}>Submit</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  offlineNote: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 10, borderRadius: 8, borderWidth: 1, marginBottom: 12,
  },
  offlineText: { fontSize: 13, flex: 1 },
  input: {
    borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 16,
  },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 14, borderRadius: 8, gap: 8, marginTop: 8,
  },
  submitText: { color: '#FFF', fontSize: 18, fontWeight: '600' },
});
