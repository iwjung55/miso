import { DatabaseSync } from 'node:sqlite';
import { review } from './circle-review.mjs';
import { it, expect } from 'vitest';
import { circle, circleHandler } from './circle.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const day = 86400000;
it('keeps mutual friendships through restarts and only grants visits to active friends', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daymark-'));
  const file = join(dir, 'test.db');
  let c = circle(file),
    now = Date.now();
  const create = (name) => c.act({ action: 'create', adult: true, name, scarf: 'Poppy' }, null, now);
  const act = (u, action, args = {}) => c.act({ action, device: u.data.device, ...args }, u.cookie, now).data;
  try {
    const a = create('A'),
      b = create('B'),
      stranger = create('C');
    const code = act(a, 'invite').link;
    expect(act(a, 'request', { code }).status).toBe(409);
    const id = act(b, 'request', { code }).friends[0].id;
    expect(act(stranger, 'request', { code }).status).toBe(410);
    expect(act(b, 'accept', { id }).status).toBe(403);
    expect(act(b, 'visit', { id }).status).toBe(403);
    expect(act(a, 'accept', { id }).friends[0].status).toBe('friend');
    expect(act(stranger, 'visit', { id }).status).toBe(404);
    expect(act(a, 'share', { id, score: 0, count: 2 }).status).toBe(400);
    expect(act(a, 'pass', { id, passes: 0 }).friends[0].passes).toBe(1);
    expect(act(b, 'list').friends[0].turn).toBe(true);
    const at = act(a, 'visit', { id }).friends[0].mine.visit;
    expect(act(a, 'visit', { id }).status).toBe(429);
    c.close();
    c = circle(file);
    now += day * 30;
    const result = act(b, 'list');
    expect(result.friends[0].theirs.visit).toBe(at);
    expect(result.friends[0].theirs).not.toHaveProperty('rest');
    expect(JSON.stringify(result)).not.toContain(a.data.device);
    expect(act(b, 'welcome', { id, at }).friends[0].theirs.visit).toBeNull();
    expect(act(a, 'list').friends[0].mine.welcomed).toBe(true);
    const key = b.data.recovery;
    const moved = c.act({ action: 'recover', adult: true, code: key }, null, now);
    expect(moved.data.friends[0].id).toBe(id);
    expect(c.act({ action: 'recover', adult: true, code: key }, null, now).data.status).toBe(401);
    expect(act(b, 'list').status).toBe(401);
    expect(act(moved, 'visit', { id }).friends[0].mine.visit).toBe(now);
    act(a, 'remove', { id });
    expect(act(moved, 'list').friends).toEqual([]);
    expect(act(moved, 'visit', { id }).status).toBe(404);
    const old = act(a, 'invite').link;
    now += day;
    expect(act(moved, 'request', { code: old }).status).toBe(410);
    act(moved, 'request', { code: act(a, 'invite').link });
    act(a, 'delete');
    expect(act(moved, 'list').friends).toEqual([]);
    expect(act(a, 'list').status).toBe(401);
  } finally {
    c.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
it('uses a host-only secure session and requires a matching device', () => {
  const c = circle(':memory:');
  const post = circleHandler(c);
  let cookie = '';
  const req = { headers: { origin: 'https://example.org' } };
  const res = {
    setHeader(_, v) {
      cookie = v;
    },
  };
  const user = post({ action: 'create', adult: true, name: 'Miso', scarf: 'Honey' }, req, res);
  expect(cookie).toMatch(/^__Host-miso=.+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=31536000; Secure$/);
  expect(post({ action: 'list', device: user.device }, req, res).status).toBe(401);
  req.headers.cookie = cookie.split(';')[0];
  expect(post({ action: 'list' }, req, res).status).toBe(401);
  expect(post({ action: 'list', device: user.device }, req, res).friends).toEqual([]);
  c.close();
});
it('rejects missing or invalid adult declarations before creating or recovering a profile', () => {
  const store = circle(':memory:');
  try {
    for (const action of ['create', 'recover'])
      for (const adult of [undefined, false, 'true', 18]) {
        expect(store.act({ action, adult, name: 'Milo', scarf: 'Honey' }).data.status).toBe(403);
      }
  } finally {
    store.close();
  }
});

function setup(file = ':memory:') {
  const store = circle(file);
  let now = Date.now();
  const create = (name) => store.act({ action: 'create', adult: true, name, scarf: 'Mint' }, null, now);
  const a = create('Ada'),
    b = create('Bao'),
    c = create('Jules');
  const run = (u, action = 'list', args = {}) =>
    store.act({ action, device: u.data.device, ...args }, u.cookie, ++now).data;
  const request = (host, guest) => run(guest, 'request', { code: run(host, 'invite').link }).friends[0].id;
  const pair = (host, guest) => {
    const id = request(host, guest);
    expect(run(host, 'accept', { id }).status).toBeUndefined();
    return id;
  };
  return {
    a,
    b,
    c,
    create,
    run,
    request,
    pair,
    store,
    advance: (ms) => {
      now += ms;
    },
  };
}

it('shares preset snapshots only with the selected mutual friends and keeps reactions private', () => {
  const { a, b, c, run, request, store, advance } = setup();
  try {
    const ab = request(a, b);
    const post = { kind: 'hello', audience: [ab] };
    expect(run(a, 'post', post).status).toBe(409);
    run(a, 'accept', { id: ab });
    for (const invalid of [
      { kind: 'free text' },
      { text: 'extra' },
      { score: 99 },
      { audience: [] },
      { audience: [ab, ab] },
    ])
      expect(run(a, 'post', { ...post, ...invalid }).status).toBe(400);
    expect(run(c, 'post', post).status).toBe(409);
    const first = run(a, 'post', post).feed[0];
    const ac = request(a, c);
    expect(run(a, 'post', { ...post, audience: [ab, ac] }).status).toBe(409);
    expect(run(b).feed).toHaveLength(1);
    run(a, 'accept', { id: ac });
    expect(run(c).feed).toEqual([]);
    expect(run(c, 'react', { id: first.id, reaction: 'wave' }).status).toBe(404);
    const both = run(a, 'post', { kind: 'evening', audience: [ab, ac] }).feed;
    expect(both.map((p) => p.kind)).toEqual(['evening', 'hello']);
    const id = both[0].id;
    expect(run(a, 'react', { id, reaction: 'wave' }).status).toBe(404);
    expect(run(b, 'react', { id, reaction: 'other' }).status).toBe(400);
    expect(run(b, 'react', { id, reaction: 'heart', comment: 'abc' }).status).toBe(400);
    expect(run(b, 'react', { id, reaction: 'heart' }).feed[0].reaction).toBe('heart');
    expect(run(a).feed[0].audience).toContainEqual({ pair: ab, reaction: 'heart' });
    expect(run(c).feed).toEqual([
      { id, kind: 'evening', created: both[0].created, pair: ac, reaction: null },
    ]);
    expect(run(b, 'react', { id, reaction: null }).feed[0].reaction).toBeNull();
    expect(run(b, 'retract', { id }).status).toBe(404);
    run(a, 'retract', { id: first.id });
    run(b, 'remove', { id: ab });
    expect(run(a).feed[0].audience).toEqual([{ pair: ac, reaction: null }]);
    expect(run(b).feed).toEqual([]);
    expect(run(b, 'react', { id, reaction: 'wave' }).status).toBe(404);
    advance(day);
    expect(run(c).feed).toEqual([]);
    expect(run(c, 'react', { id, reaction: 'heart' }).status).toBe(404);
    expect(run(a).feed).toEqual([]);
  } finally {
    store.close();
  }
});

it('erases owned posts and reactions while leaving other posts and visits intact', () => {
  const { a, b, run, pair, store } = setup();
  try {
    const ab = pair(a, b);
    const post = { kind: 'break', audience: [ab] };
    run(a, 'visit', { id: ab });
    const id = run(b, 'post', post).feed[0].id;
    run(a, 'react', { id, reaction: 'wave' });
    for (let i = 0; i < 6; i++) expect(run(a, 'post', post).status).toBeUndefined();
    expect(run(a, 'post', post).status).toBe(429);
    run(a, 'erase');
    expect(run(b).feed).toHaveLength(1);
    expect(run(b).feed[0].audience).toEqual([{ pair: ab, reaction: null }]);
    expect(run(b).friends[0].theirs.visit).toBeTruthy();
    run(a, 'delete');
    expect(run(b).feed).toEqual([]);
  } finally {
    store.close();
  }
});

it('blocks pending or accepted connections in both directions, including after recovery', () => {
  const { a, b, c, create, run, pair, request, store } = setup();
  try {
    for (const name of ['bad.example', 'bad@host', 'f u c k', '123', '\u200d'])
      expect(create(name).data.status).toBe(400);
    expect(create('미소').data.me.name).toBe('미소');
    const ab = pair(a, b);
    run(a, 'post', { kind: 'break', audience: [ab] });
    expect(run(c, 'report', { id: ab, reason: 'spam' }).status).toBe(404);
    expect(run(b, 'report', { id: ab, reason: 'other' }).status).toBe(400);
    const blocked = run(b, 'report', { id: ab, reason: 'nickname' });
    expect(blocked.blocked).toHaveLength(1);
    expect(blocked.feed).toEqual([]);
    expect(run(a).feed).toEqual([]);
    expect(run(a).blocked).toEqual([]);
    expect(run(a, 'unblock', { id: blocked.blocked[0].id }).status).toBe(404);
    expect(run(a, 'request', { code: run(b, 'invite').link }).status).toBe(410);
    const moved = store.act({ action: 'recover', adult: true, code: b.data.recovery });
    expect(moved.data.blocked).toEqual(blocked.blocked);
    const code = run(a, 'invite').link;
    expect(run(moved, 'request', { code }).status).toBe(410);
    expect(run(moved, 'unblock', { id: blocked.blocked[0].id }).friends).toEqual([]);
    expect(run(moved, 'request', { code }).friends[0].status).toBe('outgoing');
    const ac = request(a, c);
    expect(run(a, 'block', { id: ac }).blocked[0].name).toBe('Jules');
    expect(run(c).friends).toEqual([]);
    run(c, 'delete');
    expect(run(a).blocked).toEqual([]);
  } finally {
    store.close();
  }
});

it('queues reports only for local review and enforces dismissal, removal, deletion and expiry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'circle-review-'));
  const file = join(dir, 'test.db');
  const { a, b, c, run, request, store } = setup(file);
  try {
    const report = (user, other) => run(user, 'report', { id: request(user, other), reason: 'spam' });
    report(a, b);
    const [item] = review(file, 'list');
    expect(Object.keys(item).sort()).toEqual(['created', 'id', 'nickname', 'openReports', 'reason']);
    expect(item.nickname).toBe('Bao');
    expect(run(a, 'dismiss', { id: item.id }).status).toBe(404);
    review(file, 'dismiss', item.id);
    expect(review(file, 'list')).toEqual([]);
    expect(run(a).blocked).toHaveLength(1);
    report(c, b);
    review(file, 'remove-profile', review(file, 'list')[0].id);
    expect(run(b).status).toBe(401);
    expect(run(a).blocked).toEqual([]);
    report(a, c);
    run(a, 'delete');
    expect(review(file, 'list')).toEqual([]);
    const d = store.act({ action: 'create', adult: true, name: 'Miso', scarf: 'Mint' });
    report(c, d);
    const [last] = review(file, 'list');
    store.clean(last.created + 30 * day);
    expect(review(file, 'list')).toEqual([]);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it('serves legacy visits without exposing old snapshots and honors their original expiry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'circle-legacy-'));
  const file = join(dir, 'test.db');
  const { a, b, pair, run, store } = setup(file);
  const id = pair(a, b);
  const at = run(a, 'visit', { id }).friends[0].mine.visit;
  run(a, 'post', { kind: 'hello', audience: [id] });
  store.close();
  const db = new DatabaseSync(file);
  db.exec(
    'ALTER TABLE moves ADD COLUMN score INTEGER; ALTER TABLE moves ADD COLUMN ratings INTEGER; ALTER TABLE moves ADD COLUMN shared INTEGER; ALTER TABLE moves ADD COLUMN care INTEGER',
  );
  db.prepare('UPDATE moves SET score=70,ratings=1,shared=?,care=?').run(at, at);
  const reopened = circle(file);
  try {
    const listing = reopened.act({ action: 'list', device: b.data.device }, b.cookie, at + 50).data;
    expect(listing.friends[0].theirs).toEqual({ visit: at, welcomed: false });
    expect(listing.feed[0].kind).toBe('hello');
    reopened.clean(at + day - 1);
    expect(db.prepare('SELECT score FROM moves').get().score).toBe(70);
    reopened.clean(at + day);
    expect(db.prepare('SELECT score,ratings,shared,care FROM moves').get()).toMatchObject({
      score: null,
      ratings: null,
      shared: null,
      care: null,
    });
  } finally {
    reopened.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
