// A time-limited LAN preview. No server, credentials or profiles are installed.
import { createServer } from 'node:https';
import { createServer as http } from 'node:http';
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { execFileSync } from 'node:child_process';
import { randomBytes, generateKeyPairSync, X509Certificate } from 'node:crypto';
import { BlockList } from 'node:net';
import { resolve } from 'node:path';
import { relay, compiled } from '../server/serve.mjs';

process.umask(0o077);
const folder = resolve('.daymark/phone');
mkdirSync(folder, { recursive: true, mode: 0o700 });
chmodSync(folder, 0o700);
const iface = process.env.PHONE_INTERFACE || 'en0';
const lan = networkInterfaces()[iface]?.find(
  (a) => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
);
if (!lan || !lan.cidr)
  throw Error('Join trusted private Wi-Fi. Set PHONE_INTERFACE for another Wi-Fi adapter.');
if (!readFileSync('dist/index.html', 'utf8').includes('src="/assets/'))
  throw Error('Build with npm run build at the root path first.');
const ip = lan.address;
const network = new BlockList();
const prefix = Number(lan.cidr.split('/')[1]);
network.addSubnet(ip, Math.max(prefix, ip.startsWith('10.') ? 8 : ip.startsWith('172.') ? 12 : 16));
const origin = 'https://' + ip + ':8943';
const panel = 'http://127.0.0.1:5188';
const leaf = folder + '/server.pem',
  pk = folder + '/server.key',
  ca = folder + '/Demi-preview.cer';
const openssl =
  ['/opt/homebrew/bin/openssl', '/usr/local/opt/openssl/bin/openssl', 'openssl'].find((f) => existsSync(f)) ||
  'openssl';
const run = (args, input) => execFileSync(openssl, args, { input, stdio: ['pipe', 'pipe', 'pipe'] });
function mint() {
  // The issuing key exists in this process only. Sign one three-day TLS leaf.
  const root = generateKeyPairSync('rsa', {
    modulusLength: 3072,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  }).privateKey;
  const name = 'Demi Preview ' + randomBytes(3).toString('hex').toUpperCase();
  const cert = run(
    [
      'req',
      '-new',
      '-x509',
      '-key',
      '/dev/stdin',
      '-days',
      '3',
      '-sha256',
      '-subj',
      '/CN=' + name,
      '-addext',
      'basicConstraints=critical,CA:TRUE,pathlen:0',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
      '-addext',
      'subjectKeyIdentifier=hash',
    ],
    root,
  );
  writeFileSync(ca, new X509Certificate(cert).raw);
  writeFileSync(folder + '/root.pem', cert);
  const csr = run(['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', pk, '-subj', '/CN=' + ip]);
  writeFileSync(folder + '/request.csr', csr);
  writeFileSync(
    folder + '/server.ext',
    [
      'basicConstraints=critical,CA:FALSE',
      'keyUsage=critical,digitalSignature,keyEncipherment',
      'extendedKeyUsage=serverAuth',
      'subjectAltName=IP:' + ip,
      'subjectKeyIdentifier=hash',
      'authorityKeyIdentifier=keyid',
    ].join('\n'),
  );
  writeFileSync(
    leaf,
    run(
      [
        'x509',
        '-req',
        '-in',
        folder + '/request.csr',
        '-CA',
        folder + '/root.pem',
        '-CAkey',
        '/dev/stdin',
        '-set_serial',
        '0x' + randomBytes(16).toString('hex'),
        '-days',
        '3',
        '-sha256',
        '-extfile',
        folder + '/server.ext',
      ],
      root,
    ),
  );
}
function valid() {
  try {
    const c = new X509Certificate(readFileSync(leaf));
    return (
      existsSync(pk) &&
      c.checkIP(ip) &&
      Date.parse(c.validTo) > Date.now() + 8 * 3600000 &&
      c.verify(new X509Certificate(readFileSync(ca)).publicKey)
    );
  } catch {
    return false;
  }
}
if (!valid()) mint();
const publicCA = new X509Certificate(readFileSync(ca));
const shared = randomBytes(24).toString('base64url');
const pairing = '/join/' + shared;
const cookie = '__Host-demi=' + randomBytes(24).toString('base64url');
const qr = folder + '/phone.png';
execFileSync('swift', ['scripts/phone-qr.swift', qr], { input: origin + pairing });
const hours = 8;
const end = new Date(Date.now() + 3600_000 * hours);
process.env.PUBLIC_ORIGIN = origin;
for (const key of Object.keys(process.env)) if (key.startsWith('WHOOP_')) delete process.env[key];
const app = relay('/', folder + '/friends.db');
function lockdown(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}
const phone = createServer(
  { cert: readFileSync(leaf), key: readFileSync(pk), minVersion: 'TLSv1.2' },
  (req, res) => {
    lockdown(res);
    if (req.headers.host !== origin.slice(8) || !network.check(req.socket.remoteAddress))
      return res.writeHead(403).end();
    if (req.method === 'GET' && req.url === pairing) {
      res.setHeader('Set-Cookie', cookie + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=28800');
      return res.writeHead(303, { Location: '/' }).end();
    }
    if (!req.headers.cookie?.split(/; */).includes(cookie))
      return res.writeHead(403).end('Scan the QR code on your Mac to open this private preview.');
    if (req.url.startsWith('/api/whoop')) return res.writeHead(404).end();
    return app.middleware(req, res, () => compiled(req, res));
  },
);
const html = `<!doctype html><html lang="en"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Demi · iPhone test</title><style>
body{background:#fcf9f1;color:#192942;margin:0;font:17px/1.44 -apple-system,BlinkMacSystemFont,sans-serif}main{max-width:870px;margin:5vh auto;padding:32px}
article{display:flex;align-items:center;gap:26px;flex-wrap:wrap;background:#fffdf7;padding:20px 32px;border:1px solid #d7d4ca;border-radius:12px}
article section{flex:1 1 290px}h1{letter-spacing:-1.5px;font:normal 42px/1.12 Georgia,serif;margin:5px 0 22px}h2{font-size:20px;letter-spacing:-.4px}
p,details{color:#51596a}b,a{color:#9c2c39}code{font-size:13px;overflow-wrap:anywhere}img{width:min(100%,272px)}
summary{cursor:pointer}footer{font-size:15px;margin:20px 0}strong{font:italic 21px Georgia,serif;color:#9c2c39}
</style><main><strong>Demi &nbsp; / &nbsp; Private iPhone preview</strong>
<h1>Connect on the same Wi-Fi.</h1><article><section>
<h2>1 &nbsp; AirDrop the certificate</h2>
<p>Send <a href="/certificate" download="Demi-preview.cer">Demi-preview.cer</a> from this Mac to your own iPhone. Use Finder’s Share menu. The file contains only a temporary public certificate.</p>
<h2>2 &nbsp; Check before trusting</h2>
<p>In Settings → General → VPN &amp; Device Management, check the profile name and SHA-256 fingerprint below before installing. Turn on trust for that exact certificate in General → About → Certificate Trust Settings.</p>
<details open><summary>${publicCA.subject.replace('CN=', '')}</summary><code>${publicCA.fingerprint256}</code></details></section>
<div style="width:min(100%,280px)"><img src="/code" alt="Scan this private QR code in Camera"><h2>3 &nbsp; Scan with Camera</h2>
<p>Open Safari → Start my day → Import Apple Health. Keep this QR private. Stop if Safari displays a security warning.</p></div></article>
<footer>Preview at ${origin} until ${end.toLocaleString()}. Keep this Mac awake. Only pair devices you trust. Installing a root certificate grants system trust. This temporary issuer signed one server certificate and its signing key was discarded. Remove the profile under VPN &amp; Device Management after testing. <a href="https://support.apple.com/en-us/102390" rel="noreferrer">Apple instructions</a></footer></main></html>`;
const local = http((req, res) => {
  lockdown(res);
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'",
  );
  if (req.headers.host !== panel.slice(7) || req.method !== 'GET') return res.writeHead(403).end();
  if (req.url === '/code') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(readFileSync(qr));
  if (req.url === '/certificate')
    return res
      .writeHead(200, {
        'Content-Type': 'application/pkix-cert',
        'Content-Disposition': 'attachment; filename="Demi-preview.cer"',
      })
      .end(publicCA.raw);
  if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  res.writeHead(404).end();
});
phone.listen(8943, ip, () =>
  local.listen(5188, '127.0.0.1', () => {
    console.log(
      'Mac pairing guide: ' + panel + '/\nPublic certificate: ' + ca + '\nExpires: ' + end.toLocaleString(),
    );
  }),
);
function stop() {
  phone.close();
  local.close();
  phone.closeAllConnections();
  local.closeAllConnections();
  app.close();
  process.exit(0);
}
setTimeout(stop, hours * 3600000).unref();
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
