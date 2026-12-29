import { createServer } from 'node:http';
import { compiled, relay } from './serve.mjs';
import { readFileSync } from 'node:fs';
const base = process.env.BASE_PATH || '/';
if (!readFileSync('dist/index.html', 'utf8').includes('src="' + base + 'assets/'))
  throw Error('Rebuild with the same BASE_PATH.');
const rooms = relay(base);
const server = createServer((req, res) => rooms.middleware(req, res, () => compiled(req, res, base)));
server.on('close', rooms.close);
const host = process.env.HOST || '127.0.0.1';
server.listen(Number(process.env.PORT || 5190), host, () =>
  console.log('Demi at http://' + host + ':' + server.address().port + base),
);
