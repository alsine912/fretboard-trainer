import test from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS, NOTES, NATURALS, pitchAt, positionKey, normalizeSettings, makePool, summarize, weakness, chooseQuestion, validRecord } from '../music.js';

// Independent, explicit chromatic reference, high E (string 1) through low E (string 6).
const expected = [
  'E F F# G G# A A# B C C# D D# E',
  'B C C# D D# E F F# G G# A A# B',
  'G G# A A# B C C# D D# E F F# G',
  'D D# E F F# G G# A A# B C C# D',
  'A A# B C C# D D# E F F# G G# A',
  'E F F# G G# A A# B C C# D D# E'
].map(row => row.split(' '));
const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
for (let string = 1; string <= 6; string++) {
  test(`第 ${string} 弦：獨立比對空弦至 12 格的 13 個音`, () => {
    for (let fret = 0; fret <= 12; fret++) assert.equal(names[pitchAt(string, fret)], expected[string - 1][fret], `${string} 弦 ${fret} 格`);
  });
}
test('標準調弦、半音與 12 格八度', () => {
  assert.deepEqual([...STRINGS].reverse().map(s => s.name), ['E', 'A', 'D', 'G', 'B', 'E']);
  assert.deepEqual(STRINGS.map(s => s.openMidi), [64, 59, 55, 50, 45, 40]);
  for (let string = 1; string <= 6; string++) {
    assert.equal(pitchAt(string, 0), pitchAt(string, 12));
    for (let fret = 0; fret < 12; fret++) assert.equal((pitchAt(string, fret + 1) - pitchAt(string, fret) + 12) % 12, 1);
  }
  assert.equal(pitchAt(2, 1), 0, 'B 下一半音是 C');
  assert.equal(pitchAt(1, 1), 5, 'E 下一半音是 F');
  assert.equal(NOTES[pitchAt(5, 1)], 'A♯ / B♭');
});
test('拒絕不存在的弦、格位與小數', () => {
  for (const args of [[0, 1], [7, 1], [1, -1], [1, 13], [1.5, 1], [1, 2.5], ['1', 0]]) assert.throws(() => pitchAt(...args), RangeError);
});
test('所有非空弦子集、91 個格位區間與兩種模式都只出符合條件的題目', () => {
  for (let mask = 1; mask < 64; mask++) {
    const strings = [1, 2, 3, 4, 5, 6].filter(s => mask & (1 << (s - 1)));
    for (let minFret = 0; minFret <= 12; minFret++) for (let maxFret = minFret; maxFret <= 12; maxFret++) for (const mode of ['natural', 'chromatic']) {
      const pool = makePool({ strings, minFret, maxFret, mode });
      const reference = strings.flatMap(string => expected[string - 1].flatMap((name, fret) => fret >= minFret && fret <= maxFret && (mode === 'chromatic' || !name.includes('#')) ? [`${string}:${fret}`] : []));
      assert.deepEqual(pool.map(positionKey), reference);
      assert.ok(pool.every(p => mode === 'chromatic' || NATURALS.includes(p.pitch)));
    }
  }
});
test('空題庫和單一位置不會造成無限迴圈；多個位置避免立即重複', () => {
  assert.equal(chooseQuestion([]), null);
  const one = makePool({ strings: [5], minFret: 1, maxFret: 1, mode: 'natural' });
  assert.equal(one.length, 0);
  const pool = makePool({ strings: [6], minFret: 0, maxFret: 1, mode: 'chromatic' });
  assert.deepEqual(chooseQuestion([pool[0]], {}, true, '6:0'), pool[0]);
  assert.deepEqual(chooseQuestion(pool, {}, false, '6:0'), pool[1]);
  assert.deepEqual(chooseQuestion(pool, {}, false, '', () => 0), pool[0]);
});
test('累積正確率、每格紀錄和未計時的分母', () => {
  const at = '2026-11-12T00:00:00.000Z';
  const data = [{ string: 6, fret: 0, answer: 4, ms: 1500, at }, { string: 6, fret: 0, answer: 5, ms: 3500, at }, { string: 1, fret: 12, answer: 4, ms: null, at }];
  const p = summarize(data);
  assert.equal(p.count, 3); assert.equal(p.correct, 2); assert.equal(p.timedCount, 2); assert.equal(p.totalMs / p.timedCount, 2500);
  assert.equal(p.positions['6:0'].correct, 1); assert.equal(p.positions['1:12'].timedCount, 0);
  assert.ok(data.every(validRecord));
  assert.ok(!validRecord({ ...data[0], ms: -1 })); assert.ok(!validRecord({ ...data[0], string: 7 })); assert.ok(!validRecord({ ...data[0], at: 'bad' }));
});
test('加強權重：錯誤率與較慢反應提高機率；關閉計時不產生速度懲罰', () => {
  const good = { count: 10, correct: 10, timedCount: 10, totalMs: 10000 };
  const bad = { count: 10, correct: 0, timedCount: 10, totalMs: 10000 };
  const slow = { ...good, totalMs: 150000 };
  assert.equal(weakness(good), 1); assert.ok(weakness(bad) > weakness(good)); assert.ok(weakness(slow) > weakness(good));
  assert.equal(weakness({ ...good, timedCount: 0 }), 1);
  const pool = makePool({ strings: [6], minFret: 0, maxFret: 2, mode: 'chromatic' });
  let state = 3241;
  const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
  let weakCount = 0, normalCount = 0;
  for (let i = 0; i < 10000; i++) {
    if (chooseQuestion(pool, { '6:0': bad }, true, '', random).fret === 0) weakCount++;
    if (chooseQuestion(pool, {}, false, '', random).fret === 0) normalCount++;
  }
  assert.ok(weakCount > 7000 && normalCount > 3000 && normalCount < 3700);
});
test('修正無效設定、不重複弦、倒置範圍', () => {
  assert.deepEqual(normalizeSettings({ strings: [6, 6, -1, 3], minFret: 8, maxFret: 2 }).strings, [3, 6]);
  assert.equal(normalizeSettings({ minFret: 8, maxFret: 2 }).maxFret, 8);
  assert.equal(normalizeSettings({ strings: [] }).strings.length, 6);
  assert.equal(normalizeSettings({ mode: 'unknown' }).mode, 'natural');
});
