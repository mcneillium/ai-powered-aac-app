const { withAndroidManifest } = require('expo/config-plugins');

// CAMERA implies a rear camera and autofocus unless both are explicitly
// optional. Users can communicate without granting any camera permission.
module.exports = config => withAndroidManifest(config, mod => {
  const manifest = mod.modResults.manifest;
  const features = manifest['uses-feature'] || [];
  for (const name of ['android.hardware.camera', 'android.hardware.camera.autofocus']) {
    let feature = features.find(f => f.$['android:name'] === name);
    if (!feature) {
      feature = { $: { 'android:name': name } };
      features.push(feature);
    }
    feature.$['android:required'] = 'false';
  }
  manifest['uses-feature'] = features;
  return mod;
});
