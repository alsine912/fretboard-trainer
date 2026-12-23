import { NOTES } from './music.js';
import { CHORD_TYPES, CHORD_STORAGE_KEY, chordType, chordTones, chordName, gradeChord, toneDescription, normalizeChordSettings, chooseChordQuestion, validChordRecord, summarizeChords } from './chords.js';

export function initChordTrainer({ isActive }) {
  const $ = id => document.getElementById(id);
  const pct = p => p.count ? `${Math.round(p.correct / p.count * 100)}%` : '—';
  const avg = p => p.timedCount ? `${(p.totalMs / p.timedCount / 1000).toFixed(1)} s` : '—';
  const noteList = values => values.length ? values.map(pitch => NOTES[pitch]).join('、') : '無';
  const timeText = r => r.ms === null ? '未計時' : `${(r.ms / 1000).toFixed(1)} s`;
  const dateText = r => new Date(r.at).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  let settings = normalizeChordSettings(), records = [], session = [], current = null, answered = false;
  let chosen = new Set(), elapsed = 0, start = null, view = 'practice', storageOkay = true;

  function notice(message) { $('chord-storage-notice').textContent = message; $('chord-storage-notice').hidden = false; }
  function load() {
    try {
      const raw = localStorage.getItem(CHORD_STORAGE_KEY); if (!raw) return;
      const data = JSON.parse(raw);
      if (data.version !== 1 || !Array.isArray(data.records)) throw new Error('Invalid chord storage');
      settings = normalizeChordSettings(data.settings);
      records = data.records.filter(validChordRecord);
      if (records.length !== data.records.length) notice('部分和弦紀錄格式不完整，已略過；其餘紀錄仍保留。');
    } catch { storageOkay = false; notice('無法讀取和弦本機紀錄。仍可練習，請確認瀏覽器允許網站儲存資料。'); }
  }
  function save() {
    try {
      localStorage.setItem(CHORD_STORAGE_KEY, JSON.stringify({ version: 1, settings, records }));
      if (!storageOkay) $('chord-storage-notice').hidden = true;
      storageOkay = true;
    } catch { storageOkay = false; notice('和弦紀錄儲存失敗，最近的作答只保留在目前頁面。請確認瀏覽器的網站儲存空間。'); }
  }
  function canTime() { return isActive() && view === 'practice' && settings.timed && current && !answered && !document.hidden && !$('install-dialog').open; }
  function pause() { if (start !== null) { elapsed += performance.now() - start; start = null; } }
  function resume() { if (canTime() && start === null) start = performance.now(); }
  function timer() { $('chord-timer').textContent = settings.timed ? `${((elapsed + (start === null ? 0 : performance.now() - start)) / 1000).toFixed(1)} s` : '不計時'; }
  function syncSettings() {
    $('chord-type-options').querySelectorAll('input').forEach(input => input.checked = settings.types.includes(input.value));
    $('chord-timed-mode').checked = settings.timed;
    $('chord-pool-info').textContent = `十二個根音 × ${settings.types.length} 種和弦。升降記號會交替出現，同音視為相同答案。`;
  }
  function selectedCount() {
    const required = current ? new Set(chordTones(current.root, current.typeId).map(tone => tone.pitch)).size : 0;
    $('chord-selection-count').textContent = `已選 ${chosen.size} / ${required} 個音`;
    $('chord-submit').disabled = answered || !current || chosen.size !== required;
    if (!answered) $('chord-selection-hint').textContent = chosen.size === required ? '已選齊，可確認答案；也可取消已選的音再修改。' : `請選滿 ${required} 個不同的半音，再確認答案。`;
  }
  function renderChoices() {
    $('chord-answers').replaceChildren(...NOTES.map((name, pitch) => {
      const button = document.createElement('button'); button.className = 'note-button'; button.dataset.pitch = pitch;
      button.setAttribute('aria-label', name); button.setAttribute('aria-pressed', 'false');
      const [sharp, flat] = name.split(' / ');
      button.innerHTML = `<span>${sharp}</span>${flat ? `<small>/ ${flat}</small>` : ''}<small class="chord-choice-state"></small>`;
      button.addEventListener('click', () => {
        if (answered || !isActive() || view !== 'practice') return;
        const required = new Set(chordTones(current.root, current.typeId).map(tone => tone.pitch)).size;
        if (chosen.has(pitch)) chosen.delete(pitch);
        else if (chosen.size < required) chosen.add(pitch);
        else { $('chord-selection-hint').textContent = `最多選 ${required} 個音，請先取消其中一個。`; return; }
        button.classList.toggle('selected', chosen.has(pitch));
        button.setAttribute('aria-pressed', String(chosen.has(pitch)));
        button.querySelector('.chord-choice-state').textContent = chosen.has(pitch) ? '已選' : '';
        selectedCount();
      });
      return button;
    }));
  }
  function nextQuestion(avoidPrevious = true) {
    pause(); elapsed = 0; chosen = new Set(); answered = false;
    current = chooseChordQuestion(settings, avoidPrevious ? current : null);
    $('chord-question-number').textContent = `和弦練習 ${String(session.length + 1).padStart(3, '0')}`;
    $('chord-name').textContent = chordName(current);
    // Erase the previous solution from the DOM, including content hidden from sighted users.
    $('chord-result').hidden = true; $('chord-feedback').replaceChildren(); $('chord-tones').replaceChildren();
    $('chord-formula').textContent = ''; $('chord-differences').textContent = '';
    $('chord-next').hidden = true; $('chord-submit').hidden = false;
    renderChoices(); selectedCount(); timer(); resume();
  }
  function sessionStats() {
    const p = summarizeChords(session);
    $('chord-session-count').innerHTML = `${p.count} <small>題</small>`;
    $('chord-session-accuracy').textContent = pct(p); $('chord-session-average').textContent = avg(p);
  }
  function submit() {
    if (answered || !current || !isActive() || view !== 'practice') return;
    const result = gradeChord(current, [...chosen]);
    if (chosen.size !== result.expected.length) return;
    pause(); answered = true; timer();
    const record = { root: current.root, typeId: current.typeId, answers: [...chosen].sort((a, b) => a - b), ms: settings.timed ? Math.round(elapsed) : null, at: new Date().toISOString() };
    records.push(record); session.push(record); save(); sessionStats();
    $('chord-submit').hidden = true; $('chord-submit').disabled = true;
    $('chord-result').hidden = false;
    $('chord-feedback').className = `feedback ${result.isCorrect ? 'is-correct' : 'is-wrong'}`;
    $('chord-feedback').innerHTML = `<span class="result-icon" aria-hidden="true">${result.isCorrect ? '✓' : '×'}</span><strong>${result.isCorrect ? '答對了！四個組成音都正確。' : '再記住一次，看看選錯與漏選的音。'}</strong>`;
    const tones = chordTones(current.root, current.typeId);
    $('chord-tones').replaceChildren(...tones.map(tone => {
      const li = document.createElement('li'); const name = document.createElement('strong'), degree = document.createElement('small');
      name.textContent = toneDescription(tone); degree.textContent = tone.formula; li.append(name, degree); return li;
    }));
    $('chord-formula').textContent = tones.map(tone => tone.formula).join(' · ');
    $('chord-differences').textContent = result.isCorrect ? `全部正確。${record.ms === null ? '本題未計時。' : `本題 ${(record.ms / 1000).toFixed(1)} 秒。`}` : `選錯：${noteList(result.wrong)}。漏選：${noteList(result.missing)}。`;
    $('chord-selection-hint').textContent = '已確認答案，查看結果後再進入下一題。';
    $('chord-answers').querySelectorAll('button').forEach(button => {
      const pitch = Number(button.dataset.pitch); button.disabled = true;
      let status = '';
      if (result.wrong.includes(pitch)) { button.classList.add('wrong'); status = '選錯'; }
      else if (result.missing.includes(pitch)) { button.classList.add('missing'); status = '漏選'; }
      else if (result.correct.includes(pitch)) { button.classList.add('correct'); status = '選對'; }
      button.querySelector('.chord-choice-state').textContent = status;
      button.setAttribute('aria-label', `${NOTES[pitch]}${status ? `，${status}` : ''}`);
    });
    $('chord-next').hidden = false; $('chord-next').focus({ preventScroll: true });
  }
  function renderStats() {
    const p = summarizeChords(records);
    $('chord-total-count').textContent = p.count; $('chord-total-accuracy').textContent = pct(p); $('chord-total-average').textContent = avg(p);
    $('chord-total-correct').textContent = `答對 ${p.correct} 題 · 答錯 ${p.count - p.correct} 題`;
    $('chord-total-timed').textContent = `已計時 ${p.timedCount} 題 · 未計時題目不計入`;
    $('chord-type-stats').innerHTML = CHORD_TYPES.map(type => {
      const s = p.types[type.id] || { count: 0, correct: 0, timedCount: 0, totalMs: 0 };
      return `<tr><th scope="row">${type.label}</th><td>${s.count}</td><td>${s.count - s.correct}</td><td>${pct(s)}</td><td>${avg(s)}</td></tr>`;
    }).join('');
    $('chord-mistake-count').textContent = p.mistakes.length ? `累積 ${p.mistakes.length} 題錯題，以下顯示最近 30 題。` : '目前沒有錯題，繼續累積練習吧。';
    $('chord-mistake-list').replaceChildren(...p.mistakes.slice(-30).reverse().map(record => {
      const grade = gradeChord(record, record.answers), li = document.createElement('li');
      const title = document.createElement('strong'), detail = document.createElement('p'), solution = document.createElement('p'), meta = document.createElement('small');
      title.textContent = chordName(record);
      detail.textContent = `選錯：${noteList(grade.wrong)}。漏選：${noteList(grade.missing)}。`; detail.className = 'chord-error-detail';
      solution.textContent = `正確組成音：${chordTones(record.root, record.typeId).map(toneDescription).join('、')}`;
      meta.textContent = `${dateText(record)} · ${timeText(record)}`;
      li.append(title, detail, solution, meta); return li;
    }));
    $('chord-recent-records').replaceChildren(...records.slice(-30).reverse().map(record => {
      const tr = document.createElement('tr'), grade = gradeChord(record, record.answers);
      const values = [dateText(record), chordName(record), noteList(record.answers), chordTones(record.root, record.typeId).map(tone => tone.name).join('、'), grade.isCorrect ? '答對' : '答錯', timeText(record)];
      for (const value of values) { const td = document.createElement('td'); td.textContent = value; tr.append(td); }
      if (!grade.isCorrect) tr.children[4].className = 'miss'; return tr;
    }));
    if (!records.length) { const tr = document.createElement('tr'); tr.innerHTML = '<td colspan="6">尚無和弦作答紀錄</td>'; $('chord-recent-records').append(tr); }
  }
  function switchView(next) {
    pause(); view = next;
    $('chord-practice-view').hidden = view !== 'practice'; $('chord-stats-view').hidden = view !== 'stats';
    for (const id of ['practice', 'stats']) {
      $(`chord-${id}-toggle`).setAttribute('aria-pressed', String(view === id));
      $(`chord-${id}-toggle`).classList.toggle('active', view === id);
    }
    if (view === 'stats') renderStats(); else resume();
  }

  load();
  $('chord-type-options').replaceChildren(...CHORD_TYPES.map(type => {
    const label = document.createElement('label'); label.className = 'chord-type-option';
    const input = document.createElement('input'); input.type = 'checkbox'; input.value = type.id; input.setAttribute('aria-label', type.label);
    const span = document.createElement('span'); span.textContent = type.label; label.append(input, span); return label;
  }));
  syncSettings(); nextQuestion(); sessionStats();
  $('chord-type-options').addEventListener('change', event => {
    const types = [...$('chord-type-options').querySelectorAll('input:checked')].map(input => input.value);
    if (!types.length) { event.target.checked = true; $('chord-type-note').textContent = '請至少保留一種和弦。'; return; }
    $('chord-type-note').textContent = '可複選，至少保留一種和弦。'; settings.types = types; syncSettings(); save(); nextQuestion(false);
  });
  $('chord-all-types').addEventListener('click', () => { settings.types = CHORD_TYPES.map(type => type.id); syncSettings(); save(); nextQuestion(false); });
  $('chord-timed-mode').addEventListener('change', event => { settings.timed = event.target.checked; save(); nextQuestion(false); });
  $('chord-submit').addEventListener('click', submit);
  $('chord-next').addEventListener('click', () => { if (answered) { nextQuestion(); $('chord-answers').querySelector('button').focus({ preventScroll: true }); } });
  $('chord-restart').addEventListener('click', () => { session = []; sessionStats(); nextQuestion(); $('chord-selection-hint').textContent = '已開始新一輪和弦練習；累積紀錄仍保留。'; });
  $('chord-practice-toggle').addEventListener('click', () => switchView('practice'));
  $('chord-stats-toggle').addEventListener('click', () => switchView('stats'));
  document.addEventListener('practicepagechange', () => { pause(); resume(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else resume(); });
  window.addEventListener('pagehide', pause); window.addEventListener('pageshow', resume);
  $('install-help').addEventListener('click', pause); $('install-dialog').addEventListener('close', resume);
  const mobile = matchMedia('(max-width: 760px)'); $('chord-settings-panel').open = !mobile.matches;
  mobile.addEventListener('change', () => { if (!mobile.matches) $('chord-settings-panel').open = true; });
  $('chord-settings-panel').addEventListener('toggle', () => { if (!mobile.matches && !$('chord-settings-panel').open) $('chord-settings-panel').open = true; });
  setInterval(timer, 100);
}
