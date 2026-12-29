import { describe, it, expect } from 'vitest';
import { tables } from './tea.mjs';
const person = { adult: true, name: ' Milo ', scarf: 'Poppy', privateGoal: 'never shared' };
const create = { ...person, action: 'create' };
const minute = 60000;
describe('Tea for two', () => {
  it('applies the Circle name filter on both seats while allowing unnamed guests', () => {
    const { act } = tables();
    expect(act({ ...create, name: 'p o r n' }, 0)).toEqual({ status: 400 });
    const { id } = act({ ...create, name: '민준' }, 0);
    expect(act({ ...person, action: 'join', id, name: '<spam>' }, 0)).toEqual({ status: 400 });
    expect(act({ ...person, action: 'join', id, name: '' }, 0).id).toBe(id);
  });
  it('requires separate seats, filters private data and expires unused invites', () => {
    const { act } = tables();
    const { id, token } = act(create, 0);
    expect(act({ action: 'poll', id, token: id }, 0)).toEqual({ status: 403 });
    const view = act({ action: 'poll', id, token }, minute);
    expect(view.host).toEqual({ name: 'Milo', scarf: 'Poppy', present: true, event: null });
    expect(view.remaining).toBe(14 * minute);
    expect(act({ action: 'join', id, ...person }, 15 * minute)).toEqual({ status: 410 });
  });
  it('allows one visitor and only known gestures, with short-lived presence', () => {
    const { act } = tables();
    const seat = act(create, 0);
    const invite = { ...person, id: seat.id, action: 'join' };
    const friend = act(invite, 14 * minute);
    expect(friend.token).not.toBe(seat.token);
    expect(act(invite, 14 * minute)).toEqual({ status: 409 });
    const send = { ...friend, action: 'gesture', kind: 'toast' };
    expect(act({ ...send, kind: 'message' }, 14 * minute)).toEqual({ status: 400 });
    expect(act(send, 14 * minute).host.present).toBe(false);
    expect(act(send, 14 * minute + 10)).toEqual({ status: 429 });
    const poll = { ...seat, action: 'poll' };
    expect(act(poll, 14 * minute + 1500).guest.event.kind).toBe('toast');
    expect(act(poll, 14 * minute + 5000).guest.event).toBeNull();
    expect(act(poll, 24 * minute)).toEqual({ status: 410 });
  });
  it('refuses LAN exposure and closes for both participants', () => {
    const { act } = tables();
    expect(act({ ...create, wifi: true }, 0)).toEqual({ status: 403 });
    const seat = act(create, 0);
    const guest = act({ action: 'join', id: seat.id, ...person }, 0);
    expect(act({ ...guest, action: 'leave' }, 0)).toEqual({ left: true });
    expect(act({ ...seat, action: 'poll' }, 1)).toEqual({ status: 410 });
  });
});
it('keeps a friend room for a day and enforces alternating moves and revocable score sharing', () => {
  const { act } = tables();
  const a = act({ ...create, club: true }, 0);
  const b = act({ ...person, action: 'join', club: true, id: a.id }, minute * 22);
  const move = (s, passes) => act({ ...s, action: 'pass', passes }, minute * 23);
  expect(move(b, 0).status).toBe(409);
  expect(move(a, 0).passes).toBe(1);
  expect(move(a, 1).status).toBe(409);
  expect(move(b, 1).passes).toBe(2);
  const share = { ...a, action: 'share', score: 75, count: 2, logs: 'private' };
  expect(act({ ...share, count: 8 }, minute * 24).status).toBe(400);
  expect(act(share, minute * 24).host.rest).toEqual({ score: 75, count: 2 });
  expect(act({ ...share, score: null }, minute * 25).host.rest).toBeUndefined();
  expect(act({ ...b, action: 'welcome' }, minute * 26).status).toBe(409);
  expect(act({ ...a, action: 'care', checked: true }, minute * 26).host.cared).toBe(true);
  expect(act({ ...a, action: 'visit' }, minute * 26).host.visiting).toBe(true);
  expect(act({ ...b, action: 'inbox' }, minute * 26).visit.at).toBe(minute * 26);
  expect(act({ ...b, action: 'welcome', at: minute * 26 }, minute * 26).host.welcomed).toBe(true);
  expect(act({ ...a, action: 'visit' }, minute * 26).status).toBe(429);
  expect(act({ ...b, action: 'poll' }, minute * 1440).status).toBe(410);
});

import { endpoint } from './tea.mjs';
import { Readable } from 'node:stream';
it('accepts only loopback or the configured HTTPS origin, with bounded payloads and creation rate', async () => {
  const api = endpoint(tables(), 'https://rest.example');
  async function post(host, origin, site = 'same-origin', body = create) {
    const req = Readable.from([JSON.stringify(body)]);
    req.socket = { remoteAddress: '127.0.0.1' };
    req.method = 'POST';
    req.headers = { host, origin, 'content-type': 'application/json', 'sec-fetch-site': site };
    const res = { setHeader() {}, end() {} };
    await api(req, res);
    return res.statusCode;
  }
  expect(await post('localhost', undefined)).toBe(403);
  expect(await post('localhost', 'http://localhost', 'cross-site')).toBe(403);
  expect(await post('rest.example', 'http://rest.example')).toBe(403);
  expect(await post('other.example', 'https://other.example')).toBe(403);
  expect(await post('rest.example', 'https://rest.example')).toBe(200);
  expect(await post('localhost', 'http://localhost', 'same-origin', 'é'.repeat(600))).toBe(413);
  for (let i = 0; i < 19; i++) expect(await post('localhost', 'http://localhost')).toBe(200);
  expect(await post('localhost', 'http://localhost')).toBe(429);
});
it('requires an affirmative adult declaration for either seat', () => {
  const { act } = tables();
  for (const action of ['create', 'join'])
    for (const adult of [undefined, false, 'true', 18]) {
      expect(act({ ...person, action, adult })).toEqual({ status: 403 });
    }
});
