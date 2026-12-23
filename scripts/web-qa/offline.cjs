// Serve web-build at 127.0.0.1:8195. From a Playwright CLI session run
// playwright-cli run-code --filename=scripts/web-qa/offline.cjs
// Uses a disposable profile. Reports origins only, never URLs or input.
async page => {
  const context = await page.context().browser().newContext({ viewport: { width: 360, height: 740 } });
  try {
    const p = await context.newPage();
    const origin = 'http://127.0.0.1:8195';
    const hosts = new Set();
    const errors = [];
    context.on('request', req => hosts.add(new URL(req.url()).origin));
    p.on('pageerror', err => errors.push(err.name));
    const button = name => p.getByRole('button', { name, exact: true });
    const choose = async (name, direction = 'Tab', limit = 80) => {
      const target = button(name);
      await target.waitFor({ timeout: 4500 });
      for (let steps = 0; steps <= limit; steps++) {
        if (await target.evaluate(el => el === document.activeElement)) {
          await p.keyboard.press('Enter');
          return steps;
        }
        await p.keyboard.press(direction);
      }
      throw new Error('Keyboard could not reach ' + name);
    };

    await p.goto(origin);
    await button('Start talking').waitFor();
    const welcomeMs = await p.evaluate(() => performance.now());
    await choose('Start talking', 'Tab', 12);
    await p.evaluate(async () => {
      await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Cache not ready')), 15000))]);
    });
    await context.setOffline(true);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await button('Say I need. starter').waitFor();
    const offlineBoardMs = await p.evaluate(() => performance.now());
    await choose('Say I need. starter');
    await choose('Say help. verb');
    await choose('Delete last word', 'Shift+Tab');
    await choose('Undo last change to the sentence');
    await choose('Show sentence on full screen for your conversation partner');
    const backSteps = await choose('Back to board', 'Tab', 12);
    await choose('Help me explain', 'Shift+Tab');
    const closeSteps = await choose('Close Help me explain', 'Tab', 12);
    await button('Speak message: I need help').waitFor({ timeout: 4000 });
    if (errors.length || hosts.size !== 1 || !hosts.has(origin)) throw new Error('Unexpected network destination or script error');
    return { welcomeMs, offlineBoardMs, backSteps, closeSteps, hosts: [...hosts], errors };
  } finally {
    await context.close();
  }
}
