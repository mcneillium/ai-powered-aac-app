/* eslint-env node */
// Synthetic stress probes only. Never read device profiles or user data.
// node scripts/eval/scenarios.js
const assert = require('node:assert/strict');
const { requireSrc, loadSeedCorpus, loadPersonas, loadBoard } = require('./lib');
const { tokenize } = requireSrc('services/prediction/tokenize.js');
const { createPredictor } = requireSrc('services/prediction/predictor.js');
const base = require('../../src/services/prediction/baseModel.json');
const ranker = require('../../src/services/prediction/rankerWeights.json');
const board = loadBoard();
const seed = loadSeedCorpus();
const adapt = ['Ask Niamh now', 'Niamh likes tea', 'I want my metronome', 'We can ring Niamh', 'I need extra time'];
const scenarios = {
  short: ['Pause please', 'Wait there', 'More time please'],
  names: ['Please ring Niamh', 'I need Niamh now', 'Where is Eleri'],
  negation: ["I don't need extra time", 'I did not ask Niamh', 'That is not mine'],
  refusal: ['No more tea please', 'Stop asking me', 'I refuse that'],
  uncommon: ['Pass my metronome', 'The clarinet reed snapped', 'Fetch the nebuliser'],
  noisy: ['I neeed my metronome', 'Plese ring Niamh', 'I dont want tht'],
};
const key = text => tokenize(text).join(' ');
const known = new Set([...seed.map(s => s.key), ...loadPersonas().flatMap(p => p.sentences.map(key)), ...adapt.map(key)]);
const probes = Object.values(scenarios).flat().map(key);
assert.equal(new Set(probes).size, probes.length);
for (const sentence of probes) assert(!known.has(sentence), 'Synthetic train/test overlap');

// Four-gram Stupid Backoff with alpha=.4, or a frequency baseline (order=1).
function backoff(order, personal) {
  const rows = new Map();
  const history = (ctx, n) => n ? ['<s>', ...ctx].slice(-n).join(' ') : '';
  function add(ctx, word, weight) {
    for (let n = 0; n < Math.min(order, ctx.length + 2); n++) {
      const h = history(ctx, n);
      if (!rows.has(h)) rows.set(h, { counts: new Map(), total: 0 });
      const row = rows.get(h);
      row.counts.set(word, (row.counts.get(word) || 0) + weight);
      row.total += weight;
    }
  }
  function train(text, weight) {
    const words = tokenize(text);
    words.forEach((w, i) => add(words.slice(0, i), w, weight));
  }
  seed.forEach(s => train(s.text, 1));
  for (const word of base.vocab) {
    if (word !== '<s>' && !rows.get('').counts.has(word)) {
      rows.get('').counts.set(word, 0.5);
      rows.get('').total += 0.5;
    }
  }
  if (personal) adapt.forEach(s => train(s, 8));
  return ctx => {
    const scores = new Map();
    let multiplier = 1;
    for (let n = Math.min(order - 1, ctx.length + 1); n >= 0; n--) {
      const row = rows.get(history(ctx, n));
      if (row) for (const [w, count] of row.counts) {
        if (!scores.has(w)) scores.set(w, multiplier * count / row.total);
      }
      multiplier *= 0.4;
    }
    return [...scores].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, 3).map(([w]) => w);
  };
}

function engine(personal, rerank) {
  const p = createPredictor({ base, learningEnabled: personal, now: () => 1e10, ranker: rerank ? ranker : null });
  if (personal) adapt.forEach(s => p.learnFromSpokenSentence(s));
  return ctx => p.predict(ctx, { k: 3 }).map(r => r.word);
}

function measure(predict) {
  let words = 0, first = 0, hits = 0, boardOnly = 0, selections = 0, scan = 0;
  const byScenario = {};
  const calls = [];
  for (const [scenario, texts] of Object.entries(scenarios)) {
    let count = 0;
    for (const text of texts) {
      const tokens = tokenize(text);
      tokens.forEach((word, i) => {
        const ctx = tokens.slice(0, i);
        calls.push(ctx);
        const rank = predict(ctx).indexOf(word);
        const cost = board.location.has(word) ? (board.location.get(word) === 'home' ? 1 : 2) : word.length + 1;
        words++;
        boardOnly += cost;
        // On every tenth hit simulate a wrong neighbouring chip, Undo, then the correct chip.
        if (rank >= 0) {
          hits++;
          count++;
          if (!rank) first++;
          const mistake = hits % 10 === 0;
          selections += mistake ? 3 : 1;
          scan += rank + 1 + (mistake ? ((rank + 1) % 3) + 1 + 4 : 0);
        } else {
          selections += cost;
          scan += 3;
        }
      });
    }
    byScenario[scenario] = count;
  }
  const timings = [];
  for (let i = 0; i < 25; i++) for (const ctx of calls) {
    const start = process.hrtime.bigint();
    predict(ctx);
    if (i >= 5) timings.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  timings.sort((a, b) => a - b);
  const ms = q => timings[Math.floor(timings.length * q)].toFixed(3);
  return { words, first, hits, boardOnly, selections, scan, p50: ms(.5), p95: ms(.95), byScenario };
}

console.log('Synthetic only. No real communication or device measurements.');
for (const personal of [false, true]) {
  for (const [name, create] of Object.entries({
    frequency: () => backoff(1, personal),
    backoff: () => backoff(4, personal),
    interpolation: () => engine(personal, false),
    shipped: () => engine(personal, true),
  })) console.log(personal ? 'adapted' : 'cold', name, JSON.stringify(measure(create())));
}
console.log('Whole-process peak RSS (KiB)', process.resourceUsage().maxRSS);
