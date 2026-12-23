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
  await tap('Type with the keyboard');
  await requireNode('Type your message');
  const text = 'please wait while I finish my message and give me time to choose my own words before we start again';
  for (const segment of text.match(/.{1,12}/g)) {
    sh('input text '+segment.replaceAll(' ', '%s'));
    await d.sleep(450);
  }
  const entry = await requireNode('Type your message');
  if (entry.text !== text) throw new Error('Input not ready, typed length '+entry.text?.length);
  await d.sleep(800);
  const ime = sh('dumpsys input_method');
  if (/mInputShown=true|mIsInputViewShown=true|isInputViewShown=true/i.test(ime)) {
    sh('input keyevent KEYCODE_BACK');
    await d.sleep(1000);
  }
  await capture('keyboard-dismissed', 'Add to message');
  await tap('Add to message');
  if (await d.find('Add to message', {timeout: 900})) await tap('Add to message');
  await capture('typed-board', 'Message: '+text);
  const speak = 'Speak message: '+text;
  const target = await requireNode(speak);
  d.note('Default speech provider present: '+!/^(null|)$/.test(sh('settings get secure tts_default_synth').trim()));
  const checkAudio = () => /state:started/i.test(d.audioPlayers());
  const silentBefore = !checkAudio();
  const firstStart = Date.now();
  await d.tap(target, {wait: 50});
  let active = false;
  for(let i=0;i<12;i++){
    if(checkAudio()){active=true;break;}
    await d.sleep(80);
  }
  if(active && silentBefore) timings.firstPlayerMs = Date.now()-firstStart;
  const nodes = await d.dump();
  const stop = nodes.find(n=>n.label==='Stop speaking' && n.package===d.PKG);
  if (stop) {
    d.screenshot('stop-target');
    await d.tap(stop);
    await requireNode(speak);
    await d.sleep(500);
    d.check('stop', !checkAudio(), 'Stop visible, tapped, control returned to Speak and no started player detected');
  } else {
    d.note('No Stop target observed');
    await d.sleep(2400);
    d.screenshot('speech-fallback');
  }
  d.note('Audio player activity observed after Speak: '+active+'. No listening claim.');
  await tap('Saved and recent messages');
  await requireNode('Repeat last message: '+text);
  const repeatStart = Date.now();
  await d.tap('Repeat last message: '+text,{wait:50});
  for(let i=0;i<16;i++){
    if(checkAudio()){timings.repeatPlayerMs = Date.now()-repeatStart;break;}
    await d.sleep(100);
  }
  sh('input keyevent KEYCODE_HOME');
  await d.sleep(1700);
  d.check('background',!checkAudio(),'No active player detected after interruption');
  d.launch();
  await capture('returned','Message: '+text);
  await tap(show);
  await capture('show-long','Message: '+text);
  await tap('Back to board');
  await requireNode(speak);
  d.check('silent-return',!checkAudio(),'No replay detected and long message intact');
}

smoke().catch(error => {
  d.check('journey', false, error.message);
  try { d.screenshot('failure'); } catch { /* emulator may have stopped */ }
}).finally(() => {
  d.note('Timings include ADB and UIAutomator polling overhead.');
  fs.writeFileSync(path.join(d.OUT, 'timings.json'), JSON.stringify(timings, null, 2));
  if (d.saveResults()) process.exitCode = 1;
});
