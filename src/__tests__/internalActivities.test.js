jest.mock('expo/config-plugins', () => ({ withAndroidManifest: jest.fn() }));
const { restrictActivities } = require('../../plugins/withInternalActivities');

test('restricts dependency activities without changing the launcher or crop flow', () => {
  const launcher = { $: { 'android:name': '.MainActivity', 'android:exported': 'true' } };
  const picker = { $: { 'android:name': 'expo.modules.imagepicker.ExpoCropImageActivity', 'android:exported': 'false' } };
  const crop = { $: { 'android:name': 'com.canhub.cropper.CropImageActivity', 'tools:replace': 'android:theme', 'android:exported': 'true' } };
  const manifest = { $: {}, application: [{ activity: [launcher, picker, crop] }] };
  restrictActivities(manifest);
  restrictActivities(manifest);
  expect(manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
  expect(launcher.$['android:exported']).toBe('true');
  expect(picker.$['android:exported']).toBe('false');
  expect(crop.$['tools:replace']).toBe('android:theme,android:exported');
  expect(crop.$['android:exported']).toBe('false');
  expect(manifest.application[0].activity).toHaveLength(4);
  expect(manifest.application[0].activity[3].$).toEqual({
    'android:name': 'androidx.compose.ui.tooling.PreviewActivity',
    'android:exported': 'false',
    'tools:replace': 'android:exported',
  });
});
