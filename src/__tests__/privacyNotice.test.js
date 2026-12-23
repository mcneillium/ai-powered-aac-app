import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TouchableOpacity, Linking } from 'react-native';
import { brand } from '../theme';
import PrivacyNotice from '../components/PrivacyNotice';
import { isFirebaseAvailable } from '../../firebaseConfig';

jest.mock('../../firebaseConfig', () => ({ isFirebaseAvailable: jest.fn() }));

test.each([true, false])('privacy details are readable offline with cloud available = %s', async available => {
  isFirebaseAvailable.mockReturnValue(available);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  let tree;
  try {
    await act(async () => { tree = TestRenderer.create(<PrivacyNotice palette={{}} />); });
    const button = () => tree.root.findByType(TouchableOpacity).props;
    expect(button().accessibilityState.expanded).toBe(false);
    await act(async () => button().onPress());
    expect(button().accessibilityState.expanded).toBe(true);
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('Delete my words and messages');
    expect(text).toContain('ARASAAC');
    expect(brand.supportEmail).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(text).toContain(brand.supportEmail);
    expect(text.includes('Accounts unavailable')).toBe(!available);
    expect(text).toContain('Word suggestions run on this device');
    expect(text).not.toContain('Optional online tools');
    await act(async () => button().onPress());
    expect(JSON.stringify(tree.toJSON())).not.toContain(brand.supportEmail);
    expect(open).not.toHaveBeenCalled();
  } finally {
    open.mockRestore();
    await act(async () => tree?.unmount());
  }
});
