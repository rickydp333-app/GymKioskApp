'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor() { this.children = []; this.handlers = {}; this.value = ''; this.isConnected = true; }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  addEventListener(type, handler) { this.handlers[type] = handler; }
  setAttribute(name, value) { this[name] = value; }
  focus() {}
  remove() { this.isConnected = false; this.parent.children = this.parent.children.filter(child => child !== this); }
}
const nodes = new Map();
const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
const dispatched = [];
const document = { getElementById: get, createElement: () => new Element(), dispatchEvent: event => dispatched.push(event.type) };
let admin = false, expire = false, invalid = false, confirm = true;
const writes = [];
const fetch = async (url, options) => {
  if (url === '/api/auth/login') return { ok: true, json: async () => ({ success: true, sessionId: 'token' }) };
  if (url === '/api/admin/racquetball/matches') return admin
    ? { ok: true, json: async () => ({ success: true, matches: [] }) }
    : { ok: false, status: 403, json: async () => ({ error: 'Not authorized' }) };
  if (url === '/api/admin/racquetball/matches/game-1/result') {
    assert.equal(options.headers.Authorization, 'Bearer token');
    if (expire) return { ok: false, status: 401, json: async () => ({ error: 'Expired' }) };
    if (invalid) return { ok: false, status: 400, json: async () => ({ error: 'Invalid scores' }) };
    writes.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ success: true }) };
  }
  throw new Error(`Unexpected request: ${url}`);
};
const window = { confirm: () => confirm };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'racquetball-calendar-score.js'), 'utf8'),
  { window, document, fetch, AbortSignal, Event: class { constructor(type) { this.type = type; } } });
const event = { id: 'game-1', kind: 'event', title: 'Week 2: Mauro (home) vs Dave (away)', result: null };
const submit = form => form.handlers.submit({ preventDefault() {} });

(async () => {
  assert.equal(window.racquetballCalendarScore.create({ kind: 'practice', title: 'Practice' }), null);
  const editor = window.racquetballCalendarScore.create(event);
  editor.children[0].handlers.click();
  let login = editor.children[1];
  login.children[1].children[0].value = 'test@example.test';
  login.children[2].children[0].value = 'test-password';
  await submit(login);
  assert.equal(login.children.at(-1).textContent, 'Not authorized');
  assert.equal(login.children[2].children[0].value, '');
  assert.equal(writes.length, 0);
  admin = true;
  login.children[2].children[0].value = 'test-password';
  await submit(login);
  const form = editor.children[1];
  assert.equal(form.children[0].textContent, 'Mauro (home) vs Dave (away)');
  assert.equal(form.children[1].textContent, 'Game 1 · Mauro');
  assert.equal(form.children[2].textContent, 'Game 1 · Dave');
  for (const [index, value] of [[1, '15'], [2, '5'], [3, '15'], [4, '3']]) form.children[index].children[0].value = value;
  confirm = false;
  await submit(form);
  assert.equal(writes.length, 0);
  confirm = true;
  await submit(form);
  assert.deepEqual(writes[0], { games: [[15, 5], [15, 3]] });
  assert(dispatched.includes('league-calendar-refresh'));
  assert.match(get('scoreUpdateStatus').textContent, /Score confirmed/);
  form.children[7].children[0].value = '2';
  await submit(form);
  assert.deepEqual(writes[1], { forfeit: true, winner: 2 });
  const existing = window.racquetballCalendarScore.create({
    id: 'game-1', kind: 'match', title: 'Rematch', player1Name: 'Mauro', player2Name: 'Dave',
    result: { forfeit: false, games: [[15, 5], [10, 15], [15, 9]] }
  });
  existing.children[0].handlers.click();
  const existingForm = existing.children[1];
  assert.equal(existingForm.children[5].children[0].value, 15);
  invalid = true;
  await submit(existingForm);
  assert.equal(existingForm.children.at(-1).textContent, 'Invalid scores');
  assert.equal(writes.length, 2, 'invalid results must not be reported as saved');
  invalid = false;
  expire = true;
  await submit(form);
  assert.match(get('scoreUpdateStatus').textContent, /session expired/);
  assert.equal(get('calendarAdminSignOut').hidden, true);
  assert.equal(editor.children[1].children[0].textContent, 'Administrator sign in');
  console.log('PASS: calendar score authorization, confirmation, forfeits and expired sessions');
})().catch(error => { console.error(error); process.exitCode = 1; });
