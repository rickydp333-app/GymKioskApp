'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.classList = { add() {}, toggle() {} };
    this._text = '';
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  appendChild(child) { this.children.push(child); return child; }
  replaceChildren(...children) { this.children = children; this._text = ''; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  querySelectorAll() { return this.children.filter(child => child.attributes['aria-pressed'] !== undefined); }
}

class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : ['2026-12-10T12:00:00Z'])); }
  static now() { return Date.parse('2026-12-10T12:00:00Z'); }
}

const events = [
  { date: '2026-12-07', title: 'Week 1: Hussain (home) vs John (away)', kind: 'event', startTime: '17:00', endTime: '18:30', location: 'Court', notes: 'Calendar only. Score entry and rescheduling require registered player assignments.', result: { games: [[15, 10], [15, 10]], forfeit: false } },
  { date: '2026-12-07', title: 'League match', kind: 'match', player1Name: 'Rick', player2Name: 'Nate', startTime: '19:00', endTime: '20:30', location: 'Court', notes: '' },
  { date: '2026-12-08', title: 'Practice <group>', kind: 'practice', startTime: '17:00', endTime: '18:30', location: '', notes: '' },
  { date: '2026-12-09', title: 'League match', kind: 'match', player1Name: 'Adam', player2Name: 'Dave', startTime: '17:00', endTime: '18:30', location: 'Court', notes: '', result: { forfeit: true, winner: 2, games: [] } }
];

async function checkCalendar(file, kiosk) {
  const nodes = new Map(), listeners = {};
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  const document = {
    readyState: 'loading', getElementById: get, createElement: () => new Element(),
    addEventListener: (name, callback) => { listeners[name] = callback; }
  };
  let selected = '';
  const window = { racquetballCalendarScore: { create: () => null }, leaguePortal: {
    api: async () => ({ success: true, events }),
    matchesForDate: date => { selected = date; }
  } };
  const context = {
    document, window, Date: FixedDate, Intl, AbortSignal,
    fetch: async () => ({ ok: true, json: async () => ({ success: true, events }) })
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  if (kiosk) listeners['league-calendar-refresh']();
  await new Promise(resolve => setImmediate(resolve));
  const calendar = get(kiosk ? 'racquetballCalendar' : 'calendar');
  const day = calendar.children.find(child => child.attributes['aria-label']?.includes('December 7, 2026'));
  assert(day, `${file} should render the scheduled date`);
  assert(day.textContent.includes('Hussain (home) vs John (away)'));
  assert(day.textContent.includes('Rick vs Nate'));
  assert(day.textContent.includes('Scores (home–away): 15–10, 15–10'));
  assert(day.attributes['aria-label'].includes('Scores (home–away): 15–10, 15–10'));
  assert(!day.children.find(child => child.textContent.includes('Rick vs Nate')).textContent.includes('Scores'), 'unplayed games must not show a score');
  assert(!day.textContent.includes('1 event') && !day.textContent.includes('2 events'));
  assert(day.attributes['aria-label'].includes('Hussain') && day.attributes['aria-label'].includes('Nate'));
  const practice = calendar.children.find(child => child.attributes['aria-label']?.includes('December 8, 2026'));
  assert(practice.textContent.includes('Practice <group>'), 'non-match titles should remain visible as text');
  const forfeit = calendar.children.find(child => child.attributes['aria-label']?.includes('December 9, 2026'));
  assert(forfeit.textContent.includes('Adam vs Dave · Forfeit: away wins'));
  assert(forfeit.attributes['aria-label'].includes('Forfeit: away wins'));
  day.listeners.click();
  assert.equal(selected, '2026-12-07', 'selecting the day still opens its matches');
  const details = get(kiosk ? 'racquetballScheduleEmpty' : 'dayEvents').textContent;
  assert(details.includes('Hussain') && details.includes('Rick'), 'selected day retains event details');
  assert(details.includes('Confirmed scores (home–away): 15–10, 15–10'), 'confirmed scores are visible in selected day details');
  if (!kiosk) assert(details.includes('administrators can enter scores here'), 'calendar-only notice must explain admin score entry');
}

(async () => {
  await checkCalendar('js/racquetball-web.js', false);
  await checkCalendar('js/racquetball.js', true);
  console.log('PASS: web and kiosk calendar names, multiple events, accessibility and date selection');
})().catch(error => { console.error(error); process.exitCode = 1; });
