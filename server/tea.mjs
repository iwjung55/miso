import { nickname } from './nickname.mjs';
// A two-seat room. Only the invite goes into a URL. The seat credentials travel
// separately in POST bodies and neither the request nor the room is persisted.
import { randomBytes } from 'node:crypto';
const secret = () => randomBytes(24).toString('base64url');
const seats = ['host', 'guest'];
const colors = new Set(['Poppy', 'Mint', 'Blueberry', 'Honey', 'Lilac']);
const gestures = new Set(['toast', 'heart', 'cookie']);
const minute = 60000;
function visitor(body, now) {
  if (
    !colors.has(body.scarf) ||
    typeof body.name !== 'string' ||
    body.name.length > 20 ||
    /[\p{Cc}\p{Cf}]/u.test(body.name)
  )
    return null;
  const name = body.name.trim() ? nickname(body.name) : '';
  if (name === null) return null;
  return { name, scarf: body.scarf, seen: now, token: secret() };
}
const fault = (status) => ({ status });
export function tables() {
  const rooms = new Map();
  const sweep = (now) => {
    for (const [key, r] of rooms) if (now >= r.end) rooms.delete(key);
  };
  function act(body, now = Date.now()) {
    sweep(now);
    if (!body || typeof body !== 'object') return fault(400);
    const { action, id, token } = body;
    if ((action === 'create' || action === 'join') && body.adult !== true) return fault(403);
    if (action === 'create') {
      if (body.wifi) return fault(403);
      if (rooms.size >= 250) return fault(429);
      const host = visitor(body, now);
      if (!host) return fault(400);
      const invite = secret();
      const club = body.club === true;
      rooms.set(invite, {
        host,
        club,
        passes: 0,
        end: now + (club ? 1440 : 15) * minute,
      });
      return { id: invite, token: host.token };
    }
    const room = rooms.get(id);
    if (!room) return fault(410);
    if (action === 'join') {
      if (room.club !== (body.club === true)) return fault(410);
      if (room.guest) return fault(409);
      const guest = visitor(body, now);
      if (!guest) return fault(400);
      room.guest = guest;
      if (!room.club) room.end = now + 10 * minute;
      return { id, token: guest.token };
    }
    const role = seats.find((k) => room[k] && room[k].token === token);
    if (!role) return fault(403);
    if (action === 'leave') {
      rooms.delete(id);
      return { left: true };
    }
    const user = room[role];
    const friend = room[role === 'host' ? 'guest' : 'host'];
    if (room.club && action === 'inbox') {
      return { visit: friend?.visit ? { name: friend.name, scarf: friend.scarf, at: friend.visit } : null };
    }
    if (room.club && action === 'visit' && friend) {
      if (user.visit || (user.lastVisit !== undefined && now - user.lastVisit < 60000)) return fault(429);
      user.lastVisit = now;
      user.visit = now;
      user.welcomed = false;
    } else if (room.club && action === 'welcome' && friend) {
      if (!friend.visit || friend.visit !== body.at) return fault(409);
      delete friend.visit;
      friend.welcomed = true;
    } else if (room.club && action === 'care' && friend) {
      user.cared = body.checked === true;
    } else if (action === 'pass' && room.club) {
      if (!room.guest || body.passes !== room.passes || role !== (room.passes % 2 ? 'guest' : 'host'))
        return fault(409);
      room.passes++;
    } else if (action === 'share' && room.club && friend) {
      const { score, count } = body;
      if (score === null) delete user.rest;
      else if (
        Number.isInteger(count) &&
        count >= 1 &&
        count <= 7 &&
        Number.isInteger(score) &&
        score >= 0 &&
        score <= 100
      )
        user.rest = { score, count };
      else return fault(400);
    } else if (action === 'gesture') {
      if (!room.guest || !gestures.has(body.kind)) return fault(400);
      if (user.event && now - user.event.at < 600) return fault(429);
      user.event = { kind: body.kind, at: now };
    } else if (action !== 'poll') return fault(400);
    user.seen = now;
    function view(person) {
      return (
        person && {
          name: person.name,
          ...(room.club
            ? { cared: !!person.cared, visiting: !!person.visit, welcomed: !!person.welcomed }
            : {}),
          ...(person.rest ? { rest: person.rest } : {}),
          scarf: person.scarf,
          present: now - person.seen < 20000,
          event: person.event && now - person.event.at < 4500 ? person.event : null,
        }
      );
    }
    return {
      ...(room.club ? { passes: room.passes } : {}),
      role,
      host: view(room.host),
      guest: view(room.guest),
      remaining: room.end - now,
    };
  }
  return { act, sweep };
}

export function endpoint(rooms, publicOrigin = process.env.PUBLIC_ORIGIN, handler) {
  const throttle = new Map();
  return async function api(req, res) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const send = (data) => {
      res.statusCode = data.status || 200;
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return send(fault(405));
    const origin = req.headers.origin;
    const address = req.socket.remoteAddress;
    const local =
      ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address) &&
      /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/.test(req.headers.host);
    const remote =
      publicOrigin &&
      publicOrigin.startsWith('https://') &&
      origin === publicOrigin &&
      origin === 'https://' + req.headers.host;
    if (!remote && !(local && origin === 'http://' + req.headers.host)) return send(fault(403));
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
      return send(fault(403));
    if (Number(req.headers['content-length']) > 1024) return send(fault(413));
    const now = Date.now();
    for (const [ip, rate] of throttle) if (now >= rate.until) throttle.delete(ip);
    if (!throttle.has(address) && throttle.size >= 1024) return send(fault(429));
    const rate = throttle.get(address) ?? { until: now + minute, n: 0, creates: 0 };
    throttle.set(address, rate);
    if (++rate.n > 1200) return send(fault(429));
    try {
      let text = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        text += part;
        if (Buffer.byteLength(text) > 1024) return send(fault(413));
      }
      const body = JSON.parse(text);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return send(fault(400));
      if (
        (body.action === 'create' || body.action === 'recover' || body.action === 'invite') &&
        ++rate.creates > 20
      )
        return send(fault(429));
      send(handler ? handler(body, req, res) : rooms.act(body));
    } catch {
      send(fault(400));
    }
  };
}
