import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = await readFile(new URL('sw.js', root), 'utf8');
function worker(scope) {
  const handlers = {}, stored = new Map(), deleted = [];
  const cache = { addAll: async urls => { for (const url of urls) stored.set(url, { cached: url }); }, match: async request => stored.get(typeof request === 'string' ? request : request.url) };
  let claimed = false;
  const context = { URL, Set, self: { registration: { scope }, addEventListener: (name, fn) => handlers[name] = fn, clients: { claim: async () => claimed = true } }, caches: { open: async () => cache, keys: async () => ['unrelated', `fretboard:${scope}:old`], delete: async key => deleted.push(key) }, fetch: async () => { throw new Error('offline'); } };
  vm.runInNewContext(source, context);
  async function emit(type, extra = {}) {
    let promise;
    handlers[type]({ ...extra, waitUntil: p => promise = p, respondWith: p => promise = p });
    return await promise;
  }
  return { emit, stored, deleted, isClaimed: () => claimed };
}
for (const scope of ['https://example.github.io/', 'https://example.github.io/fretboard-trainer/']) test(`離線 app shell、路徑與快取隔離：${scope}`, async () => {
  const w = worker(scope); await w.emit('install');
  assert.equal(w.stored.size, 13);
  for (const url of w.stored.keys()) { assert.ok(url.startsWith(scope)); await access(new URL(url.slice(scope.length) || 'index.html', root)); }
  const navigation = await w.emit('fetch', { request: { mode: 'navigate', method: 'GET', url: scope + '?from=homescreen' } });
  assert.equal(navigation.cached, scope + 'index.html');
  const script = await w.emit('fetch', { request: { mode: 'cors', method: 'GET', url: scope + 'music.js' } });
  assert.equal(script.cached, scope + 'music.js');
  for (const name of ['chords.js', 'chord-app.js']) {
    const chordModule = await w.emit('fetch', { request: { mode: 'cors', method: 'GET', url: scope + name } });
    assert.equal(chordModule.cached, scope + name);
  }
  assert.equal(await w.emit('fetch', { request: { mode: 'cors', method: 'GET', url: 'https://third-party.test/app.js' } }), undefined);
  await w.emit('activate'); assert.equal(w.isClaimed(), true);
  assert.deepEqual(w.deleted, [`fretboard:${scope}:old`]);
});
test('Manifest 的啟動網址、作用範圍及圖示皆為相對路徑，所有資源存在', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(manifest.scope, './'); assert.equal(manifest.start_url, './'); assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) { assert.ok(icon.src.startsWith('./')); await access(new URL(icon.src, root)); }
});
