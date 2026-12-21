'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.handlers = {};
    this.value = '';
    this.hidden = false;
  }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  appendChild(child) { this.children.push(child); return child; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  add(child) { this.children.push(child); }
  reset() {}
  focus() { focused = this; }
  scrollIntoView() { scrolled = this; }
  querySelector(selector) {
    for (const child of this.children) {
      if (selector === 'input[type="number"]' && child.type === 'number') return child;
      const nested = child.querySelector?.(selector);
      if (nested) return nested;
    }
    return null;
  }
}
let focused, scrolled;
const nodes = new Map();
const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
const document = { getElementById: get, createElement: () => new Element() };
const schedule = [
  { id: 'one', title: 'Week 2: Mauro (home) vs Dave (away)', kind: 'event', date: '2026-12-19', startTime: '17:00', endTime: '18:30', location: 'Court', notes: '', player1: '', player2: '' },
  { id: 'two', title: 'Week 2: Rick (home) vs Keith (away)', kind: 'event', date: '2026-12-19', startTime: '19:00', endTime: '20:30', location: 'Court', notes: '', player1: '', player2: '' },
  { id: 'practice', title: 'Practice', kind: 'practice', date: '2026-12-20', startTime: '17:00', endTime: '18:30', location: 'Court', notes: '', player1: '', player2: '' }
];
const matches = schedule.slice(0, 2).map((entry, index) => ({
  ...entry, player1Name: index ? 'Rick' : 'Mauro', player2Name: index ? 'Keith' : 'Dave', requests: [], status: 'scheduled', result: null
}));
let failResults = false;
const writes = [];
const fetch = async (url, options = {}) => {
  if (options.method && options.method !== 'GET' && url !== '/api/auth/login') writes.push(url);
  if (url === '/api/auth/login') return { ok: true, json: async () => ({ success: true, sessionId: 'test' }) };
  if (url === '/api/admin/racquetball/players') return { ok: true, json: async () => ({ success: true, players: [] }) };
  if (url.startsWith('/api/admin/racquetball/schedule?')) return { ok: true, json: async () => ({ success: true, events: schedule }) };
  if (url === '/api/admin/racquetball/matches') return failResults
    ? { ok: false, status: 500, json: async () => ({ error: 'Test server error' }) }
    : { ok: true, json: async () => ({ success: true, matches }) };
  throw new Error(`Unexpected request: ${url}`);
};
class Option extends Element {
  constructor(text, value) { super(); this.textContent = text; this.value = value; }
}
const settle = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  get('schedulePanel').hidden = true;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'racquetball-admin.js'), 'utf8'),
    { document, fetch, Option, AbortSignal, Date, Intl, confirm: () => true });
  await get('loginForm').handlers.submit({ preventDefault() {} });
  await settle();
  const entries = get('scheduleEntries').children;
  assert.equal(entries.length, 3);
  const controls = entries[0].children[2].children;
  assert.equal(controls[1].textContent, 'Enter / Edit Scores');
  assert.equal(entries[2].children[2].children.length, 2, 'practice must not offer scores');
  controls[0].handlers.click();
  assert.equal(get('scheduledPlayers').textContent, 'Scheduled players: Mauro (home) vs Dave (away)');
  assert.equal(get('editEventScore').hidden, false);
  get('eventKind').value = 'match';
  get('editEventScore').handlers.click();
  await settle();
  const result = get('adminMatchResults').children[0];
  assert.equal(result.dataset.matchId, 'one');
  assert.equal(scrolled, result);
  assert.equal(focused, result.querySelector('input[type="number"]'));
  assert.equal(get('resultSearch').value, '2026-12-19');
  assert.equal(result.children[3].children[0].textContent, 'Game 1 · Mauro');
  assert.equal(result.children[3].children[1].textContent, 'Game 1 · Dave');
  assert.deepEqual(writes, [], 'opening scores must not save unsaved schedule changes');
  entries[1].children[2].children[1].handlers.click();
  await settle();
  assert.equal(scrolled.dataset.matchId, 'two', 'same-date games must open the selected game');
  failResults = true;
  controls[1].handlers.click();
  await settle();
  assert.match(get('scheduleStatus').textContent, /Unable to open score entry/);
  assert.equal(get('resultStatus').textContent, 'Test server error');
  console.log('PASS: score shortcuts show correct players, preserve edits and surface errors');
})().catch(error => { console.error(error); process.exitCode = 1; });
