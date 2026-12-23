/* eslint-env node */
// Disposable GitHub-hosted emulators only. No credentials or production package.
const d = require('./drv');
const fs = require('fs');
const path = require('path');
const RUN = process.env.RUN;
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.VOICE_RUNNER !== 'github-hosted' ||
    process.env.SERIAL !== 'emulator-5554' || !/^api-(24|35|36)$/.test(RUN) ||
    d.sh('getprop ro.kernel.qemu').trim() !== '1' ||
    d.sh('getprop ro.build.version.sdk').trim() !== RUN.slice(4)) {
  throw new Error('Expected the disposable hosted runner emulator');
}

const timings = { firstLaunch: RUN === 'api-35' ? 'previous' : 'candidate' };
const message = 'Message: I need help';
const show = 'Show sentence on full screen for your conversation partner';
async function requireNode(label, timeout = 25000) {
  const hit = await d.find(label, { timeout });
  if (!hit || hit.package !== d.PKG || hit.y2 <= hit.y1) throw new Error('Missing control: ' + label);
  return hit;
}
async function tap(label) {
  const control = await requireNode(label);
  if (control.enabled !== 'true') throw new Error('Disabled control: ' + label);
  await d.tap(control);
}
async function capture(name, label) {
  await requireNode(label);
  d.screenshot(name);
  d.check(name, true, String(label));
}

async function smoke() {
  const { sh } = d;
  if (RUN !== 'api-24') sh('cmd connectivity airplane-mode enable');
  else {
    // Android 7 protects the platform airplane broadcast. Use Settings.
    sh('am start -W -a android.settings.AIRPLANE_MODE_SETTINGS');
    if (sh('settings get global airplane_mode_on').trim() !== '1') {
      await d.tap(/^Airplane mode$/i, { timeout: 20000 });
    }
    sh('input keyevent KEYCODE_HOME');
  }
  // The API 24 AOSP image has no Wi-Fi service. Verify radio state and
  // default connectivity independently instead of invoking an absent service.
  if (RUN !== 'api-24') {
    sh('svc wifi disable');
    sh('svc data disable');
  }
  await d.sleep(2500);
  if (sh('settings get global airplane_mode_on').trim() !== '1') throw new Error('Airplane mode failed');
  if (sh('settings get global wifi_on').trim() === '1') throw new Error('Wi-Fi still on');
  // New virtual devices may bring up Ethernet during boot. Wait for
  // ConnectivityService to release the previous default before launching.
  for (let attempt = 0; ; attempt++) {
    const network = sh('dumpsys connectivity');
    const active = network.match(/^\s*Active default network:\s*(\S+)/im)?.[1];
    if (active && /^(none|null|-1)$/i.test(active)) break;
    if (!active && RUN === 'api-24' && !/state: CONNECTED/.test(network)) break;
    if (attempt === 3 && RUN !== 'api-24') {
      const help = sh('cmd ethernet help 2>&1 || true');
      const option = help.split('\n').find(line => line.includes('set-ethernet-enabled'));
      if (option) {
        const off = option.includes('false') ? 'false' : 'disabled';
        sh('cmd ethernet set-ethernet-enabled ' + off);
      }
    }
    if (attempt === 20) {
      const kinds = [...new Set(network.match(/\b(?:ETHERNET|WIFI|CELLULAR|VPN)\b/g))];
      throw new Error('Default network still active ' + (active || 'unknown') + ' transports ' + kinds.join(','));
    }
    await d.sleep(1500);
  }
  d.check('airplane', true, 'Airplane mode enabled, Wi-Fi off, no active default network detected');
  const start = Date.now();
  d.launch();
  await requireNode('Close Welcome to Voice', 60000);
  timings.launchToWelcomeMs = Date.now() - start;
  d.screenshot('01-welcome');
  d.check('01-welcome', true, 'Welcome is dismissible');
  if (RUN === 'api-35') await tap(/^Child\. /);
  await tap('Close Welcome to Voice');
  await requireNode(/^Say I need\./);
  timings.launchToBoardIncludingWelcomeMs = Date.now() - start;
  await capture('02-board', /^Message is empty/);
  await requireNode(/Offline.*communication still works/i);
  d.check('offline', true, 'Offline banner displayed');
  if (RUN === 'api-35') {
    // The old app is a real checkout of master with the same isolated test
    // identity. Only the fixture version code was reduced for install -r.
    await requireNode('Child mode. Change mode');
    const visibleTiles = async () => (await d.dump())
      .filter(n => n.package === d.PKG && /^Say .+\./.test(n.label) && n.y2 > n.y1)
      .sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1)
      .map(n => n.label).slice(0, 6);
    const previousTiles = await visibleTiles();
    if (previousTiles.length < 6) throw new Error('Missing original tablet vocabulary');
    await tap(/^Say I need\./);
    await tap('Saved and recent messages');
    await tap('Save this message as a favourite');
    await capture('old-favourite', 'Remove this message from favourites');
    d.forceStop();
    const installed = d.adb(['install', '-r', process.env.UPGRADE_APK]);
    if (!installed.includes('Success')) throw new Error('Upgrade failed');
    d.launch();
    await requireNode('Saved and recent messages', 30000);
    await capture('upgraded-board', 'Child mode. Change mode');
    const upgradedTiles = await visibleTiles();
    if (JSON.stringify(previousTiles) !== JSON.stringify(upgradedTiles)) throw new Error('First six tile labels or order changed');
    d.check('positions', true, 'Child presentation and first six tile labels in visual order retained');
    await tap('Saved and recent messages');
    await capture('upgraded-favourite', 'Speak favourite: I need');
    await tap('Close Saved');
    await requireNode(/^Say I need\./);
  }
  const packagePath = sh('pm path ' + d.PKG).trim().split('\n')[0].replace(/^package:/, '');
  if (/^\/data\/app\/[A-Za-z0-9.=_+~/-]+\/base.apk$/.test(packagePath)) {
    const bytes = Number(sh('stat -c %s ' + packagePath).trim());
    if (bytes) timings.installedBaseApkBytes = bytes;
  }
  const memory = sh('dumpsys meminfo ' + d.PKG);
  const match = memory.match(/TOTAL(?: PSS:)?\s+(\d+)/);
  if (match) timings.boardPssKiB = Number(match[1]);
  await tap(/^Say I need\./);
  // On a small display help is below the initial viewport. Scroll within
  // the vocabulary list, leaving the message and its controls untouched.
  for (let attempt = 0; attempt < 4; attempt++) {
    const nodes = await d.dump();
    const help = nodes.find(n => /^Say help\./.test(n.label) && n.y2 - n.y1 > 25);
    if (help) break;
    const grid = nodes.filter(n => /^Say .+\./.test(n.label) && n.package === d.PKG && n.y2 > n.y1);
    if (!grid.length) throw new Error('No visible vocabulary');
    const bottom = Math.max(...grid.map(n => n.y2)) - 15;
    const top = Math.min(...grid.map(n => n.y1)) + 15;
    const x = grid[0].cx;
    sh('input swipe ' + [x, bottom, x, top, 700].join(' '));
    await d.sleep(700);
  }
  await tap(/^Say help\./);
  await capture('03-composed', message);
  await tap('Delete last word');
  await requireNode('Message: I need');
  await tap('Undo last change to the sentence');
  await capture('04-undo', message);
  await tap(show);
  await requireNode('Back to board');
  await capture('05-show', message);
  await tap('Back to board');
  await tap('Help me explain');
  await capture('06-repair', "Say: That's not what I meant");
  await tap("Say: That's not what I meant");
  d.note('Repair action tapped. Audio playback and human listening are not verified.');
  await tap('Close Help me explain');
  await capture('07-return', message);
  await tap('Saved and recent messages');
  await capture('07-repair-repeat', "Repeat last message: That's not what I meant");
  await tap("Repeat last message: That's not what I meant");
  await requireNode('Speak message: I need help');
  await tap('Speak message: I need help');
  const stop = await d.find('Stop speaking', { timeout: 1500 });
  if (stop) {
    await d.tap(stop);
    d.check('stop', true, 'Stop was reachable during playback');
  } else d.note('Stop not observed during this short utterance.');
  await requireNode('Speak message: I need help');
  await tap('Saved and recent messages');
  await capture('07-message-repeat', 'Repeat last message: I need help');
  await tap('Repeat last message: I need help');
  await requireNode(message);
  sh('settings put system font_scale 1.5');
  await d.sleep(6500);
  if (Number(sh('settings get system font_scale').trim()) !== 1.5) throw new Error('Font scale failed');
  await capture('08-large-text', message);
  await tap(show);
  await capture('09-large-show', 'Back to board');
  await tap('Back to board');
  await capture('10-large-return', message);
  d.forceStop();
  const restart = Date.now();
  d.launch();
  await requireNode('Help me explain', 30000);
  timings.restartToBoardMs = Date.now() - restart;
  await capture('11-restart', /^Message is empty/);
  if (RUN === 'api-35') {
    await requireNode('Child mode. Change mode');
    sh('settings put system font_scale 1.0');
    await d.sleep(4000);
    await tap('More options');
    await tap('Describe with the camera');
    await capture('12-camera', 'Open camera');
    await tap('Open camera');
    const deny = await d.find(/^(Don.t allow|Deny)$/i);
    if (!deny || !deny.package.endsWith('.permissioncontroller')) throw new Error('Missing camera permission prompt');
    await d.tap(deny);
    await d.find('Camera permission needed').then(node => {
      if (!node) throw new Error('Camera denial missing explanation');
    });
    d.screenshot('13-camera-denied');
    await d.tap(/^OK$/i);
    sh('input keyevent KEYCODE_BACK');
    await capture('14-back', 'Child mode. Change mode');
    await tap(/^Say I need\./);
    await capture('15-after-denial', 'Message: I need');
  } else {
    sh('settings put system font_scale 1.0');
    await d.sleep(4000);
    await tap('Type with the keyboard');
    await requireNode('Type your message');
    sh('input text please%swait');
    await d.sleep(1500);
    const ime = sh('dumpsys input_method');
    if (/mInputShown=true|mIsInputViewShown=true|isInputViewShown=true/i.test(ime)) {
      sh('input keyevent KEYCODE_BACK');
      await d.sleep(1000);
    }
    await capture('12-typed-actions', 'Speak the whole message including typed words');
    await tap('Add to message');
    // Android 7 may consume the first tap to blur the multiline field
    // even when the IME is hidden. Only retry in the intact Type sheet.
    if (await d.find('Add to message', { timeout: 1000 })) {
      const draft = await requireNode('Type your message');
      if (draft.text !== 'please wait') throw new Error('Typed draft changed before Add');
      d.note('Input still focused after first Add. Retrying in intact sheet.');
      await tap('Add to message');
    }
    await capture('13-added', 'Message: please wait');
    await requireNode('Speak message: please wait');
    await tap(show);
    await capture('14-typed-show', 'Message: please wait');
    await tap('Back to board');
  }
}

smoke().catch(error => {
  d.check('journey', false, error.message);
  try { d.screenshot('failure'); } catch { /* emulator may have stopped */ }
}).finally(() => {
  d.note('Timings include ADB and UIAutomator polling overhead.');
  fs.writeFileSync(path.join(d.OUT, 'timings.json'), JSON.stringify(timings, null, 2));
  if (d.saveResults()) process.exitCode = 1;
});
