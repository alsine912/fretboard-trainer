import { NOTES } from './music.js';

const LETTERS = Object.freeze(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
const MAJOR_SCALE = Object.freeze([0, 2, 4, 5, 7, 9, 11]);
const mod12 = value => ((value % 12) + 12) % 12;
const accidentalText = value => value < 0 ? '♭'.repeat(-value) : '♯'.repeat(value);
const interval = (degree, semitones) => Object.freeze({ degree, semitones });

// degree preserves diatonic spelling; semitones preserves sound. Compound degrees (9/11/13)
// and any number of tones can be added without changing the spelling or grading algorithms.
export const CHORD_TYPES = Object.freeze([
  { id: 'maj7', symbol: 'maj7', label: 'Maj7 · 大七和弦', intervals: [interval(1, 0), interval(3, 4), interval(5, 7), interval(7, 11)] },
  { id: 'm7', symbol: 'm7', label: 'm7 · 小七和弦', intervals: [interval(1, 0), interval(3, 3), interval(5, 7), interval(7, 10)] },
  { id: '7', symbol: '7', label: '7 · 屬七和弦', intervals: [interval(1, 0), interval(3, 4), interval(5, 7), interval(7, 10)] },
  { id: 'm7b5', symbol: 'm7♭5', label: 'm7♭5 · 半減七和弦', intervals: [interval(1, 0), interval(3, 3), interval(5, 6), interval(7, 10)] },
  { id: 'dim7', symbol: 'dim7', label: 'dim7 · 減七和弦', intervals: [interval(1, 0), interval(3, 3), interval(5, 6), interval(7, 9)] }
].map(type => Object.freeze({ ...type, intervals: Object.freeze(type.intervals) })));
export const CHORD_ROOTS = Object.freeze([
  ['C'], ['C♯', 'D♭'], ['D'], ['D♯', 'E♭'], ['E'], ['F'],
  ['F♯', 'G♭'], ['G'], ['G♯', 'A♭'], ['A'], ['A♯', 'B♭'], ['B']
].map(Object.freeze));
export const CHORD_STORAGE_KEY = 'chord-practice:v1';
export const DEFAULT_CHORD_SETTINGS = Object.freeze({ types: Object.freeze(CHORD_TYPES.map(type => type.id)), timed: true });

export function chordType(id) {
  const type = CHORD_TYPES.find(type => type.id === id);
  if (!type) throw new RangeError('不支援的和弦種類');
  return type;
}
export function parseNote(name) {
  if (typeof name !== 'string') throw new TypeError('音名必須是文字');
  const normalized = name.replaceAll('𝄫', '♭♭').replaceAll('𝄪', '♯♯').replaceAll('#', '♯').replaceAll('b', '♭');
  const match = /^([A-G])(♯{1,3}|♭{1,3})?$/.exec(normalized);
  if (!match) throw new RangeError('無效的音名');
  const letter = LETTERS.indexOf(match[1]);
  const accidental = match[2] ? [...match[2]].length * (match[2][0] === '♭' ? -1 : 1) : 0;
  return { name: normalized, letter, accidental, pitch: mod12(MAJOR_SCALE[letter] + accidental) };
}
export function intervalFormula(tone) {
  if (!Number.isInteger(tone.degree) || tone.degree < 1 || !Number.isInteger(tone.semitones)) throw new RangeError('無效的音程');
  const majorSemitones = MAJOR_SCALE[(tone.degree - 1) % 7] + 12 * Math.floor((tone.degree - 1) / 7);
  return `${accidentalText(tone.semitones - majorSemitones)}${tone.degree}`;
}
export function spellInterval(rootName, tone) {
  intervalFormula(tone); // Validate the extensible interval descriptor.
  const root = parseNote(rootName);
  const letterNumber = root.letter + tone.degree - 1;
  const naturalTarget = MAJOR_SCALE[letterNumber % 7] + 12 * Math.floor(letterNumber / 7);
  const absoluteTarget = MAJOR_SCALE[root.letter] + root.accidental + tone.semitones;
  return {
    name: LETTERS[letterNumber % 7] + accidentalText(absoluteTarget - naturalTarget),
    pitch: mod12(absoluteTarget),
    formula: intervalFormula(tone)
  };
}
export function chordTones(root, typeId) { return chordType(typeId).intervals.map(tone => spellInterval(root, tone)); }
export function chordName(question) { return parseNote(question.root).name + chordType(question.typeId).symbol; }
export function chordQuestionKey(question) { return `${parseNote(question.root).pitch}:${question.typeId}`; }
export function gradeChord(question, answers) {
  const expected = [...new Set(chordTones(question.root, question.typeId).map(tone => tone.pitch))];
  const selected = [...new Set(answers.filter(pitch => Number.isInteger(pitch) && pitch >= 0 && pitch <= 11))];
  const wrong = selected.filter(pitch => !expected.includes(pitch));
  const missing = expected.filter(pitch => !selected.includes(pitch));
  const correct = selected.filter(pitch => expected.includes(pitch));
  return { isCorrect: !wrong.length && !missing.length && answers.length === selected.length, expected, selected, correct, wrong, missing };
}
export function toneDescription(tone) {
  const commonNames = NOTES[tone.pitch].split(' / ');
  return commonNames.includes(tone.name) ? tone.name : `${tone.name}（等音 ${NOTES[tone.pitch]}）`;
}
export function normalizeChordSettings(value) {
  if (!value || typeof value !== 'object') value = {};
  const types = Array.isArray(value.types) ? CHORD_TYPES.filter(type => value.types.includes(type.id)).map(type => type.id) : [];
  return { types: types.length ? types : [...DEFAULT_CHORD_SETTINGS.types], timed: typeof value.timed === 'boolean' ? value.timed : true };
}
export function makeChordPool(settings) {
  return CHORD_ROOTS.flatMap((_, rootPitch) => CHORD_TYPES.filter(type => settings.types.includes(type.id)).map(type => ({ rootPitch, typeId: type.id })));
}
export function chooseChordQuestion(settings, previous = null, random = Math.random) {
  const previousKey = previous ? chordQuestionKey(previous) : '';
  const pool = makeChordPool(settings).filter(item => `${item.rootPitch}:${item.typeId}` !== previousKey);
  if (!pool.length) return null;
  const item = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const names = CHORD_ROOTS[item.rootPitch];
  return { root: names[Math.min(names.length - 1, Math.floor(random() * names.length))], typeId: item.typeId };
}
export function validChordRecord(record) {
  if (!record || typeof record !== 'object') return false;
  try {
    const grade = gradeChord(record, record.answers);
    return Array.isArray(record.answers) && record.answers.length === grade.expected.length && record.answers.length === grade.selected.length &&
      (record.ms === null || (typeof record.ms === 'number' && Number.isFinite(record.ms) && record.ms >= 0)) &&
      typeof record.at === 'string' && Number.isFinite(Date.parse(record.at));
  } catch { return false; }
}
export function summarizeChords(records) {
  const total = { count: 0, correct: 0, timedCount: 0, totalMs: 0, types: {}, mistakes: [] };
  for (const record of records) {
    const grade = gradeChord(record, record.answers);
    const type = total.types[record.typeId] ??= { count: 0, correct: 0, timedCount: 0, totalMs: 0 };
    for (const summary of [total, type]) {
      summary.count++;
      if (grade.isCorrect) summary.correct++;
      if (record.ms !== null) { summary.timedCount++; summary.totalMs += record.ms; }
    }
    if (!grade.isCorrect) total.mistakes.push(record);
  }
  return total;
}
