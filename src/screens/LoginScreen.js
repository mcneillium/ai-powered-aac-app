// src/screens/LoginScreen.js
// Email/password login with password reset support.
// Navigates back to main app on success.

import React, { useState } from 'react';
import {
  Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform,
} from 'react-native';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth, isFirebaseAvailable } from '../../firebaseConfig';
import CloudUnavailableNotice from '../components/CloudUnavailableNotice';
import { logEvent } from '../utils/enhancedLogger';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { tryAccountAction } from '../services/accountDeletionBarrier';
import { useSettings } from '../contexts/SettingsContext';
import { getPalette, brand, radii, spacing } from '../theme';
import logo from '../../assets/branding/logo/brand-mark-256.png';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function friendlyAuthError(code) {
  switch (code) {
    case 'auth/user-not-found': return 'No account found with this email.';
    case 'auth/wrong-password': return 'Incorrect password. Try again or reset it below.';
    case 'auth/invalid-email': return 'Please enter a valid email address.';
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed': return 'Network error. Check your connection and try again.';
    case 'auth/invalid-credential': return 'Incorrect email or password.';
    case 'app/unavailable': return 'Accounts are not available in this version of the app. You can keep communicating without an account.';
    default: return 'Login failed. Please check your details and try again.';
  }
}

// Login and Signup share a nested navigator. Only the active form may
// dismiss the parent modal, even when both forms observe the same sign-in.
export function useAuthModal(navigation) {
  const { user } = useAuth();
  const focused = useIsFocused();
  const closed = React.useRef(false);
  const [dismissed, setDismissed] = useState(false);
  const signedIn = !!((user && !user.isAnonymous) || (auth?.currentUser && !auth.currentUser.isAnonymous));
  const dismiss = React.useCallback(() => {
    if (closed.current || !navigation.isFocused()) return;
    setDismissed(true);
    const modal = navigation.getParent();
    if (modal?.canGoBack()) {
      closed.current = true;
      modal.goBack();
    }
  }, [navigation]);
  React.useEffect(() => {
    if (signedIn && focused) dismiss();
  }, [signedIn, focused, dismiss]);

  // Read Firebase again at submit time. Its observer can lag by a render.
  const stale = () => {
    if (!signedIn && (!auth?.currentUser || auth.currentUser.isAnonymous)) return false;
    dismiss();
    return true;
  };
  return { signedIn: signedIn || dismissed, stale, dismiss };
}

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation();
  const { signedIn, stale, dismiss } = useAuthModal(navigation);
  const { settings } = useSettings();
  const palette = getPalette(settings.theme, settings.boardLayout);

  const handleLogin = async () => {
    if (stale()) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      Alert.alert('Missing Fields', 'Please enter your email and password.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    const release = tryAccountAction();
    if (!release) {
      Alert.alert('Account busy', 'Wait for the current account change to finish.');
      return;
    }
    setLoading(true);
    try {
      if (!isFirebaseAvailable()) throw Object.assign(new Error('unavailable'), { code: 'app/unavailable' });
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
      dismiss();
      // Do not log the email address — logs sync to Firebase and must not hold PII.
      logEvent('User logged in');
    } catch (error) {
      logEvent('Login error', { error: error.code });
      Alert.alert('Login Failed', friendlyAuthError(error.code));
    } finally {
      release();
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (stale()) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      Alert.alert('Enter Email', 'Type your email address above, then tap Reset Password.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    try {
      if (!isFirebaseAvailable()) throw Object.assign(new Error('unavailable'), { code: 'app/unavailable' });
      await sendPasswordResetEmail(auth, trimmedEmail);
      Alert.alert(
        'Reset Email Sent',
        `If an account exists for ${trimmedEmail}, a password reset link has been sent. Check your inbox.`
      );
    } catch (error) {
      // Don't reveal if email exists or not for security
      Alert.alert(
        'Reset Email Sent',
        'If an account exists for this email, a password reset link has been sent.'
      );
    }
  };

  if (signedIn) return null;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel={`${brand.name} logo`} />
      <Text style={[styles.title, { color: palette.text }]}>Log In</Text>
      <Text style={[styles.subtitle, { color: palette.textSecondary }]}>{brand.tagline}</Text>
      <CloudUnavailableNotice />

      <TextInput
        style={[styles.input, { borderColor: palette.inputBorder, color: palette.text, backgroundColor: palette.inputBg }]}
        placeholder="Email"
        placeholderTextColor={palette.textSecondary}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
        accessibilityLabel="Email input"
        returnKeyType="next"
      />

      <TextInput
        style={[styles.input, { borderColor: palette.inputBorder, color: palette.text, backgroundColor: palette.inputBg }]}
        placeholder="Password"
        placeholderTextColor={palette.textSecondary}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        value={password}
        onChangeText={setPassword}
        accessibilityLabel="Password input"
        returnKeyType="go"
        onSubmitEditing={handleLogin}
      />

      {loading ? (
        <ActivityIndicator size="large" color={palette.primary} style={styles.loader} />
      ) : (
        <TouchableOpacity
          style={[styles.button, { backgroundColor: palette.primary }]}
          onPress={handleLogin}
          accessibilityRole="button"
          accessibilityLabel="Log in"
        >
          <Text style={[styles.buttonText, { color: palette.buttonText }]}>Log In</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={handlePasswordReset}
        style={styles.link}
        accessibilityRole="button"
        accessibilityLabel="Reset your password"
      >
        <Text style={[styles.linkText, { color: palette.textSecondary }]}>
          Forgot password?
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => {
          if (stale()) return;
          setEmail('');
          setPassword('');
          navigation.navigate('Signup');
        }}
        style={styles.link}
        accessibilityRole="link"
        accessibilityLabel="Navigate to sign up"
      >
        <Text style={[styles.linkText, { color: palette.primary }]}>
          Don't have an account? Sign Up
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.xl, justifyContent: 'center' },
  logo: { width: 100, height: 100, alignSelf: 'center', marginBottom: spacing.lg },
  title: { fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 4 },
  subtitle: { fontSize: 14, textAlign: 'center', marginBottom: spacing.xxl },
  input: { height: 50, borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: spacing.md, marginBottom: spacing.lg, fontSize: 16 },
  loader: { marginVertical: spacing.xl },
  button: { paddingVertical: 14, borderRadius: radii.md, alignItems: 'center', marginBottom: spacing.md },
  buttonText: { fontSize: 18, fontWeight: '600' },
  link: { marginTop: spacing.md, alignItems: 'center' },
  linkText: { fontSize: 15 },
});
