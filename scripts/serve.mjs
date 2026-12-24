// Local preview server for dist/, with rebuild on change.
//
//   npm run dev            # build, serve on http://localhost:4321, rebuild when files change
//   npm run preview        # serve dist/ as it is
//   PORT=8080 npm run dev

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist');
const PORT = +process.env.PORT || 4321;
const watch = process.argv.includes('--watch');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

function build() {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });
    p.on('exit', resolve);
  });
}

if (watch) {
  await build();
  let timer = null;
  let busy = false;
  const trigger = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (busy) return trigger();
      busy = true;
      await build();
      busy = false;
    }, 150);
  };
  for (const dir of ['src', 'content', 'scripts']) {
    fs.watch(path.join(root, dir), { recursive: true }, trigger);
  }
  fs.watch(path.join(root, 'site.config.mjs'), trigger);
}

http
  .createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.normalize(path.join(DIST, url));
    if (!file.startsWith(DIST)) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.endsWith('/')) {
        res.writeHead(301, { Location: url + '/' }).end();
        return;
      }
      file = path.join(file, 'index.html');
    }
    if (!fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      fs.createReadStream(path.join(DIST, '404.html')).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`→ http://localhost:${PORT}${watch ? '  (rebuilding on change)' : ''}`));
