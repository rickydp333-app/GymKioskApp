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
  ...entry, season: '2026-27', player1Name: index ? 'Rick' : 'Mauro', player2Name: index ? 'Keith' : 'Dave', requests: [], status: 'scheduled', result: null
}));
let failResults = false;
let confirmRemoval = true;
let deleteError = '';
let players = [];
let withdrawalError = '';
const writes = [];
const fetch = async (url, options = {}) => {
  if (options.method && options.method !== 'GET' && url !== '/api/auth/login') writes.push(url);
  if (url === '/api/auth/login') return { ok: true, json: async () => ({ success: true, sessionId: 'test' }) };
  if (url === '/api/admin/racquetball/players' && options.method === 'DELETE') {
    if (deleteError) return { ok: false, status: 400, json: async () => ({ error: deleteError }) };
    const { email } = JSON.parse(options.body);
    players = players.filter(player => player.email !== email);
    return { ok: true, json: async () => ({ success: true }) };
  }
  if (url === '/api/admin/racquetball/players') return { ok: true, json: async () => ({ success: true, players }) };
  if (url === '/api/admin/racquetball/withdrawal/preview') return { ok: true, json: async () => ({
    success: true, name: JSON.parse(options.body).name, fingerprint: 'preview-token', removesRegistration: false,
    matches: [{ id: 'two', date: '2026-12-19', title: schedule[1].title, hasResult: true }]
  }) };
  if (url === '/api/admin/racquetball/withdrawal') {
    if (withdrawalError) return { ok: false, status: 400, json: async () => ({ error: withdrawalError }) };
    assert.equal(JSON.parse(options.body).fingerprint, 'preview-token');
    return { ok: true, json: async () => ({ success: true, removedGames: 1 }) };
  }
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
    { document, fetch, Option, AbortSignal, Date, Intl, confirm: () => confirmRemoval });
  await get('loginForm').handlers.submit({ preventDefault() {} });
  await settle();
  assert.deepEqual(get('withdrawName').children.map(option => option.value), ['', 'Dave', 'Keith', 'Mauro', 'Rick'], 'unregistered scheduled players must be available');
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

  players = [
    { fullName: 'Player <One>', email: 'one@example.com', phone: '5195550123', createdAt: '2026-10-10T12:00:00Z' },
    { fullName: 'Rick', email: 'rick@example.com', phone: '5195550123', createdAt: '2026-10-10T12:00:00Z' }
  ];
  await get('refresh').handlers.click();
  assert(get('withdrawName').children.some(option => option.value === 'Player <One>'), 'registered players without games must be available');
  assert.equal(get('withdrawName').children.filter(option => option.value === 'Rick').length, 1, 'registered and scheduled names must not be duplicated');
  const remove = get('players').children[0].children[4].children[0];
  assert.equal(remove['aria-label'], 'Remove Player <One> (one@example.com)');
  confirmRemoval = false;
  await remove.handlers.click();
  assert.deepEqual(writes, [], 'cancelling removal must not submit a request');
  confirmRemoval = true;
  deleteError = 'This player is linked to a scheduled game.';
  await remove.handlers.click();
  assert.equal(get('status').textContent, deleteError);
  assert.equal(get('players').children.length, 2);
  deleteError = '';
  await remove.handlers.click();
  assert.equal(get('players').children.length, 1);
  assert(!get('withdrawName').children.some(option => option.value === 'Player <One>'), 'deleted registrations without games must disappear');
  assert.match(get('status').textContent, /removed from the website/);
  get('withdrawName').value = 'Rick';
  await get('refresh').handlers.click();
  assert.equal(get('withdrawName').value, 'Rick', 'refreshing players must preserve the selection');
  await get('withdrawPreview').handlers.click();
  assert.match(get('withdrawStatus').textContent, /1 game/);
  assert.match(get('withdrawGames').children[0].textContent, /score will be deleted/);
  assert.equal(get('withdrawConfirm').hidden, false);
  get('withdrawName').value = 'Keith';
  get('withdrawName').handlers.change();
  assert.equal(get('withdrawConfirm').hidden, true, 'changing the name requires a new preview');
  get('withdrawName').value = 'Rick';
  await get('withdrawPreview').handlers.click();
  confirmRemoval = false;
  const writesBefore = writes.length;
  await get('withdrawConfirm').handlers.click();
  assert.equal(writes.length, writesBefore, 'cancelling withdrawal must not delete games');
  confirmRemoval = true;
  withdrawalError = 'The player or schedule changed. Preview the withdrawal again.';
  await get('withdrawConfirm').handlers.click();
  assert.equal(get('withdrawStatus').textContent, withdrawalError);
  withdrawalError = '';
  failResults = false;
  await get('withdrawConfirm').handlers.click();
  assert.match(get('withdrawStatus').textContent, /Rick withdrawn; 1 game/);
  assert.equal(get('withdrawConfirm').hidden, true);
  get('logOut').handlers.click();
  assert.deepEqual(get('withdrawName').children.map(option => option.value), [''], 'logging out clears player names');
  console.log('PASS: score navigation, player removal and confirmed withdrawal with preview and errors');
})().catch(error => { console.error(error); process.exitCode = 1; });
