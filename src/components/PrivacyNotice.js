import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { isFirebaseAvailable } from '../../firebaseConfig';
import { brand } from '../theme';

export default function PrivacyNotice({ palette }) {
  const [expanded, setExpanded] = useState(false);
  const section = (title, body) => (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>{title}</Text>
      <Text selectable style={[styles.body, { color: palette.text }]}>{body}</Text>
    </View>
  );
  return (
    <View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(value => !value)}
        style={styles.toggle}
      >
        <Text style={[styles.heading, { color: palette.primary }]}>
          {expanded ? 'Hide privacy information' : 'Privacy and your data'}
        </Text>
      </TouchableOpacity>
      {expanded && (
        <View>
          {section('On this device', 'Voice can save words, photos, drafts, history, favourites and settings here. Anyone using this installation may see them. Personal learning uses messages you choose to speak. Review your learning choice in Settings.')}
          {section('Suggestions and camera', 'Word suggestions run on this device. Voice does not send your draft, recent phrases or photos to online AI services.')}
          {section('Speech and sharing', 'Your speech engine receives the text you ask it to say. Check its settings for offline voices. Board exports can include words and photos. Other people may keep copies you share. Online symbol searches can send words and image requests to ARASAAC.')}
          {isFirebaseAvailable() ? (
            <>
              {section('Accounts and feedback', 'Google Firebase handles sign-in, account details, synced settings and technical activity. When you tap Submit while online, Voice sends your feedback and role with your account ID and any contact details you enter. Earlier unsent feedback stays on this device. Leave private messages out of feedback.')}
              {section('Earlier words', 'You can review saved words from your own account. Words you choose to recover are copied onto this device without photos. Anyone using this installation can see them.')}
            </>
          ) : section('Accounts unavailable', 'This version cannot open an earlier cloud account or delete it in the app. Keep access to your earlier device and any saved boards.')}
          {section('Removing data', 'In Me, choose “Delete my words and messages” to clear local communication data. Earlier cloud copies and your account are separate. Remove exports and backups separately.')}
          {section('Privacy questions or account deletion', 'Contact ' + brand.supportEmail + ' from the email address you used for Voice. Never send a password, a board or a private conversation.')}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: 48, justifyContent: 'center', paddingVertical: 12 },
  section: { marginBottom: 18 },
  heading: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 16, marginTop: 5 },
});
