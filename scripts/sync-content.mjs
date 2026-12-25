// Copy the framework's documentation into content/, so the website builds without the framework
// repository next to it (e.g. on a build server).
//
//   npm run sync                      # from ../Aidlc (the default)
//   npm run sync -- D:/path/to/Aidlc  # from another checkout
//   AIDLC_SRC=/path/to/Aidlc npm run sync

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.resolve(process.argv[2] || process.env.AIDLC_SRC || path.join(root, '..', 'Aidlc'));
const dest = path.join(root, 'content');

if (!fs.existsSync(path.join(src, 'VERSION'))) {
  console.error(`✗ No framework found at ${src} (expected a VERSION file).`);
  console.error('  Pass the path: npm run sync -- /path/to/Aidlc');
  process.exit(1);
}

// What the website renders. Paths keep the repository's layout so relative links resolve.
const include = [
  /^README\.md$/,
  /^CHANGELOG\.md$/,
  /^CONTRIBUTING\.md$/,
  /^VERSION$/,
  /^docs\/.+\.md$/,
  /^standards\/[^/]+\/[^/]+\.md$/,
  /^stacks\/README\.md$/,
  /^stacks\/[^/]+\/stack\.conf$/,
  /^processes\/[^/]+\/(commands|agents|templates)\/[^/]+\.md$/,
  /^agents\/[^/]+\/adapter\.sh$/,
];

function walk(dir, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const r = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), r));
    else out.push(r);
  }
  return out;
}

fs.rmSync(dest, { recursive: true, force: true });
let n = 0;
for (const rel of walk(src)) {
  if (!include.some((re) => re.test(rel))) continue;
  const to = path.join(dest, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(src, rel), to);
  n++;
}
const version = fs.readFileSync(path.join(dest, 'VERSION'), 'utf8').trim();
console.log(`✓ Synced ${n} files from ${src} (framework v${version}) into content/`);
