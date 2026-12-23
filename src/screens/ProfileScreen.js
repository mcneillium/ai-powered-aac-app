// src/screens/ProfileScreen.js
// Shows user profile when logged in, or login prompt for guest users.
// Includes account deletion for Play Store compliance.

import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator,
} from 'react-native';
import { logOut, confirmDeleteAccount } from '../services/accountActions';
import CloudUnavailableNotice from '../components/CloudUnavailableNotice';
import { useNavigation } from '@react-navigation/native';
import { useSettings } from '../contexts/SettingsContext';
import { recoveryAvailable } from '../services/wordRecovery';
import { useAuth } from '../contexts/AuthContext';
import { getPalette, shadows, radii, spacing } from '../theme';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';

export default function ProfileScreen() {
  const { settings, loading: settingsLoading } = useSettings();
  const { user, accountBusy } = useAuth();
  const navigation = useNavigation();
  const palette = getPalette(settings.theme, settings.boardLayout);
  // Treat anonymous sessions restored from earlier versions as guests.
  const account = user && !user.isAnonymous ? user : null;

  const handleLogout = logOut;
  const handleDeleteAccount = () => confirmDeleteAccount(account);

  if (settingsLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  const initials = account?.email ? account.email[0].toUpperCase() : '?';

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.container}>
      <View style={[styles.profileCard, { backgroundColor: palette.cardBg, ...shadows.card }]}>
        <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
          <Text style={[styles.avatarText, { color: palette.buttonText }]}>{initials}</Text>
        </View>
        <Text style={[styles.name, { color: palette.text }]}>
          {account ? 'Welcome!' : 'Guest Mode'}
        </Text>
        <Text style={[styles.email, { color: palette.textSecondary }]}>
          {account?.email || 'Sign in to sync presentation settings or recover earlier words'}
        </Text>
      </View>
      {!accountBusy && recoveryAvailable(account) && (
        <TouchableOpacity style={[styles.actionButton, { backgroundColor: palette.primary, flex: 0, minHeight: 48 }]}
          accessibilityRole="button" onPress={() => navigation.navigate('RecoverWords')}>
          <Text style={[styles.actionText, { color: palette.buttonText }]}>Recover earlier words</Text>
        </TouchableOpacity>
      )}
      <CloudUnavailableNotice />

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: palette.primary }]}
          onPress={() => navigation.navigate('Settings')}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
        >
          <MaterialIcons name="settings" size={20} color={palette.buttonText} />
          <Text style={[styles.actionText, { color: palette.buttonText }]}>Settings</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: palette.accent }]}
          onPress={() => navigation.navigate('Insights')}
          accessibilityRole="button"
          accessibilityLabel="View communication insights"
        >
          <MaterialIcons name="insights" size={20} color={palette.buttonText} />
          <Text style={[styles.actionText, { color: palette.buttonText }]}>Insights</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.actions, { marginTop: spacing.sm }]}>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: palette.info }]}
          onPress={() => navigation.navigate('VocabManager')}
          accessibilityRole="button"
          accessibilityLabel="Manage custom vocabulary"
        >
          <MaterialIcons name="library-add" size={20} color={palette.buttonText} />
          <Text style={[styles.actionText, { color: palette.buttonText }]}>Vocabulary</Text>
        </TouchableOpacity>

        {accountBusy ? <ActivityIndicator color={palette.primary} /> : account ? (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: palette.danger }]}
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="Log out"
          >
            <MaterialIcons name="logout" size={20} color={palette.buttonText} />
            <Text style={[styles.actionText, { color: palette.buttonText }]}>Log Out</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: palette.info }]}
            onPress={() => navigation.navigate('Login')}
            accessibilityRole="button"
            accessibilityLabel="Sign in to sync data"
          >
            <MaterialIcons name="login" size={20} color={palette.buttonText} />
            <Text style={[styles.actionText, { color: palette.buttonText }]}>Sign In</Text>
          </TouchableOpacity>
        )}
      </View>

      {account && !accountBusy && (
        <TouchableOpacity
          style={styles.deleteLink}
          onPress={handleDeleteAccount}
          accessibilityRole="button"
          accessibilityLabel="Delete your account permanently"
        >
          <Text style={[styles.deleteLinkText, { color: palette.danger }]}>Delete Account</Text>
        </TouchableOpacity>
      )}

      <StatusBar style={settings.theme === 'dark' || settings.theme === 'highContrast' ? 'light' : 'dark'} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: spacing.xl, justifyContent: 'center', alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  profileCard: {
    width: '100%',
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  avatar: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg },
  avatarText: { fontSize: 32, fontWeight: 'bold' },
  name: { fontSize: 20, fontWeight: '600', marginBottom: 4 },
  email: { fontSize: 16, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginHorizontal: spacing.sm,
    borderRadius: radii.sm,
  },
  actionText: { marginLeft: spacing.sm, fontSize: 16, fontWeight: '500' },
  deleteLink: { marginTop: spacing.xxl, padding: spacing.sm },
  deleteLinkText: { fontSize: 14 },
});
