// src/services/explain.js
// "Help me explain": repair phrases and alternative wordings of the current
// message. Deterministic and offline — simple, predictable rules, so the
// options never add meaning the user did not choose. Nothing here replaces
// the message: the screen previews an option and asks before replacing,
// and the original stays available through Undo.

/** Phrases for repairing a misunderstanding, spoken as-is. */
export const REPAIR_PHRASES = [
  { id: 'not_meant', text: "That's not what I meant" },
  { id: 'try_again', text: 'Let me try again' },
  { id: 'wait', text: 'Please wait, I am still typing' },
  { id: 'read', text: 'Please read my screen' },
  { id: 'yes_no', text: 'Ask me yes or no questions' },
  { id: 'about', text: "It's about something else" },
  { id: 'nearly', text: "You're close" },
  { id: 'show', text: 'I will show you' },
  { id: 'disagree', text: 'I disagree' },
  { id: 'change', text: 'I changed my mind' },
];

const normalise = (s) => s.replace(/\s+/g, ' ').trim();
const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stripEnd = (s) => s.replace(/[.!?,\s]+$/, '');

/**
 * Alternative wordings for a message. Each option: { id, label, text }.
 * Only rules that apply are returned; the original is never included.
 */
export function rephraseOptions(message) {
  const original = normalise(message || '');
  if (!original) return [];
  const base = stripEnd(original);
  if (!base) return [];
  const lower = base.toLowerCase().replace(/’/g, "'");
  const sentence = /[.!?]$/.test(original) ? original : original + '.';
  const out = [];
  const add = (id, label, text) => {
    const t = normalise(text);
    if (t && t.toLowerCase() !== original.toLowerCase() && !out.some((o) => o.text.toLowerCase() === t.toLowerCase())) {
      out.push({ id, label, text: t });
    }
  };

  // Keep requests to stop and negation intact. Never strip intensity,
  // tense or question marks to produce a shorter alternative.
  const negative = /\b(no|never|not|stop|dont|cannot|refuse|disagree|leave me alone)\b|n't\b/.test(lower);
  const want = /^i want .+$/i.test(base);
  if (negative) {
    add('firm', 'Firmer', sentence + ' I mean it.');
  } else if (!/[.?!]|\bplease\b/i.test(base) && !/[?!]$/.test(original)) {
    if (want) {
      const rest = base.slice('I want '.length);
      add('polite', 'More polite', 'I would like ' + rest + ', please.');
      // "Can I have to leave?" changes the intended request.
      if (!/\b(to|you|him|her|them|us|me)\b/i.test(rest)) add('question', 'As a question', 'Can I have ' + rest + '?');
    } else if (/^i need /.test(lower)) {
      add('polite', 'More polite', capitalise(base) + ', please.');
    } else if (/^(can|could|may) i\b/.test(lower)) {
      add('question', 'As a question', capitalise(base) + '?');
    }
  }
  add('important', 'This is important', sentence + ' This is important.');
  add('check', 'Check they understood', sentence + ' Did you understand?');
  return out;
}
