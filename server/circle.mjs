import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const token = () => randomBytes(24).toString('base64url');
const valid = (x) => typeof x === 'string' && /^[\w-]{32}$/.test(x);
const hash = (x) => createHash('sha256').update(x).digest('hex');
const day = 86400000;
const fail = (status) => {
  throw Object.assign(new Error('circle'), { status });
};
const scarves = new Set(['Poppy', 'Mint', 'Blueberry', 'Honey', 'Lilac']);
const moments = new Set(['hello', 'break', 'evening']);
const reasons = new Set(['nickname', 'harassment', 'spam']);

import { nickname } from './nickname.mjs';

export function circle(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS cats(
 id TEXT PRIMARY KEY,name TEXT NOT NULL,scarf TEXT NOT NULL,session TEXT UNIQUE,until INTEGER,recovery TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS invites(
 owner TEXT PRIMARY KEY REFERENCES cats ON DELETE CASCADE,code TEXT UNIQUE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS pairs(
 id TEXT PRIMARY KEY,a TEXT REFERENCES cats ON DELETE CASCADE,b TEXT REFERENCES cats ON DELETE CASCADE,
 accepted INTEGER DEFAULT 0,created INTEGER,passes INTEGER DEFAULT 0,UNIQUE(a,b),CHECK(a<>b));
 CREATE INDEX IF NOT EXISTS secondcat ON pairs(b);
 CREATE TABLE IF NOT EXISTS moves(
 pair TEXT REFERENCES pairs ON DELETE CASCADE,who TEXT REFERENCES cats ON DELETE CASCADE,
 sent INTEGER, welcomed INTEGER,PRIMARY KEY(pair,who));
 CREATE TABLE IF NOT EXISTS highlights(
 id TEXT PRIMARY KEY,author TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,
 kind TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS byauthor ON highlights(author);
 CREATE INDEX IF NOT EXISTS bytime ON highlights(created);
 CREATE TABLE IF NOT EXISTS deliveries(
 post TEXT NOT NULL REFERENCES highlights ON DELETE CASCADE,
 pair TEXT NOT NULL REFERENCES pairs ON DELETE CASCADE,
 viewer TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,
 reaction TEXT CHECK(reaction IN ('heart','wave')), PRIMARY KEY(post,pair));
 CREATE INDEX IF NOT EXISTS byviewer ON deliveries(viewer);
 CREATE INDEX IF NOT EXISTS bypair ON deliveries(pair);
 CREATE TRIGGER IF NOT EXISTS last_delivery AFTER DELETE ON deliveries
 WHEN NOT EXISTS (SELECT 1 FROM deliveries WHERE post=OLD.post)
 BEGIN DELETE FROM highlights WHERE id=OLD.post; END;
 CREATE TABLE IF NOT EXISTS blocks(
 id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,
 target TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,name TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(owner,target));
 CREATE TABLE IF NOT EXISTS reports(
 id TEXT PRIMARY KEY,reporter TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,
 target TEXT NOT NULL REFERENCES cats ON DELETE CASCADE,reason TEXT NOT NULL,
 nickname TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS reporttime ON reports(created);`);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  // Legacy snapshots are never returned. Preserve their existing expiry
  // deadlines instead of dropping or rewriting an operator's visit table.
  const legacy = all('PRAGMA table_info(moves)').some((column) => column.name === 'score');
  const support = process.env.CIRCLE_SUPPORT_EMAIL;
  const count = (id) => get('SELECT count(*) AS n FROM pairs WHERE a=? OR b=?', id, id).n;
  function processAction(body, cookie, now) {
    const { action, name, scarf, code, id } = body;
    const newSession = action === 'create' || action === 'recover';
    if (newSession && body.adult !== true) fail(403);
    const out = {};
    let me;
    if (action === 'create' || action === 'edit') {
      if (!scarves.has(scarf) || !nickname(name)) fail(400);
    }
    if (newSession) {
      if (action === 'recover') {
        if (!valid(code)) fail(401);
        me = get('SELECT id FROM cats WHERE recovery=?', hash(code));
        if (!me) fail(401);
        run('DELETE FROM invites WHERE owner=?', me.id);
      } else {
        if (get('SELECT count(*) AS n FROM cats').n >= 10000) fail(429);
        me = { id: token() };
        run('INSERT INTO cats(id,name,scarf) VALUES(?,?,?)', me.id, nickname(name), scarf);
      }
      out.cookie = token();
      run(
        'UPDATE cats SET session=?,until=?,recovery=NULL WHERE id=?',
        hash(out.cookie),
        now + 365 * day,
        me.id,
      );
    } else {
      if (!valid(cookie) || !valid(body.device)) fail(401);
      me = get('SELECT id FROM cats WHERE session=? AND id=? AND until>?', hash(cookie), body.device, now);
      if (!me) fail(401);
    }
    const uid = me.id;
    if (action === 'delete' || action === 'logout') {
      if (action === 'delete') run('DELETE FROM cats WHERE id=?', uid);
      else run('UPDATE cats SET session=NULL WHERE id=?', uid);
      return { cookie: '', data: { closed: true } };
    }
    if (newSession || action === 'backup') {
      out.recovery = token();
      run('UPDATE cats SET recovery=? WHERE id=?', hash(out.recovery), uid);
    } else if (action === 'edit') {
      run('UPDATE cats SET name=?,scarf=? WHERE id=?', nickname(name), scarf, uid);
    } else if (action === 'invite') {
      if (count(uid) >= 12) fail(409);
      out.link = token();
      run('INSERT OR REPLACE INTO invites VALUES(?,?,?)', uid, hash(out.link), now + day);
    } else if (action === 'cancel') {
      run('DELETE FROM invites WHERE owner=?', uid);
    } else if (action === 'request') {
      if (!valid(code)) fail(410);
      const host = get('SELECT owner FROM invites WHERE code=? AND expires>?', hash(code), now)?.owner;
      if (
        !host ||
        get(
          'SELECT 1 FROM blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',
          host,
          uid,
          uid,
          host,
        )
      )
        fail(410);
      if (
        host === uid ||
        count(uid) >= 12 ||
        count(host) >= 12 ||
        get('SELECT id FROM pairs WHERE (a=? AND b=?) OR (a=? AND b=?)', host, uid, uid, host)
      )
        fail(409);
      run('DELETE FROM invites WHERE owner=?', host);
      run('INSERT INTO pairs(id,a,b,created) VALUES(?,?,?,?)', token(), host, uid, now);
    } else if (action === 'post') {
      const { kind, audience } = body;
      if (
        !moments.has(kind) ||
        !Array.isArray(audience) ||
        !audience.length ||
        audience.length > 12 ||
        !audience.every(valid) ||
        new Set(audience).size !== audience.length ||
        Object.keys(body).some((key) => !['action', 'device', 'kind', 'audience'].includes(key))
      )
        fail(400);
      if (get('SELECT count(*) AS n FROM highlights WHERE author=?', uid).n >= 6) fail(429);
      const post = token();
      run('INSERT INTO highlights VALUES(?,?,?,?)', post, uid, kind, now);
      // The explicit audience is a snapshot. Never include a new friend
      // silently, even if a request was accepted in another tab.
      for (const pair of audience) {
        const match = get('SELECT a,b FROM pairs WHERE id=? AND accepted=1 AND (a=? OR b=?)', pair, uid, uid);
        if (!match) fail(409);
        run(
          'INSERT INTO deliveries(post,pair,viewer) VALUES(?,?,?)',
          post,
          pair,
          match.a === uid ? match.b : match.a,
        );
      }
    } else if (action === 'react') {
      if (
        !valid(id) ||
        ![null, 'heart', 'wave'].includes(body.reaction) ||
        Object.keys(body).some((key) => !['action', 'device', 'id', 'reaction'].includes(key))
      )
        fail(400);
      if (!run('UPDATE deliveries SET reaction=? WHERE post=? AND viewer=?', body.reaction, id, uid).changes)
        fail(404);
    } else if (action === 'retract') {
      if (!valid(id) || !run('DELETE FROM highlights WHERE id=? AND author=?', id, uid).changes) fail(404);
    } else if (action === 'erase') {
      if (legacy) run('UPDATE moves SET score=NULL,ratings=NULL,shared=NULL,care=NULL WHERE who=?', uid);
      run('DELETE FROM highlights WHERE author=?', uid);
      run('UPDATE deliveries SET reaction=NULL WHERE viewer=? AND reaction IS NOT NULL', uid);
    } else if (action === 'unblock') {
      if (!valid(id) || !run('DELETE FROM blocks WHERE id=? AND owner=?', id, uid).changes) fail(404);
    } else if (action !== 'list') {
      if (!valid(id)) fail(404);
      const pair = get('SELECT * FROM pairs WHERE id=? AND (a=? OR b=?)', id, uid, uid);
      if (!pair) fail(404);
      const other = pair.a === uid ? pair.b : pair.a;
      if (action === 'remove') run('DELETE FROM pairs WHERE id=?', id);
      else if (action === 'block' || action === 'report') {
        if (action === 'report') {
          if (!reasons.has(body.reason)) fail(400);
          run(
            'INSERT INTO reports SELECT ?,?,id,?,name,? FROM cats WHERE id=?',
            token(),
            uid,
            body.reason,
            now,
            other,
          );
        }
        run('INSERT INTO blocks SELECT ?,?,id,name,? FROM cats WHERE id=?', token(), uid, now, other);
        run('DELETE FROM pairs WHERE id=?', id);
      } else if (action === 'accept' && pair.a === uid && !pair.accepted) {
        run('UPDATE pairs SET accepted=1 WHERE id=?', id);
        for (const who of [uid, other]) run('INSERT INTO moves(pair,who) VALUES(?,?)', id, who);
      } else if (!pair.accepted) fail(403);
      else if (action === 'visit') {
        const prev = get('SELECT * FROM moves WHERE pair=? AND who=?', id, uid);
        if (prev.sent && (!prev.welcomed || now - prev.sent < 60000)) fail(429);
        run('UPDATE moves SET sent=?,welcomed=NULL WHERE pair=? AND who=?', now, id, uid);
      } else if (action === 'welcome') {
        if (
          !Number.isSafeInteger(body.at) ||
          !run(
            'UPDATE moves SET welcomed=? WHERE pair=? AND who=? AND sent=? AND welcomed IS NULL',
            now,
            id,
            other,
            body.at,
          ).changes
        )
          fail(409);
      } else if (action === 'pass') {
        if (pair.passes !== body.passes || (pair.passes % 2 ? pair.b : pair.a) !== uid) fail(409);
        run('UPDATE pairs SET passes=passes+1 WHERE id=?', id);
      } else fail(400);
    }
    const profile = (id) => {
      const cat = get('SELECT name,scarf FROM cats WHERE id=?', id);
      return { name: nickname(cat.name) || 'Miso', scarf: cat.scarf };
    };
    const friends = all(
      'SELECT * FROM pairs WHERE (a=? OR b=?) AND (accepted=1 OR created>?) ORDER BY created DESC',
      uid,
      uid,
      now - 7 * day,
    ).map((p) => {
      const host = p.a === uid,
        other = host ? p.b : p.a;
      const info = {
        id: p.id,
        ...profile(other),
        status: p.accepted ? 'friend' : host ? 'incoming' : 'outgoing',
      };
      if (!p.accepted) return info;
      const moves = (who) => {
        const m = get('SELECT * FROM moves WHERE pair=? AND who=?', p.id, who);
        return {
          visit: m.welcomed ? null : m.sent,
          welcomed: !!m.welcomed,
        };
      };
      return {
        ...info,
        mine: moves(uid),
        theirs: moves(other),
        passes: p.passes,
        turn: host === (p.passes % 2 === 0),
      };
    });
    // A recipient sees their own pair and reaction only. Never return
    // other readers, account identifiers or a friend's contact graph.
    const feed = new Map();
    const rows = all(
      `SELECT h.id,h.kind,h.created,d.pair,d.reaction,1 AS mine
      FROM highlights h JOIN deliveries d ON d.post=h.id WHERE h.author=? AND h.created>?
      UNION ALL
      SELECT h.id,h.kind,h.created,d.pair,d.reaction,0 AS mine
      FROM deliveries d JOIN highlights h ON h.id=d.post WHERE d.viewer=? AND h.created>?
      ORDER BY created DESC, id DESC`,
      uid,
      now - day,
      uid,
      now - day,
    );
    for (const { id, kind, created, pair, reaction, mine } of rows) {
      if (!mine) feed.set(id, { id, kind, created, pair, reaction });
      else {
        if (!feed.has(id)) feed.set(id, { id, kind, created, audience: [] });
        feed.get(id).audience.push({ pair, reaction });
      }
    }
    const blocked = all('SELECT id,name,created FROM blocks WHERE owner=? ORDER BY created DESC', uid).map(
      ({ id, name, created }) => ({ id, created, name: nickname(name) || 'Miso' }),
    );
    return {
      cookie: out.cookie,
      data: {
        device: uid,
        me: profile(uid),
        friends,
        blocked,
        feed: [...feed.values()],
        now,
        support: support && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(support) ? support : undefined,
        invited: !!get('SELECT owner FROM invites WHERE owner=? AND expires>?', uid, now),
        link: out.link,
        recovery: out.recovery,
      },
    };
  }
  function clean(now = Date.now()) {
    if (legacy) {
      run('UPDATE moves SET score=NULL,ratings=NULL,shared=NULL WHERE shared<=?', now - day);
      run('UPDATE moves SET care=NULL WHERE care<=?', now - day);
    }
    run('DELETE FROM invites WHERE expires<=?', now);
    run('DELETE FROM pairs WHERE accepted=0 AND created<=?', now - 7 * day);
    run('DELETE FROM highlights WHERE created<=?', now - day);
    run('DELETE FROM reports WHERE created<=?', now - 30 * day);
  }
  return {
    clean,
    close: () => db.close(),
    act(body, cookie, now = Date.now()) {
      db.exec('BEGIN IMMEDIATE');
      try {
        if (body.action !== 'list') clean(now);
        const result = processAction(body, cookie, now);
        db.exec('COMMIT');
        return result;
      } catch (e) {
        db.exec('ROLLBACK');
        return { data: { status: e.status || 500 } };
      }
    },
  };
}

export function circleHandler(store) {
  return (body, req, res) => {
    const secure = req.headers.origin.startsWith('https://');
    const key = secure ? '__Host-miso' : 'miso_local_' + req.headers.host.split(':').pop();
    const cookie = req.headers.cookie
      ?.split(/; */)
      .find((x) => x.startsWith(key + '='))
      ?.slice(key.length + 1);
    const reply = store.act(body, cookie);
    if (reply.cookie !== undefined)
      res.setHeader(
        'Set-Cookie',
        key +
          '=' +
          reply.cookie +
          '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
          (reply.cookie ? 31536000 : 0) +
          (secure ? '; Secure' : ''),
      );
    return reply.data;
  };
}
