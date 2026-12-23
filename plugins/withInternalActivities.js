const { withAndroidManifest } = require('expo/config-plugins');

// Libraries declare these activities for their own UI. Voice has no public
// crop or preview entry point. Preserve explicit same-app launches.
const internalActivities = [
  'com.canhub.cropper.CropImageActivity',
  'androidx.compose.ui.tooling.PreviewActivity',
];

function restrictActivities(manifest) {
  const application = manifest.application[0];
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  const activities = application.activity || (application.activity = []);
  for (const name of internalActivities) {
    let activity = activities.find(item => item.$['android:name'] === name);
    if (!activity) {
      activity = { $: { 'android:name': name } };
      activities.push(activity);
    }
    const attrs = activity.$;
    attrs['android:exported'] = 'false';
    const replace = (attrs['tools:replace'] || '').split(',').map(s => s.trim()).filter(Boolean);
    attrs['tools:replace'] = [...new Set([...replace, 'android:exported'])].join(',');
  }
}

module.exports = config => withAndroidManifest(config, mod => {
  restrictActivities(mod.modResults.manifest);
  return mod;
});
module.exports.restrictActivities = restrictActivities;
