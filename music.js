// Pitch classes: C=0, C♯=1, …, B=11. Strings are numbered from high E (1) to low E (6).
export const STRINGS = Object.freeze([
  { number: 1, openMidi: 64, name: 'E', label: '第 1 弦 · 高音 E' },
  { number: 2, openMidi: 59, name: 'B', label: '第 2 弦 · B' },
  { number: 3, openMidi: 55, name: 'G', label: '第 3 弦 · G' },
  { number: 4, openMidi: 50, name: 'D', label: '第 4 弦 · D' },
  { number: 5, openMidi: 45, name: 'A', label: '第 5 弦 · A' },
  { number: 6, openMidi: 40, name: 'E', label: '第 6 弦 · 低音 E' }
]);
export const NOTES = Object.freeze(['C', 'C♯ / D♭', 'D', 'D♯ / E♭', 'E', 'F', 'F♯ / G♭', 'G', 'G♯ / A♭', 'A', 'A♯ / B♭', 'B']);
export const NATURALS = Object.freeze([0, 2, 4, 5, 7, 9, 11]);
export const DEFAULT_SETTINGS = Object.freeze({ mode: 'natural', strings: [1, 2, 3, 4, 5, 6], minFret: 0, maxFret: 12, timed: true, weak: false });

export function pitchAt(string, fret) {
  if (!Number.isInteger(string) || string < 1 || string > 6 || !Number.isInteger(fret) || fret < 0 || fret > 12) throw new RangeError('弦與格位超出範圍');
  return (STRINGS[string - 1].openMidi + fret) % 12;
}
export function positionKey(position) { return `${position.string}:${position.fret}`; }
export function normalizeSettings(value = {}) {
  if (!value || typeof value !== 'object') value = {};
  const strings = Array.isArray(value.strings) ? [...new Set(value.strings.filter(n => Number.isInteger(n) && n >= 1 && n <= 6))].sort((a, b) => a - b) : [];
  const minFret = Number.isInteger(value.minFret) ? Math.min(12, Math.max(0, value.minFret)) : 0;
  const maxFret = Number.isInteger(value.maxFret) ? Math.min(12, Math.max(minFret, value.maxFret)) : 12;
  return { mode: value.mode === 'chromatic' ? 'chromatic' : 'natural', strings: strings.length ? strings : [...DEFAULT_SETTINGS.strings], minFret, maxFret, timed: typeof value.timed === 'boolean' ? value.timed : true, weak: value.weak === true };
}
export function makePool(settings) {
  const pool = [];
  for (const string of settings.strings) for (let fret = settings.minFret; fret <= settings.maxFret; fret++) {
    const pitch = pitchAt(string, fret);
    if (settings.mode === 'chromatic' || NATURALS.includes(pitch)) pool.push({ string, fret, pitch });
  }
  return pool;
}
export function summarize(records) {
  const result = { count: 0, correct: 0, timedCount: 0, totalMs: 0, positions: {} };
  for (const record of records) {
    const key = positionKey(record);
    const p = result.positions[key] ??= { string: record.string, fret: record.fret, count: 0, correct: 0, timedCount: 0, totalMs: 0 };
    for (const aggregate of [result, p]) {
      aggregate.count++;
      if (record.answer === pitchAt(record.string, record.fret)) aggregate.correct++;
      if (typeof record.ms === 'number' && Number.isFinite(record.ms) && record.ms >= 0) { aggregate.timedCount++; aggregate.totalMs += record.ms; }
    }
  }
  return result;
}
export function weakness(position) {
  if (!position?.count) return 1;
  const errorRate = 1 - position.correct / position.count;
  const avgSeconds = position.timedCount ? position.totalMs / position.timedCount / 1000 : 0;
  return 1 + errorRate * 6 + Math.min(4, Math.max(0, avgSeconds - 3) / 2);
}
export function chooseQuestion(pool, positions = {}, weak = false, previousKey = '', random = Math.random) {
  if (!pool.length) return null;
  const candidates = pool.length > 1 ? pool.filter(p => positionKey(p) !== previousKey) : pool;
  const weights = candidates.map(p => weak ? weakness(positions[positionKey(p)]) : 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = random() * total;
  for (let i = 0; i < candidates.length; i++) { cursor -= weights[i]; if (cursor < 0) return { ...candidates[i] }; }
  return { ...candidates[candidates.length - 1] };
}
export function validRecord(r) {
  return r && Number.isInteger(r.string) && r.string >= 1 && r.string <= 6 && Number.isInteger(r.fret) && r.fret >= 0 && r.fret <= 12 && Number.isInteger(r.answer) && r.answer >= 0 && r.answer <= 11 && (r.ms === null || (typeof r.ms === 'number' && Number.isFinite(r.ms) && r.ms >= 0)) && typeof r.at === 'string' && Number.isFinite(Date.parse(r.at));
}
