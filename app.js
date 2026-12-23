import { STRINGS, NOTES, NATURALS, DEFAULT_SETTINGS, pitchAt, positionKey, normalizeSettings, makePool, summarize, weakness, chooseQuestion, validRecord } from './music.js';
import { initChordTrainer } from './chord-app.js';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'fretboard-practice:v1';
let records = [], settings = normalizeSettings(DEFAULT_SETTINGS), session = [], current = null, answered = false;
let aggregate = summarize([]), page = 'practice', pool = [], elapsed = 0, clockStart = null, installPrompt = null;
let storageOkay = true, selectedPosition = null;
const mobile = matchMedia('(max-width: 760px)');
const percentage = (correct, count) => count ? `${Math.round(correct / count * 100)}%` : '—';
const average = p => p.timedCount ? `${(p.totalMs / p.timedCount / 1000).toFixed(1)} s` : '—';
const locationText = p => `第 ${p.string} 弦 · ${p.fret === 0 ? '空弦（0 格）' : `第 ${p.fret} 格`}`;

function notice(message) { $('storage-notice').textContent = message; $('storage-notice').hidden = false; }
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.records)) throw new Error('invalid format');
    settings = normalizeSettings(data.settings);
    records = data.records.filter(validRecord);
    if (records.length !== data.records.length) notice('部分儲存紀錄格式不完整，已略過；其餘紀錄仍可使用。');
  } catch {
    storageOkay = false;
    notice('無法讀取本機紀錄。你仍可練習；請確認瀏覽器允許網站儲存資料。');
  }
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, settings, records }));
    if (!storageOkay) $('storage-notice').hidden = true;
    storageOkay = true;
  } catch {
    storageOkay = false;
    notice('本機儲存失敗，最近的紀錄目前只保留在此頁面。請保留此頁，並確認儲存空間或瀏覽器的網站資料設定。');
  }
}

// Only foreground, visible practice time counts. Statistics, installation help and background time are paused.
function mayRunClock() { return settings.timed && current && !answered && page === 'practice' && !document.hidden && !$('install-dialog').open; }
function pauseClock() { if (clockStart !== null) { elapsed += performance.now() - clockStart; clockStart = null; } }
function resumeClock() { if (mayRunClock() && clockStart === null) clockStart = performance.now(); }
function currentMs() { return elapsed + (clockStart === null ? 0 : performance.now() - clockStart); }
function updateTimer() { $('timer').textContent = !settings.timed ? '不計時' : `${(currentMs() / 1000).toFixed(1)} s`; }

function buildSettings() {
  $('string-options').replaceChildren(...STRINGS.map(s => {
    const label = document.createElement('label'); label.className = 'string-option';
    label.innerHTML = `<input type="checkbox" value="${s.number}" aria-label="${s.label}"><span><b>${s.number} 弦</b><small>${s.name}</small></span>`;
    return label;
  }));
  for (const id of ['min-fret', 'max-fret']) {
    for (let fret = 0; fret <= 12; fret++) { const o = document.createElement('option'); o.value = fret; o.textContent = fret ? `${fret} 格` : '0 格（空弦）'; $(id).append(o); }
  }
  syncSettings();
}
function syncSettings() {
  document.querySelectorAll('input[name="mode"]').forEach(e => e.checked = e.value === settings.mode);
  document.querySelectorAll('#string-options input').forEach(e => e.checked = settings.strings.includes(Number(e.value)));
  $('min-fret').value = settings.minFret; $('max-fret').value = settings.maxFret;
  $('weak-mode').checked = settings.weak; $('timed-mode').checked = settings.timed;
  $('mode-note').textContent = settings.mode === 'natural' ? '從 C、D、E、F、G、A、B 開始。' : '升降同音合併，例如 C♯ 和 D♭。';
  document.querySelectorAll('[data-range]').forEach(e => e.classList.toggle('active', settings.minFret === 0 && Number(e.dataset.range) === settings.maxFret));
}
function settingsChanged() {
  syncSettings(); save(); newQuestion(false);
}
function renderAnswers() {
  $('answers').classList.toggle('chromatic', settings.mode === 'chromatic');
  $('answer-mode').textContent = settings.mode === 'natural' ? '自然音 · 7 個音' : '完整十二音 · 升降同音';
  const pitches = settings.mode === 'natural' ? NATURALS : Array.from({ length: 12 }, (_, i) => i);
  $('answers').replaceChildren(...pitches.map(pitch => {
    const button = document.createElement('button'); button.className = 'note-button'; button.dataset.pitch = pitch;
    const names = NOTES[pitch].split(' / ');
    button.innerHTML = `${names[0]}${names[1] ? `<small>/ ${names[1]}</small>` : ''}`;
    button.setAttribute('aria-label', NOTES[pitch]); button.disabled = !current;
    button.addEventListener('click', () => answer(pitch));
    return button;
  }));
}
function newQuestion(avoidPrevious = true) {
  pauseClock(); elapsed = 0; answered = false;
  pool = makePool(settings);
  current = chooseQuestion(pool, aggregate.positions, settings.weak, avoidPrevious && current ? positionKey(current) : '');
  $('question-number').textContent = `${settings.weak ? '加強' : '練習'} ${String(session.length + 1).padStart(3, '0')}`;
  $('question-title').textContent = current ? '圓點位置是什麼音？' : '這個範圍沒有自然音。';
  $('question-location').textContent = current ? locationText(current) : '請擴大格位範圍、增加弦，或改為完整十二音。';
  $('pool-info').textContent = `目前有 ${pool.length} 個可練習位置。${settings.weak ? '答錯與較慢的位置會提高出題機率。' : '每個位置以相同機率隨機出題。'}`;
  $('next-question').hidden = true;
  $('feedback').className = 'feedback';
  $('feedback').innerHTML = `<span class="feedback-copy">${current ? '看一眼指板，選出你的答案。' : '調整練習設定後，就能繼續。'}</span>`;
  renderAnswers(); renderBoard(); updateTimer(); resumeClock();
}
function answer(pitch) {
  if (!current || answered || page !== 'practice') return;
  pauseClock(); answered = true;
  const correct = pitch === current.pitch;
  const record = { string: current.string, fret: current.fret, answer: pitch, ms: settings.timed ? Math.round(elapsed) : null, at: new Date().toISOString() };
  records.push(record); session.push(record); aggregate = summarize(records); save();
  $('answers').querySelectorAll('.note-button').forEach(button => {
    const answerPitch = Number(button.dataset.pitch);
    button.disabled = true;
    if (answerPitch === current.pitch) button.classList.add('correct');
    else if (answerPitch === pitch) button.classList.add('wrong');
  });
  $('feedback').className = `feedback ${correct ? 'is-correct' : 'is-wrong'}`;
  $('feedback').innerHTML = `<span class="result-icon" aria-hidden="true">${correct ? '✓' : '×'}</span><span><strong>${correct ? '答對了！' : '再記住一次。'}正確音名是 ${NOTES[current.pitch]}</strong>${record.ms !== null ? ` <span>· ${(record.ms / 1000).toFixed(1)} 秒</span>` : ''}</span>`;
  $('next-question').hidden = false;
  updateTimer(); updateSession();
  // Move keyboard focus to the only action that advances; feedback remains visible until requested.
  $('next-question').focus({ preventScroll: true });
}
function updateSession() {
  const p = summarize(session);
  $('session-count').innerHTML = `${p.count} <small>題</small>`;
  $('session-accuracy').textContent = percentage(p.correct, p.count);
  $('session-average').textContent = average(p);
}

function renderBoard() {
  const vertical = mobile.matches;
  const svg = $('fretboard');
  const W = vertical ? 360 : 850, H = vertical ? 414 : 271;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('aria-label', `${vertical ? '直向指板，左邊第六弦，右邊第一弦，格位向下增加。' : '橫向指板，上方第一弦，下方第六弦，格位向右增加。'}${current ? `圓點在${locationText(current)}。` : '目前沒有題目。'}`);
  $('board-direction').textContent = vertical ? '左為第 6 弦 · 格位向下增加 ↓' : '上方為第 1 弦（最細弦）';
  const nut = vertical ? 62 : 118, step = vertical ? 25.5 : 58;
  const axis = fret => fret === 0 ? (vertical ? 44 : 82) : nut + (fret - .5) * step;
  const stringAxis = n => vertical ? 66 + (6 - n) * 46 : 56 + (n - 1) * 30;
  const min = vertical ? 48 : 38, max = vertical ? 314 : 224;
  const neckEnd = nut + 12 * step;
  const line = (x1, y1, x2, y2, attrs) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attrs}/>`;
  const text = (x, y, content, attrs = '') => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" ${attrs}>${content}</text>`;
  let markup = `<defs><linearGradient id="wood" x2="${vertical ? 1 : 0}" y2="${vertical ? 0 : 1}"><stop stop-color="#6a503d"/><stop offset=".5" stop-color="#4a382c"/><stop offset="1" stop-color="#614732"/></linearGradient><linearGradient id="metal" x2="1" y2="0"><stop stop-color="#a49e8d"/><stop offset=".5" stop-color="#ddd9c9"/><stop offset="1" stop-color="#aaa391"/></linearGradient></defs>`;
  markup += vertical ? `<rect x="${min}" y="${nut}" width="${max - min}" height="${neckEnd - nut}" rx="6" fill="url(#wood)"/>` : `<rect x="${nut}" y="${min}" width="${neckEnd - nut}" height="${max - min}" rx="6" fill="url(#wood)"/>`;
  // Restrained wood grain, drawn entirely inline; no external images or fonts.
  for (let i = min + 5; i < max; i += 9) markup += vertical ? line(i, nut + 3, i, neckEnd - 3, 'stroke="#e0c4a2" opacity=".045"') : line(nut + 3, i, neckEnd - 3, i, 'stroke="#e0c4a2" opacity=".045"');
  for (const fret of [3, 5, 7, 9, 12]) {
    const centers = fret === 12 ? (vertical ? [135, 227] : [101, 161]) : [vertical ? 181 : 131];
    for (const c of centers) markup += `<circle cx="${vertical ? c : axis(fret)}" cy="${vertical ? axis(fret) : c}" r="${vertical ? 3.5 : 5}" fill="#c3af8a" opacity=".55"/>`;
  }
  for (let fret = 0; fret <= 12; fret++) {
    const a = nut + fret * step;
    // A solid stroke also renders on zero-width/height SVG line bounding boxes in Safari.
    const style = `stroke="${fret === 0 ? '#e6debd' : '#b9b09d'}" stroke-width="${fret === 0 ? 5 : 2}"`;
    markup += vertical ? line(min, a, max, a, style) : line(a, min, a, max, style);
    const chosen = current?.fret === fret;
    markup += text(vertical ? 27 : axis(fret), vertical ? axis(fret) : 250, fret, `fill="${chosen ? '#245446' : '#87907e'}" font-size="${vertical ? 11 : 12}" font-weight="${chosen ? 700 : 400}"`);
  }
  for (const string of STRINGS) {
    const a = stringAxis(string.number);
    const style = `stroke="${string.number > 3 ? '#c1b7a0' : '#e3dece'}" stroke-width="${.7 + string.number * .25}"`;
    markup += vertical ? line(a, 33, a, neckEnd, style) : line(67, a, neckEnd, a, style);
    const chosen = current?.string === string.number;
    markup += text(vertical ? a : 35, vertical ? 15 : a, `${string.number}`, `fill="${chosen ? '#245446' : '#87907e'}" font-size="11" font-weight="${chosen ? 700 : 400}"`);
  }
  if (current) {
    const x = vertical ? stringAxis(current.string) : axis(current.fret), y = vertical ? axis(current.fret) : stringAxis(current.string);
    markup += `<circle cx="${x}" cy="${y}" r="${vertical ? 13 : 16}" fill="#cfe298" opacity=".17"/><circle cx="${x}" cy="${y}" r="${vertical ? 9.5 : 12}" fill="#d8e9a7" stroke="#fcffe9" stroke-width="2"/><circle cx="${x}" cy="${y}" r="2.5" fill="#47613c"/>`;
  }
  svg.innerHTML = markup;
}

function positionDetail(p) {
  if (!p) return;
  const stat = aggregate.positions[positionKey(p)];
  $('position-detail').textContent = `${locationText(p)} · ${NOTES[pitchAt(p.string, p.fret)]} ｜ ${stat ? `${stat.count} 題 · 正確率 ${percentage(stat.correct, stat.count)} · 答錯 ${stat.count - stat.correct} 次 · 平均反應 ${average(stat)}` : '尚未練習'}`;
}
function renderStats() {
  $('total-count').textContent = aggregate.count;
  $('total-accuracy').textContent = percentage(aggregate.correct, aggregate.count);
  $('total-correct').textContent = aggregate.count ? `答對 ${aggregate.correct} 題 · 答錯 ${aggregate.count - aggregate.correct} 題` : '尚未開始作答';
  $('total-average').textContent = average(aggregate);
  $('total-timed').textContent = `已計時 ${aggregate.timedCount} 題 · 關閉計時的題目不計入`;
  let table = '<thead><tr><th scope="col">弦 / 格</th>';
  for (let fret = 0; fret <= 12; fret++) table += `<th scope="col">${fret}</th>`;
  table += '</tr></thead><tbody>';
  for (const string of STRINGS) {
    table += `<tr><th scope="row">${string.number} 弦</th>`;
    for (let fret = 0; fret <= 12; fret++) {
      const p = aggregate.positions[`${string.number}:${fret}`];
      const rate = p ? p.correct / p.count : 0;
      const color = !p ? '' : rate < .5 ? '#e9c6b3' : rate < .8 ? '#dddcb4' : '#acc29a';
      table += `<td><button data-string="${string.number}" data-fret="${fret}" class="${p ? 'trained' : ''}" ${color ? `style="background:${color}"` : ''} aria-label="第 ${string.number} 弦，第 ${fret} 格，${p ? `正確率 ${percentage(p.correct, p.count)}，${p.count} 題` : '尚未練習'}">${p ? percentage(p.correct, p.count) : '·'}</button></td>`;
    }
    table += '</tr>';
  }
  $('heatmap').innerHTML = table + '</tbody>';
  if (selectedPosition) {
    positionDetail(selectedPosition);
    document.querySelector(`#heatmap button[data-string="${selectedPosition.string}"][data-fret="${selectedPosition.fret}"]`)?.classList.add('selected');
  } else $('position-detail').textContent = aggregate.count ? '選取上方任一格位，查看詳細表現。手機可左右滑動表格。' : '還沒有紀錄？回到練習，從第一個音開始。';
  const weak = Object.values(aggregate.positions).filter(p => weakness(p) > 1).sort((a, b) => weakness(b) - weakness(a) || b.count - a.count).slice(0, 6);
  $('weak-list').innerHTML = weak.length ? weak.map((p, i) => `<li><div><span class="weak-rank">0${i + 1}</span>${locationText(p)} <b>${NOTES[pitchAt(p.string, p.fret)]}</b><small>答錯 ${p.count - p.correct} / ${p.count} 題 · 平均反應 ${average(p)}</small></div><span class="weak-score">${percentage(p.correct, p.count)} 正確</span></li>`).join('') : '<li>目前沒有需要加強的格位。繼續累積練習吧。</li>';
  $('recent-records').innerHTML = records.length ? records.slice(-30).reverse().map(r => {
    const correct = r.answer === pitchAt(r.string, r.fret);
    return `<tr><td>${new Date(r.at).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${locationText(r)}</td><td>${NOTES[r.answer]}</td><td>${NOTES[pitchAt(r.string, r.fret)]}</td><td class="${correct ? '' : 'miss'}">${correct ? '答對' : '答錯'}</td><td>${r.ms === null ? '未計時' : `${(r.ms / 1000).toFixed(1)} s`}</td></tr>`;
  }).join('') : '<tr><td colspan="6">尚無作答紀錄</td></tr>';
}
function switchPage(next) {
  pauseClock(); page = next;
  $('practice-view').hidden = page !== 'practice'; $('stats-view').hidden = page !== 'stats';
  $('chord-view').hidden = page !== 'chord';
  for (const tab of ['practice', 'stats', 'chord']) {
    $(`${tab}-tab`).classList.toggle('active', page === tab);
    if (page === tab) $(`${tab}-tab`).setAttribute('aria-current', 'page'); else $(`${tab}-tab`).removeAttribute('aria-current');
  }
  if (page === 'stats') renderStats();
  else if (page === 'practice') { renderBoard(); resumeClock(); }
  document.dispatchEvent(new CustomEvent('practicepagechange', { detail: page }));
}

load(); aggregate = summarize(records); buildSettings();
// Settings remain expanded on desktop and start collapsed on portrait phones.
$('settings-panel').open = !mobile.matches;
mobile.addEventListener('change', () => { if (!mobile.matches) $('settings-panel').open = true; renderBoard(); });
$('settings-panel').addEventListener('toggle', () => { if (!mobile.matches && !$('settings-panel').open) $('settings-panel').open = true; });
document.querySelectorAll('input[name="mode"]').forEach(e => e.addEventListener('change', () => { settings.mode = e.value; settingsChanged(); }));
$('string-options').addEventListener('change', e => {
  const strings = [...document.querySelectorAll('#string-options input:checked')].map(n => Number(n.value));
  if (!strings.length) { e.target.checked = true; $('string-note').textContent = '請至少保留一條練習弦。'; return; }
  $('string-note').textContent = '可複選，至少保留一條弦。'; settings.strings = strings; settingsChanged();
});
$('all-strings').addEventListener('click', () => { settings.strings = [1, 2, 3, 4, 5, 6]; settingsChanged(); });
for (const id of ['min-fret', 'max-fret']) $(id).addEventListener('change', () => {
  if (id === 'min-fret') { settings.minFret = Number($(id).value); settings.maxFret = Math.max(settings.maxFret, settings.minFret); }
  else { settings.maxFret = Number($(id).value); settings.minFret = Math.min(settings.minFret, settings.maxFret); }
  settingsChanged();
});
document.querySelectorAll('[data-range]').forEach(e => e.addEventListener('click', () => { settings.minFret = 0; settings.maxFret = Number(e.dataset.range); settingsChanged(); }));
$('weak-mode').addEventListener('change', e => { settings.weak = e.target.checked; settingsChanged(); });
$('timed-mode').addEventListener('change', e => { settings.timed = e.target.checked; settingsChanged(); });
$('next-question').addEventListener('click', () => { if (!answered) return; newQuestion(); $('answers').querySelector('button')?.focus({ preventScroll: true }); });
$('restart').addEventListener('click', () => { session = []; updateSession(); newQuestion(); $('feedback').textContent = '已開始新一輪練習；累積紀錄仍保留。'; });
$('practice-tab').addEventListener('click', () => switchPage('practice'));
$('stats-tab').addEventListener('click', () => switchPage('stats'));
$('chord-tab').addEventListener('click', () => switchPage('chord'));
$('back-practice').addEventListener('click', () => switchPage('practice'));
$('practice-weak').addEventListener('click', () => { settings.weak = true; settingsChanged(); switchPage('practice'); });
$('heatmap').addEventListener('click', e => {
  const b = e.target.closest('button[data-string]'); if (!b) return;
  selectedPosition = { string: Number(b.dataset.string), fret: Number(b.dataset.fret) };
  document.querySelectorAll('#heatmap .selected').forEach(el => el.classList.remove('selected')); b.classList.add('selected'); positionDetail(selectedPosition);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseClock(); else resumeClock(); });
window.addEventListener('pagehide', pauseClock); window.addEventListener('pageshow', resumeClock);
$('install-help').addEventListener('click', () => { pauseClock(); $('install-dialog').showModal(); });
$('close-install').addEventListener('click', () => $('install-dialog').close());
$('install-dialog').addEventListener('close', resumeClock);
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('native-install').hidden = false; });
$('native-install').addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt; installPrompt = null; $('native-install').hidden = true;
  try { await prompt.prompt(); await prompt.userChoice; } catch { /* Browser's installation UI remains optional. */ }
});
window.addEventListener('appinstalled', () => { installPrompt = null; $('native-install').hidden = true; });

async function prepareOffline() {
  const status = $('offline-status');
  if (!('serviceWorker' in navigator) || !isSecureContext || location.protocol === 'file:') {
    status.textContent = '離線尚未啟用'; status.title = '請透過 HTTPS 網站或 localhost 開啟，才能使用離線快取。'; return;
  }
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    status.textContent = '離線可用'; status.classList.add('ready');
    status.title = '必要資源已快取，可以關閉網路繼續練習。';
  } catch {
    status.textContent = '離線快取未完成'; status.title = '請保持連網並重新整理，再確認離線狀態。';
  }
}
initChordTrainer({ isActive: () => page === 'chord' });
newQuestion(); updateSession(); setInterval(updateTimer, 100); prepareOffline();
