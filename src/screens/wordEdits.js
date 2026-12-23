import { Alert } from 'react-native';
import { removeTilePhoto } from '../services/tilePhotoStore';
import { removeCustomVocabItem } from '../services/customVocabStore';

export function reportWordSaveFailure() {
  Alert.alert('Word not saved', 'Check your device storage and try again. Your existing board has been kept.');
}

async function removePhoto(id) {
  try {
    await removeTilePhoto(id);
  } catch {
    Alert.alert('Photo removal incomplete', 'The word was removed. Its picture may still be on this phone.', [
      { text: 'Close', style: 'cancel' },
      { text: 'Retry', onPress: () => removePhoto(id) },
    ]);
  }
}

export async function removeWordAndPhoto(id, refresh) {
  try {
    if (!await removeCustomVocabItem(id)) return;
  } catch {
    Alert.alert('Word not removed', 'Check your device storage and try again. The picture has been kept.');
    return;
  }
  await removePhoto(id);
  await refresh();
}
