// A small local web server: node serve.mjs [port] [--host]
// --host also lets other devices on your network open the game.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
const open = args.includes('--host');
const port = Number(args.find(a => /^\d+$/.test(a)) ?? process.env.PORT ?? 8080);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside');
    const body = await readFile(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const head = { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    if (range && +range[1] < body.length) {
      const from = +range[1], to = Math.min(body.length - 1, range[2] ? +range[2] : body.length - 1);
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${body.length}` });
      return res.end(body.subarray(from, to + 1));
    }
    res.writeHead(200, head); res.end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try another one, for example: node serve.mjs ${port + 1}` : e.message);
  process.exit(1);
}).listen(port, open ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`\n  Local:   http://localhost:${port}/`);
  if (!open) return console.log('  Network: use --host to expose\n');
  for (const [name, list] of Object.entries(networkInterfaces())) for (const a of list)
    if (a.family === 'IPv4' && !a.internal) console.log(`  Network: http://${a.address}:${port}/  (${name})`);
  console.log();
});
