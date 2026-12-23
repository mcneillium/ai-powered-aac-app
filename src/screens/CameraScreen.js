import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useSettings } from '../contexts/SettingsContext';
import { getPalette, radii, spacing } from '../theme';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';

export default function CombinedImageScreen() {
  const { settings, loading: settingsLoading } = useSettings();
  const [cameraPerm, requestPerm] = useCameraPermissions();
  const [selected, setSelected] = useState(null);
  const [openCam, setOpenCam] = useState(false);
  const cameraRef = useRef(null);

  const palette = getPalette(settings.theme, settings.boardLayout);

  const pickImage = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.5 });
      if (!res.canceled) {
        setSelected(res.assets[0].uri);
      }
    } catch {
      Alert.alert('Could not open gallery', 'Please try again.');
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.5 });
      setOpenCam(false);
      setSelected(photo.uri);
    } catch {
      setOpenCam(false);
      Alert.alert('Could not take photo', 'Please try again.');
    }
  };

  const openCamera = async () => {
    // Ask for permission (again) at the point of use; expo returns the
    // cached result if already decided.
    let perm = cameraPerm;
    if (!perm?.granted) {
      try {
        perm = await requestPerm();
      } catch {
        perm = null;
      }
    }
    if (!perm?.granted) {
      Alert.alert(
        'Camera permission needed',
        'Voice needs camera access to take a photo. You can allow it in your device settings.'
      );
      return;
    }
    setOpenCam(true);
  };

  if (settingsLoading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: palette.background }]} contentContainerStyle={styles.scrollContent}>
      {openCam ? (
        <View style={styles.cameraContainer}>
          <CameraView style={styles.camera} ref={cameraRef} />
          <TouchableOpacity
            onPress={takePicture}
            style={[styles.fab, { bottom: 30, backgroundColor: palette.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
          >
            <MaterialIcons name="camera" size={28} color={palette.buttonText} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setOpenCam(false)}
            style={[styles.fab, { top: 30, right: 20, bottom: 'auto', backgroundColor: palette.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Close camera"
          >
            <MaterialIcons name="close" size={28} color={palette.buttonText} />
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <Text style={[styles.note, { color: palette.text }]}>
            Take a photo or choose one to show someone. Voice keeps the preview on this device.
          </Text>

          {/* Capture buttons */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity style={styles.actionButton} onPress={openCamera}
              accessibilityRole="button" accessibilityLabel="Open camera">
              <MaterialIcons name="photo-camera" size={32} color={palette.primary} />
              <Text style={[styles.actionText, { color: palette.text }]}>Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={pickImage}
              accessibilityRole="button" accessibilityLabel="Pick from gallery">
              <MaterialIcons name="photo-library" size={32} color={palette.primary} />
              <Text style={[styles.actionText, { color: palette.text }]}>Gallery</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {selected && !openCam && (
        <View style={styles.previewContainer}>
          <Image source={{ uri: selected }} style={styles.preview} resizeMode="contain" accessible accessibilityLabel="Selected photo" />
          <TouchableOpacity
            style={[styles.clear, { backgroundColor: palette.primary }]}
            onPress={() => setSelected(null)}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <Text style={{ color: palette.buttonText, fontSize: 18 }}>Close photo</Text>
          </TouchableOpacity>
        </View>
      )}
      <StatusBar style={settings.theme === 'dark' ? 'light' : 'dark'} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 80 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  cameraContainer: { height: 400 },
  camera: { flex: 1 },
  fab: { position: 'absolute', alignSelf: 'center', padding: 16, borderRadius: 32 },
  note: { fontSize: 18, margin: spacing.lg, textAlign: 'center' },
  clear: { padding: 16, marginTop: spacing.md, borderRadius: radii.md },
  actionsContainer: { flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.xl },
  actionButton: { alignItems: 'center' },
  actionText: { marginTop: 8, fontSize: 16 },
  previewContainer: { alignItems: 'center', marginTop: spacing.lg, paddingHorizontal: spacing.lg },
  preview: { width: '100%', height: 320, borderRadius: radii.md },
});
