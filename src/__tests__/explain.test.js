// "Help me explain" offers rewordings; it must not change the user's meaning
// or invent content, and must never return the original as an "alternative".
import { rephraseOptions, REPAIR_PHRASES } from '../services/explain';

const contentWords = (s) => s.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').filter(Boolean);

describe('rephraseOptions', () => {
  test('empty message → no options', () => {
    expect(rephraseOptions('')).toEqual([]);
    expect(rephraseOptions('   ')).toEqual([]);
  });

  test('requests get polite and question forms that keep the object', () => {
    const opts = rephraseOptions('I want more juice');
    expect(opts.find((o) => o.id === 'polite').text).toBe('I would like more juice, please.');
    expect(opts.find((o) => o.id === 'question').text).toBe('Can I have more juice?');
  });

  test('never repeats the original', () => {
    const msg = 'Help me please';
    rephraseOptions(msg).forEach((o) => expect(o.text.toLowerCase()).not.toBe(msg.toLowerCase()));
  });

  test('every option keeps all of the user\'s content words (shorter drops only fillers)', () => {
    const msg = 'I need to go to the doctor';
    const keep = contentWords(msg).filter((w) => !['to', 'the'].includes(w));
    rephraseOptions(msg).forEach((o) => {
      const got = contentWords(o.text);
      keep.forEach((w) => expect(got).toContain(w));
    });
  });

  test('refusals can be made firmer, not softened away', () => {
    const opts = rephraseOptions('no thank you');
    expect(opts.some((o) => o.id === 'firm')).toBe(true);
    opts.forEach((o) => expect(o.text.toLowerCase()).toContain('no'));
  });

  test('repair phrases exist and are unique', () => {
    const texts = REPAIR_PHRASES.map((p) => p.text);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.length).toBeGreaterThanOrEqual(6);
  });
});

describe('repair safeguards', () => {
  test('the eight familiar phrases stay in order, followed by refusal and choice repair', () => {
    expect(REPAIR_PHRASES.slice(0, 8).map(p => p.id)).toEqual([
      'not_meant', 'try_again', 'wait', 'read', 'yes_no', 'about', 'nearly', 'show',
    ]);
    expect(REPAIR_PHRASES.slice(8, 10).map(p => p.text)).toEqual(['I disagree', 'I changed my mind']);
  });

  test.each(['No', 'Stop', 'I don’t want that', 'I want no visitors', 'Not yet', 'I refuse'])(
    'does not soften refusal or negation in %s', msg => {
      const options = rephraseOptions(msg);
      expect(options.length).toBeGreaterThan(0);
      options.forEach(option => expect(option.text).toContain(msg));
      expect(options.some(o => ['polite', 'question'].includes(o.id))).toBe(false);
    });

  test.each(['I am very cold', 'I just need help', 'I really need a break', 'It is a long way'])(
    'preserves intensity and grammar for %s', msg => {
      rephraseOptions(msg).forEach(o => expect(o.text).toContain(msg));
    });

  test('preserves questions and avoids turning actions into objects', () => {
    rephraseOptions('Are you OK?').forEach(o => expect(o.text).toContain('Are you OK?'));
    expect(rephraseOptions('I want to leave').some(o => o.text.includes('have to leave'))).toBe(false);
    expect(rephraseOptions('I want you to wait').some(o => o.id === 'question')).toBe(false);
    expect(rephraseOptions('???')).toEqual([]);
  });
});
