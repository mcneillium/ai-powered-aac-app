import { Alert } from 'react-native';
import { removeWordAndPhoto } from '../screens/wordEdits';
import { removeCustomVocabItem } from '../services/customVocabStore';
import { removeTilePhoto } from '../services/tilePhotoStore';

jest.mock('../services/customVocabStore', () => ({ removeCustomVocabItem: jest.fn() }));
jest.mock('../services/tilePhotoStore', () => ({ removeTilePhoto: jest.fn() }));

test('failed word deletion preserves the photo, then unlink can be retried separately', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const refresh = jest.fn();
  try {
    removeCustomVocabItem.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(true);
    removeTilePhoto.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
    await removeWordAndPhoto('123', refresh);
    expect(removeTilePhoto).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    await removeWordAndPhoto('123', refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
    const actions = alert.mock.calls[1][2];
    await actions.find(action => action.text === 'Retry').onPress();
    expect(removeTilePhoto).toHaveBeenCalledTimes(2);
    expect(removeCustomVocabItem).toHaveBeenCalledTimes(2);
  } finally { alert.mockRestore(); }
});
