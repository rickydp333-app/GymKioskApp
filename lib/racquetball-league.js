'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const SEASON = '2026-27';
const TOKEN_TTL = 7 * 86400000;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
class LeagueError extends Error {}

function scoreResult(input) {
  if (!input || typeof input !== 'object') throw new LeagueError('Enter match scores.');
  if (input.forfeit === true) {
    if (![1, 2].includes(input.winner)) throw new LeagueError('Choose the forfeit winner.');
    return { forfeit: true, winner: input.winner, games: [], points: input.winner === 1 ? [5, 0] : [0, 5], totals: [0, 0] };
  }
  if (!Array.isArray(input.games) || input.games.length < 2 || input.games.length > 3) throw new LeagueError('Enter two games, or three when a tiebreaker is needed.');
  const wins = [0, 0], totals = [0, 0];
  const games = input.games.map((game, index) => {
    if (wins.includes(2)) throw new LeagueError('Do not enter another game after a player has won two.');
    if (!Array.isArray(game) || game.length !== 2 || game.some(value => !Number.isSafeInteger(value) || value < 0 || value > 999)) throw new LeagueError('Scores must be whole numbers between 0 and 999.');
    const high = Math.max(...game), low = Math.min(...game), target = 15;
    if (high < target || high - low < 2 || (high > target && high - low !== 2)) throw new LeagueError(`Game ${index + 1} must reach ${target} and be won by two points.`);
    wins[game[0] > game[1] ? 0 : 1]++;
    totals[0] += game[0]; totals[1] += game[1];
    return game;
  });
  const winnerIndex = wins.indexOf(2);
  if (winnerIndex < 0) throw new LeagueError('The match must have a winner of two games.');
  const loserIndex = 1 - winnerIndex;
  const points = [0, 0];
  points[winnerIndex] = games.length === 2 ? 5 : 4;
  points[loserIndex] = games.length === 3 ? 2 : totals[loserIndex] >= 20 ? 1 : 0;
  return { forfeit: false, winner: winnerIndex + 1, games, points, totals };
}

function createLeague({ dataDir, now = Date.now, publicUrl = 'https://app.rdpsplace.me', adminEmails = [] }) {
  const db = new DatabaseSync(path.join(dataDir, 'racquetball.db'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
  const columns = db.prepare('PRAGMA table_info(league_schedule)').all().map(column => column.name);
  for (const [name, definition] of [
    ['player1', 'TEXT'], ['player2', 'TEXT'], ['season', `TEXT NOT NULL DEFAULT '${SEASON}'`],
    ['result', 'TEXT'], ['result_status', "TEXT NOT NULL DEFAULT 'scheduled'"], ['revision', 'INTEGER NOT NULL DEFAULT 0']
  ]) if (!columns.includes(name)) db.exec(`ALTER TABLE league_schedule ADD COLUMN ${name} ${definition}`);
  db.exec(`CREATE TABLE IF NOT EXISTS league_requests (
    id TEXT PRIMARY KEY, match_id TEXT NOT NULL, type TEXT NOT NULL, requester TEXT NOT NULL,
    recipient TEXT NOT NULL, payload TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
    revision INTEGER NOT NULL, expires_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE TABLE IF NOT EXISTS league_mail (
    id TEXT PRIMARY KEY, request_id TEXT NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL,
    text TEXT NOT NULL, html TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, sent_at TEXT
  );
  CREATE TABLE IF NOT EXISTS league_sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL);`);
  const mailColumns = db.prepare('PRAGMA table_info(league_mail)').all().map(column => column.name);
  if (!mailColumns.includes('requires_pending')) db.exec('ALTER TABLE league_mail ADD COLUMN requires_pending INTEGER NOT NULL DEFAULT 1');
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function deletePlayerRecord(email) {
    const member = db.prepare('SELECT source_id FROM website_players WHERE email=?').get(email);
    if (!member) throw new LeagueError('Player not found. Refresh the player list.');
    if (db.prepare('SELECT 1 FROM league_schedule WHERE player1=? OR player2=? LIMIT 1').get(email, email)) {
      throw new LeagueError('This player is linked to a scheduled game. Remove or reassign the linked games before deleting the player.');
    }
    const sourceId = member.source_id || `legacy:${hash(email)}`;
    db.prepare('INSERT OR IGNORE INTO removed_website_players (source_id, email_hash) VALUES (?,?)')
      .run(sourceId, member.source_id ? null : hash(email));
    db.prepare('DELETE FROM league_sessions WHERE email=?').run(email);
    db.prepare('DELETE FROM website_players WHERE email=?').run(email);
    return { success: true };
  }
  function deletePlayer(value) {
    if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new LeagueError('Choose a valid player.');
    return transaction(() => deletePlayerRecord(value.trim().toLowerCase()));
  }
  const escape = text => String(text).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const player = email => db.prepare('SELECT * FROM website_players WHERE email=?').get(email);
  const nameKey = name => name.trim().toLocaleLowerCase('en-CA');
  function calendarPlayers(entry) {
    if (entry.kind !== 'event') return null;
    const found = /^Week \d+: (.+?) \(home\) vs (.+?) \(away\)$/.exec(entry.title);
    if (!found || !found[1].trim() || !found[2].trim() || nameKey(found[1]) === nameKey(found[2])) return null;
    return [found[1].trim(), found[2].trim()];
  }
  function withdrawalPreview(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 120 || /[\x00-\x1f]/.test(value)) throw new LeagueError('Enter the player name exactly as shown in the schedule.');
    const name = value.trim(), key = nameKey(name);
    const members = db.prepare('SELECT email,full_name,source_id FROM website_players').all().filter(member => nameKey(member.full_name) === key);
    if (members.length > 1) throw new LeagueError('Multiple registrations have this name. Resolve the duplicate names before withdrawing a player.');
    const member = members[0] || null;
    const matches = db.prepare("SELECT * FROM league_schedule WHERE season=? AND kind IN ('match','event') ORDER BY date,start_time,id").all(SEASON)
      .filter(entry => {
        const named = calendarPlayers(entry);
        if (named) return named.some(participant => nameKey(participant) === key);
        return entry.kind === 'match' && [entry.player1, entry.player2].some(email => email && nameKey(player(email)?.full_name || '') === key);
      });
    if (!matches.length && !member) throw new LeagueError('No player or games found with that exact name.');
    if (member && db.prepare('SELECT 1 FROM league_schedule WHERE season!=? AND (player1=? OR player2=?) LIMIT 1').get(SEASON, member.email, member.email)) {
      throw new LeagueError('This player is linked to games in another season. Resolve those games before withdrawing the player.');
    }
    const fingerprint = hash(JSON.stringify({ key, member, matches }));
    return {
      success: true, name, fingerprint, removesRegistration: !!member,
      matches: matches.map(entry => ({ id: entry.id, date: entry.date, title: entry.title, status: entry.result_status, hasResult: !!entry.result }))
    };
  }
  function withdrawPlayer(name, fingerprint) {
    return transaction(() => {
      const preview = withdrawalPreview(name);
      if (typeof fingerprint !== 'string' || fingerprint !== preview.fingerprint) throw new LeagueError('The player or schedule changed. Preview the withdrawal again.');
      for (const entry of preview.matches) {
        db.prepare('DELETE FROM league_mail WHERE sent_at IS NULL AND request_id IN (SELECT id FROM league_requests WHERE match_id=?)').run(entry.id);
        invalidate(entry.id);
        db.prepare('DELETE FROM league_schedule WHERE id=?').run(entry.id);
      }
      if (preview.removesRegistration) {
        const member = db.prepare('SELECT email,full_name FROM website_players').all().find(row => nameKey(row.full_name) === nameKey(preview.name));
        deletePlayerRecord(member.email);
      }
      return { success: true, removedGames: preview.matches.length, removedRegistration: preview.removesRegistration };
    });
  }
  function match(id) {
    const entry = db.prepare('SELECT * FROM league_schedule WHERE id=?').get(id);
    if (!entry || entry.kind !== 'match') throw new LeagueError('Scheduled match not found.');
    return entry;
  }
  function participant(entry, email) {
    if (!entry.player1 || !entry.player2 || ![entry.player1, entry.player2].includes(email)) throw new LeagueError('You can only manage matches you are scheduled to play.');
  }
  function logIn(payload = {}) {
    const email = String(payload?.email || '').trim().toLowerCase();
    if (!payload || typeof payload.pin !== 'string' || !/^\d{4}$/.test(payload.pin)) throw new LeagueError('Email or PIN was not accepted.');
    const member = player(email);
    if (!member?.pin_hash || !member.pin_salt) throw new LeagueError('Email or PIN was not accepted. New registrations may still be uploading.');
    if (member.locked_until > now()) throw new LeagueError('Too many attempts. Try again in one minute.');
    const candidate = crypto.scryptSync(payload.pin, member.pin_salt, 64);
    if (!crypto.timingSafeEqual(candidate, Buffer.from(member.pin_hash, 'hex'))) {
      const attempts = member.locked_until ? 1 : member.failed_attempts + 1;
      db.prepare('UPDATE website_players SET failed_attempts=?,locked_until=? WHERE email=?').run(attempts, attempts >= 5 ? now() + 60000 : 0, email);
      throw new LeagueError(attempts >= 5 ? 'Too many attempts. Try again in one minute.' : 'Email or PIN was not accepted.');
    }
    db.prepare('UPDATE website_players SET failed_attempts=0,locked_until=0 WHERE email=?').run(email);
    db.prepare('DELETE FROM league_sessions WHERE expires_at < ?').run(now());
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO league_sessions VALUES (?,?,?)').run(hash(token), email, now() + 30 * 60000);
    return { success: true, token, member: { fullName: member.full_name, email } };
  }
  function session(token) {
    if (typeof token !== 'string') return null;
    return db.prepare('SELECT email FROM league_sessions WHERE token_hash=? AND expires_at>?').get(hash(token), now())?.email || null;
  }
  function logOut(token) { if (typeof token === 'string') db.prepare('DELETE FROM league_sessions WHERE token_hash=?').run(hash(token)); }
  function publicMatch(entry) {
    const expiredScore = entry.result_status === 'pending' &&
      !db.prepare("SELECT 1 FROM league_requests WHERE match_id=? AND revision=? AND status='pending' AND expires_at>?").get(entry.id, entry.revision, now());
    return {
      id: entry.id, title: entry.title, kind: entry.kind, date: entry.date, startTime: entry.start_time, endTime: entry.end_time,
      location: entry.location, notes: entry.notes, season: entry.season, status: expiredScore ? 'scheduled' : entry.result_status,
      player1Name: player(entry.player1)?.full_name || null, player2Name: player(entry.player2)?.full_name || null,
      result: entry.result_status === 'confirmed' && entry.result ? JSON.parse(entry.result) : null
    };
  }
  function schedule(month) {
    return db.prepare('SELECT * FROM league_schedule WHERE date>=? AND date<? ORDER BY date,start_time,id').all(`${month}-01`, `${month}-32`).map(publicMatch);
  }
  function myMatches(email) {
    return db.prepare('SELECT * FROM league_schedule WHERE player1=? OR player2=? ORDER BY date,start_time').all(email, email).map(entry => ({
      ...publicMatch(entry), mySide: entry.player1 === email ? 1 : 2,
      pending: db.prepare("SELECT id,type,payload,expires_at,requester,recipient,status FROM league_requests WHERE match_id=? AND revision=? AND status IN ('pending','disputed') ORDER BY rowid DESC")
        .all(entry.id, entry.revision).map(request => ({
          id: request.id, type: request.type, payload: JSON.parse(request.payload), status: request.expires_at <= now() && request.status === 'pending' ? 'expired' : request.status,
          canRespond: request.recipient === email && request.status === 'pending' && request.expires_at > now()
        }))
    }));
  }
  function conflicts(entry, slot) {
    const existing = db.prepare(`SELECT * FROM league_schedule WHERE id!=? AND date=? AND start_time<? AND end_time>?`).all(entry.id, slot.date, slot.endTime, slot.startTime);
    if (existing.some(other => (entry.location && other.location.toLowerCase() === entry.location.toLowerCase()) ||
        [entry.player1, entry.player2].filter(Boolean).some(email => [other.player1, other.player2].includes(email)))) {
      throw new LeagueError('That time conflicts with another booking for a player or the same court.');
    }
  }
  function validSlot(slot) {
    if (!slot || typeof slot.date !== 'string' || !/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(slot.date) ||
        !Number.isFinite(Date.parse(`${slot.date}T00:00:00Z`)) || new Date(`${slot.date}T00:00:00Z`).toISOString().slice(0, 10) !== slot.date ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.endTime) || slot.endTime <= slot.startTime) {
      throw new LeagueError('Enter a valid date and start/end times on the same day in Eastern Time.');
    }
    return { date: slot.date, startTime: slot.startTime, endTime: slot.endTime };
  }
  function saveSchedule(payload, id, updating = false) {
    return transaction(() => {
      const old = updating ? db.prepare('SELECT * FROM league_schedule WHERE id=?').get(id) : null;
      if (updating && !old) throw new LeagueError('Schedule entry not found.');
      const slot = validSlot(payload);
      for (const [field, limit] of [['title', 120], ['location', 160], ['notes', 1000]]) {
        const value = payload[field] ?? '';
        if (typeof value !== 'string' || value.length > limit || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new LeagueError(`Invalid ${field}.`);
      }
      if (!payload.title?.trim() || !['match', 'practice', 'event'].includes(payload.kind)) throw new LeagueError('Enter a title and valid event type.');
      const entry = { id: id || crypto.randomUUID(), player1: payload.player1 || null, player2: payload.player2 || null, location: (payload.location || '').trim() };
      if (payload.kind === 'match' && (!entry.player1 || !entry.player2 || entry.player1 === entry.player2 || !player(entry.player1) || !player(entry.player2))) throw new LeagueError('Choose two different registered players for a match.');
      if (payload.kind !== 'match') { entry.player1 = null; entry.player2 = null; }
      if (old?.result_status === 'confirmed') {
        const named = calendarPlayers(old);
        const unchangedNamed = named && payload.kind === 'event' &&
          JSON.stringify(named.map(nameKey)) === JSON.stringify((calendarPlayers({ kind: payload.kind, title: payload.title.trim() }) || []).map(nameKey));
        const linkedNamed = named && payload.kind === 'match' &&
          named.every((name, index) => nameKey(name) === nameKey(player([entry.player1, entry.player2][index]).full_name));
        if (named ? !unchangedNamed && !linkedNamed : old.player1 !== entry.player1 || old.player2 !== entry.player2 || old.kind !== payload.kind) {
          throw new LeagueError('Cannot change players or type on a confirmed match. Clear its result first.');
        }
      }
      conflicts(entry, slot);
      if (old) {
        db.prepare(`UPDATE league_schedule SET title=?,kind=?,date=?,start_time=?,end_time=?,location=?,notes=?,player1=?,player2=?,revision=revision+1,
          result_status=CASE WHEN result_status='confirmed' THEN 'confirmed' ELSE 'scheduled' END WHERE id=?`)
          .run(payload.title.trim(), payload.kind, slot.date, slot.startTime, slot.endTime, entry.location, (payload.notes || '').trim(), entry.player1, entry.player2, entry.id);
        invalidate(entry.id);
      } else db.prepare(`INSERT INTO league_schedule(id,title,kind,date,start_time,end_time,location,notes,player1,player2,season) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
        .run(entry.id, payload.title.trim(), payload.kind, slot.date, slot.startTime, slot.endTime, entry.location, (payload.notes || '').trim(), entry.player1, entry.player2, SEASON);
      return { success: true, event: publicMatch(db.prepare('SELECT * FROM league_schedule WHERE id=?').get(entry.id)) };
    });
  }
  function invalidate(id) {
    db.prepare("UPDATE league_requests SET status='superseded' WHERE match_id=? AND status IN ('pending','disputed')").run(id);
  }
  function deleteSchedule(id) {
    return transaction(() => {
      if (!db.prepare('DELETE FROM league_schedule WHERE id=?').run(id).changes) throw new LeagueError('Schedule entry not found.');
      invalidate(id);
      return { success: true };
    });
  }
  function queueMail(requestId, recipient, subject, text, requiresPending = false, link = `${publicUrl}/racquetball`) {
    const body = text.includes(link) ? text : `${text}\n\nOpen Racquetball website: ${link}`;
    const html = `<p>${escape(body).replace(/\n/g, '<br>')}</p><p><a href="${escape(link)}">Open Racquetball website</a></p>`;
    db.prepare('INSERT INTO league_mail(id,request_id,recipient,subject,text,html,requires_pending) VALUES(?,?,?,?,?,?,?)')
      .run(crypto.randomUUID(), requestId, recipient, subject, body, html, requiresPending ? 1 : 0);
  }
  function matchDetails(entry, result) {
    const scores = result.forfeit
      ? `Forfeit; winner: ${player(result.winner === 1 ? entry.player1 : entry.player2).full_name}`
      : result.games.map((game, index) => `Game ${index + 1}: ${game[0]} - ${game[1]}`).join('\n');
    return `${player(entry.player1).full_name} (home) vs ${player(entry.player2).full_name} (away)\n${entry.date}, ${entry.start_time} - ${entry.end_time} Eastern Time\n${scores}`;
  }
  function createRequest(entry, email, type, payload) {
    const recipient = entry.player1 === email ? entry.player2 : entry.player1;
    const token = crypto.randomBytes(32).toString('hex'), id = crypto.randomUUID();
    const expires = now() + TOKEN_TTL;
    db.prepare(`INSERT INTO league_requests(id,match_id,type,requester,recipient,payload,token_hash,revision,expires_at) VALUES(?,?,?,?,?,?,?,?,?)`)
      .run(id, entry.id, type, email, recipient, JSON.stringify(payload), hash(token), entry.revision, expires);
    const link = `${publicUrl}/racquetball/confirm#${token}`;
    const heading = type === 'score' ? 'Confirm Racquetball score' : 'Respond to Racquetball rescheduling';
    const details = type === 'score' ? matchDetails(entry, payload)
      : payload.options.map(slot => `${slot.date}: ${slot.startTime} - ${slot.endTime} Eastern Time`).join('\n');
    const text = `${player(email).full_name} sent a request for "${entry.title}".\n${details}\n\nReview and confirm or decline: ${link}\nExpires in 7 days. Nothing changes until you explicitly confirm on the website.`;
    if (type === 'score') {
      queueMail(id, email, 'Racquetball score submitted', `You submitted this score for opponent confirmation:\n${details}\n\nOnly confirmed results count in the standings.`);
    }
    queueMail(id, recipient, heading, text, true, link);
    return { success: true, requestId: id, emailStatus: 'queued', message: 'Request saved. The opponent confirmation email is queued for delivery.' };
  }
  function submitScore(id, email, input) {
    return transaction(() => {
      const entry = match(id); participant(entry, email);
      if (entry.player1 !== email) throw new LeagueError('Only the home player can submit scores. The away player confirms or disputes them.');
      if (['confirmed', 'disputed'].includes(entry.result_status)) throw new LeagueError('This result is confirmed or disputed; an administrator must resolve changes.');
      const result = scoreResult(input);
      const pending = db.prepare("SELECT 1 FROM league_requests WHERE match_id=? AND status='pending' AND expires_at>?").get(id, now());
      if (pending) throw new LeagueError('Wait for the existing score or rescheduling request to be resolved.');
      invalidate(id);
      db.prepare("UPDATE league_schedule SET result_status='pending' WHERE id=?").run(id);
      return createRequest(entry, email, 'score', result);
    });
  }
  function propose(id, email, input) {
    return transaction(() => {
      const entry = match(id); participant(entry, email);
      if (entry.result_status === 'pending' && !db.prepare("SELECT 1 FROM league_requests WHERE match_id=? AND status='pending' AND expires_at>?").get(id, now())) {
        db.prepare("UPDATE league_schedule SET result_status='scheduled' WHERE id=?").run(id);
        entry.result_status = 'scheduled';
      }
      if (entry.result_status !== 'scheduled') throw new LeagueError('Only unplayed scheduled matches can be rescheduled.');
      if (!Array.isArray(input?.options) || !input.options.length || input.options.length > 3) throw new LeagueError('Suggest one to three alternatives.');
      const options = input.options.map(validSlot);
      if (new Set(options.map(slot => JSON.stringify(slot))).size !== options.length) throw new LeagueError('Choose different alternatives.');
      options.forEach(slot => conflicts(entry, slot));
      if (db.prepare("SELECT 1 FROM league_requests WHERE match_id=? AND status='pending' AND expires_at>?").get(id, now())) throw new LeagueError('A request is already awaiting your opponent.');
      invalidate(id);
      return createRequest(entry, email, 'reschedule', { options });
    });
  }
  function getRequest(token, requestId, email) {
    const request = token ? db.prepare('SELECT * FROM league_requests WHERE token_hash=?').get(hash(token)) :
      db.prepare('SELECT * FROM league_requests WHERE id=? AND recipient=?').get(requestId, email);
    if (!request || request.status !== 'pending' || request.expires_at <= now()) throw new LeagueError('This confirmation link is invalid, expired, or already used.');
    const entry = match(request.match_id);
    if (entry.revision !== request.revision) throw new LeagueError('This request is no longer current.');
    return { request, entry };
  }
  function review(token) {
    const { request, entry } = getRequest(token);
    return { success: true, type: request.type, match: publicMatch(entry), payload: JSON.parse(request.payload), expiresAt: request.expires_at };
  }
  function respond({ token, requestId, email, decision, option }) {
    if (!['approve', 'decline'].includes(decision)) throw new LeagueError('Choose approve or decline.');
    return transaction(() => {
      const { request, entry } = getRequest(token, requestId, email);
      const payload = JSON.parse(request.payload);
      if (decision === 'approve') {
        if (request.type === 'score') {
          db.prepare("UPDATE league_schedule SET result=?,result_status='confirmed',revision=revision+1 WHERE id=?").run(JSON.stringify(payload), entry.id);
        } else {
          if (!Number.isInteger(option) || !payload.options[option]) throw new LeagueError('Choose one proposed time.');
          const slot = payload.options[option]; conflicts(entry, slot);
          db.prepare('UPDATE league_schedule SET date=?,start_time=?,end_time=?,revision=revision+1 WHERE id=?').run(slot.date, slot.startTime, slot.endTime, entry.id);
        }
      } else if (request.type === 'score') db.prepare("UPDATE league_schedule SET result_status='disputed' WHERE id=?").run(entry.id);
      db.prepare('UPDATE league_requests SET status=? WHERE id=?').run(decision === 'approve' ? 'approved' : request.type === 'score' ? 'disputed' : 'declined', request.id);
      let message;
      if (request.type === 'score') {
        const details = matchDetails(entry, payload);
        if (decision === 'approve') {
          queueMail(request.id, request.requester, 'Racquetball score confirmed', `Your opponent confirmed the score. The schedule and standings have been updated.\n\n${details}`);
          message = 'Approved. The schedule and standings are updated; confirmation email is queued.';
        } else {
          const admins = [...new Set(adminEmails.map(value => String(value).trim().toLowerCase()).filter(Boolean))];
          for (const admin of admins) {
            queueMail(request.id, admin, 'Racquetball score disputed', `The opponent disputed this score. Please discuss it with both players and resolve it in the administrator page.\n\n${details}`, false, `${publicUrl}/admin/racquetball`);
          }
          queueMail(request.id, request.requester, 'Racquetball score disputed', `Your opponent disputed the submitted score. An administrator must resolve it.\n\n${details}`);
          message = admins.length ? 'Score disputed. An administrator notification is queued.' : 'Score disputed, but no administrator email is configured. Please contact an administrator.';
          if (!admins.length) console.error('Racquetball score dispute: no administrator email is configured.');
        }
      } else if (decision === 'approve') {
        const slot = payload.options[option];
        const text = `${player(request.recipient).full_name} accepted the new time for "${entry.title}".\n${slot.date}, ${slot.startTime} - ${slot.endTime} Eastern Time\n\nThe shared schedule has been updated.`;
        queueMail(request.id, request.requester, 'Racquetball rescheduling confirmed', text);
        queueMail(request.id, request.recipient, 'Racquetball rescheduling confirmed', text);
        message = 'Approved. The schedule is updated and confirmation emails are queued.';
      } else {
        queueMail(request.id, request.requester, 'Racquetball rescheduling declined', `Your opponent declined the proposed alternatives for "${entry.title}". The original time remains ${entry.date}, ${entry.start_time} - ${entry.end_time} Eastern Time.`);
        message = 'Rescheduling declined. The original time remains; the player will be notified.';
      }
      return { success: true, message };
    });
  }
  function correctResult(id, input) {
    const result = input?.clear === true ? null : scoreResult(input);
    return transaction(() => {
      const entry = db.prepare('SELECT * FROM league_schedule WHERE id=?').get(id);
      if (!entry) throw new LeagueError('Scheduled match not found.');
      const named = calendarPlayers(entry);
      if (entry.kind === 'match' ? !entry.player1 || !entry.player2 : !named) throw new LeagueError('Choose a scheduled match with two players.');
      if (result && named) result.calendarPlayers = named;
      db.prepare('UPDATE league_schedule SET result=?,result_status=?,revision=revision+1 WHERE id=?').run(result ? JSON.stringify(result) : null, result ? 'confirmed' : 'scheduled', id);
      invalidate(id);
      return { success: true };
    });
  }
  function standings() {
    const members = db.prepare('SELECT email,full_name FROM website_players').all();
    const rows = new Map(members.map(member => [`email:${member.email}`, {
      name: member.full_name, played: 0, wins: 0, losses: 0, points: 0, scored: 0, conceded: 0, differential: 0
    }]));
    const namedRows = new Map();
    const rowForName = name => {
      const key = nameKey(name);
      const matching = members.filter(member => nameKey(member.full_name) === key);
      if (matching.length === 1) return rows.get(`email:${matching[0].email}`);
      if (!namedRows.has(key)) namedRows.set(key, {
        name: matching.length > 1 ? `${name} (unlinked)` : name,
        played: 0, wins: 0, losses: 0, points: 0, scored: 0, conceded: 0, differential: 0
      });
      return namedRows.get(key);
    };
    for (const entry of db.prepare("SELECT * FROM league_schedule WHERE season=? AND kind='event'").all(SEASON)) {
      for (const name of calendarPlayers(entry) || []) rowForName(name);
    }
    for (const entry of db.prepare("SELECT * FROM league_schedule WHERE season=? AND result_status='confirmed'").all(SEASON)) {
      const result = JSON.parse(entry.result);
      const participants = entry.kind === 'match' ? [rows.get(`email:${entry.player1}`), rows.get(`email:${entry.player2}`)]
        : (result.calendarPlayers || []).map(rowForName);
      participants.forEach((row, index) => {
        if (!row) return;
        row.played++; row.wins += result.winner === index + 1 ? 1 : 0; row.losses += result.winner === index + 1 ? 0 : 1;
        row.points += result.points[index]; row.scored += result.totals[index]; row.conceded += result.totals[1 - index];
        row.differential = row.scored - row.conceded;
      });
    }
    const sorted = [...rows.values(), ...namedRows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.differential - a.differential || a.name.localeCompare(b.name));
    sorted.forEach((row, index) => {
      const previous = sorted[index - 1];
      row.rank = previous && row.points === previous.points && row.wins === previous.wins && row.differential === previous.differential ? previous.rank : index + 1;
    });
    return { success: true, season: SEASON, standings: sorted };
  }
  function adminMatches() {
    return db.prepare("SELECT * FROM league_schedule WHERE kind IN ('match','event') ORDER BY date,start_time").all()
      .filter(entry => entry.kind === 'match' || calendarPlayers(entry))
      .map(entry => {
        const named = calendarPlayers(entry);
        return {
          ...publicMatch(entry), player1: entry.player1, player2: entry.player2,
          player1Name: named ? named[0] : player(entry.player1)?.full_name || null,
          player2Name: named ? named[1] : player(entry.player2)?.full_name || null,
          requests: db.prepare("SELECT type,payload,status FROM league_requests WHERE match_id=? AND status IN ('pending','disputed')").all(entry.id).map(row => ({ ...row, payload: JSON.parse(row.payload) }))
        };
      });
  }
  function adminSchedule(month) {
    return db.prepare('SELECT * FROM league_schedule WHERE date>=? AND date<? ORDER BY date,start_time').all(`${month}-01`, `${month}-32`)
      .map(entry => ({ ...publicMatch(entry), player1: entry.player1 || '', player2: entry.player2 || '' }));
  }
  function pendingMail() {
    return db.prepare(`SELECT m.* FROM league_mail m JOIN league_requests r ON m.request_id=r.id
      WHERE m.sent_at IS NULL AND (m.requires_pending=0 OR (r.status='pending' AND r.expires_at>?)) ORDER BY m.rowid LIMIT 20`).all(now());
  }
  function mailSent(id) { db.prepare('UPDATE league_mail SET sent_at=?,last_error=NULL WHERE id=?').run(new Date(now()).toISOString(), id); }
  function mailFailed(id, error) { db.prepare('UPDATE league_mail SET attempts=attempts+1,last_error=? WHERE id=?').run(String(error).slice(0, 500), id); }
  return { logIn, session, logOut, deletePlayer, withdrawalPreview, withdrawPlayer, schedule, myMatches, saveSchedule, deleteSchedule, submitScore, propose, review, respond, correctResult, standings, adminMatches, adminSchedule, pendingMail, mailSent, mailFailed, close: () => db.close() };
}
module.exports = { createLeague, scoreResult, SEASON, LeagueError };
