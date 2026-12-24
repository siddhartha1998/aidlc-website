// Build the static website into dist/.
//
//   npm run build          # content/ + src/ -> dist/
//
// The output is plain HTML/CSS/JS with relative links: copy dist/ to any web server,
// at the domain root or under a sub-path.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import hljs from 'highlight.js';
import config from '../site.config.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(root, 'content');
const SRC = path.join(root, 'src');
const DIST = path.join(root, 'dist');

if (!fs.existsSync(path.join(CONTENT, 'VERSION'))) {
  console.error('✗ content/ is empty. Run `npm run sync` first.');
  process.exit(1);
}

const VERSION = read('VERSION').trim();
const t0 = Date.now();

// ---------------------------------------------------------------- helpers

function read(rel) {
  return fs.readFileSync(path.join(CONTENT, rel), 'utf8');
}
function exists(rel) {
  return fs.existsSync(path.join(CONTENT, rel));
}
function write(rel, data) {
  const to = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, data);
}
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) =>
  String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** Inline markdown in short strings (front matter, config blurbs): `code` only. */
const inlineCode = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');

/** GitHub-compatible heading slug, so `#anchors` written in the docs keep working. */
function slugger() {
  const seen = new Map();
  return (text) => {
    let base = text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    let slug = base;
    const n = seen.get(base) || 0;
    if (n) slug = `${base}-${n}`;
    seen.set(base, n + 1);
    return slug;
  };
}

/** Plain text of a token tree. */
function plain(tok) {
  if (Array.isArray(tok)) return tok.map(plain).join('');
  if (tok.tokens) return plain(tok.tokens);
  if (tok.items) return tok.items.map(plain).join(' ');
  if (tok.type === 'table') {
    return [...tok.header, ...tok.rows.flat()].map((c) => plain(c.tokens)).join(' ');
  }
  return unesc(tok.text ?? '');
}

function parseFrontMatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: md };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1').trim();
  }
  return { data, body: md.slice(m[0].length) };
}

// ---------------------------------------------------------------- the page map

const pages = []; // every rendered page, in nav order
const pageBySrc = new Map(); // content path -> page

for (const group of config.nav) {
  for (const item of group.items) {
    const page = { ...item, group: group.title, inNav: true };
    pages.push(page);
    if (item.src) pageBySrc.set(item.src, page);
  }
}

// Workflows: processes/<process>/commands/<name>.md, plus the reviewer agents.
const PROCESS_LABEL = {
  core: 'Everyone', ba: 'BA / Product Owner', arch: 'Architect', dev: 'Developer',
  qa: 'QA', pm: 'PM / Scrum Master', ops: 'Release / Ops',
};
const PROCESS_ORDER = ['core', 'ba', 'arch', 'dev', 'qa', 'pm', 'ops'];

const workflows = [];
const reviewers = [];
const templates = [];
for (const proc of PROCESS_ORDER) {
  for (const kind of ['commands', 'agents', 'templates']) {
    const dir = `processes/${proc}/${kind}`;
    if (!exists(dir)) continue;
    for (const file of fs.readdirSync(path.join(CONTENT, dir)).sort()) {
      if (!file.endsWith('.md')) continue;
      const src = `${dir}/${file}`;
      const name = file.replace(/\.md$/, '');
      const { data } = parseFrontMatter(read(src));
      if (kind === 'commands') {
        const page = { src, slug: `workflows/${name}`, title: `/${name}`, name, proc, fm: data, parent: 'workflows' };
        workflows.push(page);
        pageBySrc.set(src, page);
      } else if (kind === 'agents') {
        const page = { src, slug: `workflows/agents/${name}`, title: name, name, proc, fm: data, parent: 'workflows' };
        reviewers.push(page);
        pageBySrc.set(src, page);
      } else {
        const page = { src, slug: `templates/${name.replace(/-template$/, '')}`, name: name.replace(/-template$/, ''), proc, parent: 'templates' };
        templates.push(page);
        pageBySrc.set(src, page);
      }
    }
  }
}
const workflowNames = new Set(workflows.map((w) => w.name));

// Stacks: stacks/<name>/stack.conf; the first comment line is the label.
const stacks = [];
if (exists('stacks')) {
  for (const dir of fs.readdirSync(path.join(CONTENT, 'stacks')).sort()) {
    const conf = `stacks/${dir}/stack.conf`;
    if (!exists(conf)) continue;
    const first = read(conf).split(/\r?\n/)[0].replace(/^#\s*/, '');
    const [label, ...rest] = first.split(' - ');
    stacks.push({ name: dir, label: label.trim(), detail: rest.join(' - ').trim() });
  }
}

const docUrl = (slug) => (slug ? `docs/${slug}/` : 'docs/');
const depthOf = (out) => out.split('/').length - 1; // "docs/x/index.html" -> 2
const baseFor = (out) => '../'.repeat(depthOf(out));
const outFor = (slug) => `${docUrl(slug)}index.html`;

// ---------------------------------------------------------------- markdown

let current = null; // the page being rendered: links resolve against its src

function rewriteHref(href) {
  if (!href || /^(https?:|mailto:|#|data:)/i.test(href)) return href;
  const [p, hash] = href.split('#');
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(current.src), p));
  const target = pageBySrc.get(resolved);
  const h = hash ? `#${hash}` : '';
  if (target) return `${current.base}${docUrl(target.slug)}${h}`;
  if (resolved.startsWith('..')) return href;
  // Not rendered on the site: send readers to the file in the repository.
  const abs = path.join(CONTENT, resolved);
  const isDir = fs.existsSync(abs) ? fs.statSync(abs).isDirectory() : !/\.[\w]+$/.test(resolved);
  const kind = isDir ? 'tree' : 'blob';
  return `${config.repo}/${kind}/main/${resolved.replace(/\/$/, '')}${h}`;
}

const LANG_ALIAS = { sh: 'bash', shell: 'bash', zsh: 'bash', ps1: 'powershell', pwsh: 'powershell', yml: 'yaml', cmd: 'dos', text: 'plaintext', txt: 'plaintext' };

const marked = new Marked({ gfm: true });
marked.use({
  renderer: {
    heading(tok) {
      const inner = this.parser.parseInline(tok.tokens);
      const id = tok.id || '';
      if (tok.depth === 1) return `<h1 id="${id}">${inner}</h1>\n`;
      return `<h${tok.depth} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${inner}</h${tok.depth}>\n`;
    },
    code(tok) {
      const raw = (tok.lang || '').trim().split(/\s+/)[0].toLowerCase();
      const lang = LANG_ALIAS[raw] || raw;
      let html;
      if (lang && lang !== 'plaintext' && hljs.getLanguage(lang)) {
        html = hljs.highlight(tok.text, { language: lang, ignoreIllegals: true }).value;
      } else {
        html = esc(tok.text);
      }
      const label = raw || 'text';
      return `<div class="code-block"><div class="code-head"><span class="code-lang">${esc(label)}</span><button class="copy-btn" type="button" aria-label="Copy code">Copy</button></div><pre><code class="hljs language-${esc(lang || 'plaintext')}">${html}</code></pre></div>\n`;
    },
    link(tok) {
      const href = rewriteHref(tok.href);
      const text = this.parser.parseInline(tok.tokens);
      const ext = /^https?:/i.test(href);
      const title = tok.title ? ` title="${esc(tok.title)}"` : '';
      return `<a href="${esc(href)}"${title}${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
    },
    blockquote(tok) {
      const body = this.parser.parse(tok.tokens);
      return `<blockquote class="callout">${body}</blockquote>\n`;
    },
  },
});

/**
 * Render markdown for `page`. Returns the body HTML (without the first h1), the page title,
 * the table of contents, and search-index sections.
 */
function renderMarkdown(md, page) {
  current = page;
  md = md.replace(/\s+—\s+\{\{PROJECT\}\}/g, '').replace(/\{\{PROJECT\}\}/g, 'your project');
  const tokens = marked.lexer(md);
  const slug = slugger();
  const toc = [];
  const sections = [];
  let title = page.title;
  let sec = { h: '', id: '', text: [] };
  let firstH1 = -1;

  tokens.forEach((tok, i) => {
    if (tok.type === 'heading') {
      const text = plain(tok.tokens).trim();
      tok.id = slug(text);
      if (tok.depth === 1 && firstH1 < 0) {
        firstH1 = i;
        title = page.title || text;
        if (!page.h1) page.h1 = text;
        return;
      }
      if (tok.depth <= 3) toc.push({ depth: tok.depth, id: tok.id, text });
      sections.push(sec);
      sec = { h: text, id: tok.id, text: [] };
    } else if (tok.type !== 'space' && tok.type !== 'hr') {
      sec.text.push(plain(tok));
    }
  });
  sections.push(sec);
  if (firstH1 >= 0) tokens.splice(firstH1, 1);

  let html = marked.parser(tokens);
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');

  return {
    html,
    title,
    toc,
    sections: sections
      .map((s) => ({ h: s.h, id: s.id, x: s.text.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600) }))
      .filter((s) => s.h || s.x),
  };
}

// ---------------------------------------------------------------- layout

const navFlat = pages; // prev/next order

function head({ title, description, base, out }) {
  const canonical = config.siteUrl ? `<link rel="canonical" href="${config.siteUrl.replace(/\/$/, '')}/${out.replace(/index\.html$/, '')}">` : '';
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="#0a0c12">
${canonical}
<link rel="icon" href="${base}assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}assets/css/site.css?v=${VERSION}">
<script>(function(){try{var t=localStorage.getItem('aidlc-theme');if(!t){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.setAttribute('data-theme',t)}catch(e){}})();</script>
</head>`;
}

const ICON = {
  search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  github: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z"/></svg>',
  sun: '<svg class="i-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg class="i-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

function logo(base) {
  return `<a class="brand" href="${base}" aria-label="${esc(config.name)} home">
  <svg class="brand-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
    <defs><linearGradient id="bm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--a1)"/><stop offset="1" stop-color="var(--a2)"/></linearGradient></defs>
    <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="none" stroke="url(#bm)" stroke-width="2.5"/>
    <path d="M9 21.5 14.2 10h3.6L23 21.5M11.4 17h9.2" fill="none" stroke="url(#bm)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <span class="brand-name">${esc(config.name)}</span>
</a>`;
}

function siteHeader(base, active) {
  const link = (href, label, key) => `<a href="${base}${href}"${active === key ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<header class="site-header">
  <div class="header-inner">
    ${logo(base)}
    <nav class="main-nav" aria-label="Main">
      ${link('docs/getting-started/', 'Get started', 'start')}
      ${link('docs/', 'Docs', 'docs')}
      ${link('docs/workflows/', 'Workflows', 'workflows')}
      ${link('docs/guides/developer/', 'Role guides', 'guides')}
      ${link('docs/changelog/', 'Changelog', 'changelog')}
    </nav>
    <div class="header-actions">
      <button class="search-trigger" type="button" data-search-open aria-label="Search docs">${ICON.search}<span>Search docs</span><kbd>Ctrl K</kbd></button>
      <a class="version-pill" href="${base}docs/changelog/" title="Framework version">v${esc(VERSION)}</a>
      <button class="icon-btn" type="button" data-theme-toggle aria-label="Toggle colour theme">${ICON.sun}${ICON.moon}</button>
      <a class="icon-btn" href="${config.repo}" target="_blank" rel="noopener" aria-label="Source on GitHub">${ICON.github}</a>
      <button class="icon-btn menu-btn" type="button" data-menu-toggle aria-label="Open menu">${ICON.menu}</button>
    </div>
  </div>
</header>`;
}

function siteFooter(base) {
  return `<footer class="site-footer">
  <div class="footer-inner">
    <div class="footer-brand">
      ${logo(base)}
      <p>${esc(config.tagline)}. <strong>AI drafts, a named person decides.</strong></p>
      <p class="muted small">${esc(config.fullName)} v${esc(VERSION)}</p>
    </div>
    <div class="footer-cols">
      <div><h4>Start</h4>
        <a href="${base}docs/getting-started/">Getting started</a>
        <a href="${base}docs/adoption/">Adopting in a project</a>
        <a href="${base}docs/connect/">Connecting the board</a></div>
      <div><h4>Learn</h4>
        <a href="${base}docs/sdlc-phases/">SDLC phases</a>
        <a href="${base}docs/roles/">Roles</a>
        <a href="${base}docs/architecture/">Architecture</a></div>
      <div><h4>Reference</h4>
        <a href="${base}docs/configuration/">aidlc.yaml</a>
        <a href="${base}docs/workflows/">Workflows</a>
        <a href="${base}docs/agents/">AI agents</a></div>
      <div><h4>Project</h4>
        <a href="${base}docs/changelog/">Changelog</a>
        <a href="${config.repo}" target="_blank" rel="noopener">Source code</a>
        <a href="${config.repo}/issues" target="_blank" rel="noopener">Report an issue</a></div>
    </div>
  </div>
</footer>`;
}

function searchModal() {
  return `<div class="search-modal" data-search-modal hidden>
  <div class="search-backdrop" data-search-close></div>
  <div class="search-panel" role="dialog" aria-modal="true" aria-label="Search the documentation">
    <div class="search-input-row">${ICON.search}<input type="search" placeholder="Search docs, workflows, standards…" autocomplete="off" spellcheck="false" data-search-input><kbd data-search-close>Esc</kbd></div>
    <ul class="search-results" data-search-results></ul>
    <div class="search-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span></div>
  </div>
</div>`;
}

function scripts(base) {
  return `<script>window.AIDLC_BASE=${JSON.stringify(base)};</script>
<script src="${base}assets/js/site.js?v=${VERSION}" defer></script>`;
}

function sidebar(base, activeSlug) {
  return config.nav
    .map(
      (g) => `<div class="side-group"><h5>${esc(g.title)}</h5><ul>${g.items
        .map((it) => {
          const on = it.slug === activeSlug;
          return `<li><a href="${base}${docUrl(it.slug)}"${on ? ' aria-current="page"' : ''}>${esc(it.title)}</a></li>`;
        })
        .join('')}</ul></div>`
    )
    .join('');
}

function docPage({ page, title, description, bodyHtml, toc, prev, next, eyebrow, headerExtra = '' }) {
  const out = outFor(page.slug);
  const base = baseFor(out);
  const activeSlug = page.parent || page.slug;
  const tocHtml = toc.length
    ? `<nav class="toc" aria-label="On this page"><h5>On this page</h5><ul>${toc
        .map((t) => `<li class="d${t.depth}"><a href="#${t.id}">${esc(t.text)}</a></li>`)
        .join('')}</ul></nav>`
    : '';
  const pn = (p, dir) =>
    p ? `<a class="pn pn-${dir}" href="${base}${docUrl(p.slug)}"><span>${dir === 'prev' ? 'Previous' : 'Next'}</span><strong>${esc(p.title)}</strong></a>` : '<span></span>';
  const src = page.src ? `<a class="edit-link" href="${config.repo}/blob/main/${page.src}" target="_blank" rel="noopener">View source on GitHub ${ICON.arrow}</a>` : '';

  return `${head({ title: `${title} · ${config.name} docs`, description, base, out })}
<body class="docs">
${siteHeader(base, page.parent === 'workflows' || page.slug === 'workflows' ? 'workflows' : page.slug?.startsWith('guides/') ? 'guides' : page.slug === 'changelog' ? 'changelog' : page.slug === 'getting-started' ? 'start' : 'docs')}
<div class="docs-shell">
  <aside class="sidebar" data-sidebar><div class="sidebar-inner">${sidebar(base, activeSlug)}</div></aside>
  <main class="doc" id="main">
    <div class="doc-header">
      <div class="eyebrow">${esc(eyebrow || page.group || 'Docs')}</div>
      <h1>${esc(title)}</h1>
      ${headerExtra}
    </div>
    <article class="prose">${bodyHtml}</article>
    <div class="doc-foot">${src}<div class="prev-next">${pn(prev, 'prev')}${pn(next, 'next')}</div></div>
  </main>
  ${tocHtml}
</div>
${siteFooter(base)}
${searchModal()}
${scripts(base)}
</body>
</html>`;
}

// ---------------------------------------------------------------- build

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
copyDir(path.join(SRC, 'assets'), path.join(DIST, 'assets'));

const searchIndex = [];
const addToIndex = (page, title, sections, kind) => {
  const url = docUrl(page.slug);
  for (const s of sections) {
    searchIndex.push({ p: title, k: kind, h: s.h, u: url + (s.id ? `#${s.id}` : ''), x: s.x });
  }
};

// 1. Markdown pages in the nav.
for (let i = 0; i < navFlat.length; i++) {
  const page = navFlat[i];
  if (!page.src) continue;
  if (!exists(page.src)) {
    console.warn(`! Missing ${page.src}, skipped`);
    continue;
  }
  page.base = baseFor(outFor(page.slug));
  const r = renderMarkdown(read(page.src), page);
  const title = page.h1 || page.title;
  const description = r.sections.find((s) => s.x)?.x.slice(0, 180) || config.description;
  write(
    outFor(page.slug),
    docPage({ page, title, description, bodyHtml: r.html, toc: r.toc, prev: navFlat[i - 1], next: navFlat[i + 1] })
  );
  addToIndex(page, page.title, r.sections, page.group);
}

// 2. Workflow and reviewer pages.
const roleChip = (proc) => `<span class="chip chip-role" data-role="${proc}">${esc(PROCESS_LABEL[proc] || proc)}</span>`;
for (const list of [workflows, reviewers]) {
  for (const page of list) {
    page.base = baseFor(outFor(page.slug));
    const { body } = parseFrontMatter(read(page.src));
    const r = renderMarkdown(body, page);
    const fm = page.fm;
    const isCmd = list === workflows;
    const usage = isCmd ? `/${page.name}${fm['argument-hint'] ? ' ' + fm['argument-hint'] : ''}` : '';
    const nextChips = (fm.next || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => (workflowNames.has(n) ? `<a class="chip chip-link" href="${page.base}docs/workflows/${n}/">/${esc(n)}</a>` : `<span class="chip">${esc(n)}</span>`))
      .join('');
    const headerExtra = `<p class="lede">${inlineCode(fm.description || '')}</p>
<div class="meta-row">${roleChip(page.proc)}${fm.phase !== undefined && fm.phase !== '' ? `<span class="chip">Phase ${esc(fm.phase)}</span>` : ''}${!isCmd ? '<span class="chip">Reviewer agent · read-only</span>' : ''}${fm.tools ? `<span class="chip">Tools: ${esc(fm.tools)}</span>` : ''}</div>
${usage ? `<div class="usage"><span class="usage-label">Usage</span><code>${esc(usage)}</code><button class="copy-btn" type="button" data-copy="${esc('/' + page.name)}">Copy</button></div>` : ''}
${nextChips ? `<div class="next-row"><span class="usage-label">Then run</span>${nextChips}</div>` : ''}`;
    const idx = list.indexOf(page);
    write(
      outFor(page.slug),
      docPage({
        page,
        title: isCmd ? `/${page.name}` : page.name,
        description: fm.description || config.description,
        bodyHtml: r.html,
        toc: r.toc,
        prev: list[idx - 1] && { slug: list[idx - 1].slug, title: list[idx - 1].title },
        next: list[idx + 1] && { slug: list[idx + 1].slug, title: list[idx + 1].title },
        eyebrow: isCmd ? 'Workflow' : 'Reviewer agent',
        headerExtra,
      })
    );
    addToIndex(page, isCmd ? `/${page.name}` : page.name, [{ h: '', id: '', x: fm.description || '' }, ...r.sections], isCmd ? 'Workflow' : 'Reviewer agent');
  }
}

// 3. Template pages.
for (const page of templates) {
  page.base = baseFor(outFor(page.slug));
  const r = renderMarkdown(read(page.src), page);
  page.title = `${page.name.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())} template`;
  const idx = templates.indexOf(page);
  write(
    outFor(page.slug),
    docPage({
      page,
      title: page.title,
      description: `The ${page.name} artifact template.`,
      bodyHtml: r.html,
      toc: r.toc,
      prev: templates[idx - 1] && { slug: templates[idx - 1].slug, title: `${templates[idx - 1].name} template` },
      next: templates[idx + 1] && { slug: templates[idx + 1].slug, title: `${templates[idx + 1].name} template` },
      eyebrow: 'Artifact template',
      headerExtra: `<p class="lede">The reference shape for this artifact. <code>aidlc init</code> copies it to <code>docs/templates/</code> when you choose the process it belongs to.</p>`,
    })
  );
  addToIndex(page, page.title, r.sections, 'Template');
}

// 4. Generated catalog pages.
function catalogPage(slug, title, lede, bodyHtml) {
  const i = navFlat.findIndex((p) => p.slug === slug);
  const page = navFlat[i];
  write(
    outFor(slug),
    docPage({
      page,
      title,
      description: lede,
      bodyHtml,
      toc: [],
      prev: navFlat[i - 1],
      next: navFlat[i + 1],
      headerExtra: `<p class="lede">${lede}</p>`,
    })
  );
}

{
  const base = baseFor(outFor('workflows'));
  const phases = [...new Set(workflows.map((w) => w.fm.phase).filter((p) => p !== undefined && p !== ''))].sort((a, b) => a - b);
  const filters = `<div class="filter-bar" data-filter-bar>
  <button class="chip chip-filter is-on" data-filter="all">All</button>
  ${PROCESS_ORDER.filter((p) => workflows.some((w) => w.proc === p)).map((p) => `<button class="chip chip-filter" data-filter="${p}">${esc(PROCESS_LABEL[p])}</button>`).join('')}
</div>`;
  const card = (w) => `<a class="wf-card" href="${base}docs/workflows/${w.name}/" data-proc="${w.proc}">
  <div class="wf-top"><code>/${esc(w.name)}</code>${w.fm.phase !== undefined && w.fm.phase !== '' ? `<span class="wf-phase">P${esc(w.fm.phase)}</span>` : ''}</div>
  <p>${inlineCode(w.fm.description || '')}</p>
  ${roleChip(w.proc)}
</a>`;
  const groups = PROCESS_ORDER.map((p) => {
    const ws = workflows.filter((w) => w.proc === p);
    if (!ws.length) return '';
    return `<section class="wf-group" data-group="${p}"><h2 id="${p}">${esc(PROCESS_LABEL[p])} <span class="count">${ws.length}</span></h2><div class="wf-grid">${ws.map(card).join('')}</div></section>`;
  }).join('');
  const rv = `<section class="wf-group" data-group="reviewers"><h2 id="reviewers">Reviewer agents <span class="count">${reviewers.length}</span></h2>
<p>Independent, read-only sub-agents the workflows call, and that CI runs headless on the pull request.</p>
<div class="wf-grid">${reviewers.map((r) => `<a class="wf-card" href="${base}docs/workflows/agents/${r.name}/"><div class="wf-top"><code>${esc(r.name)}</code></div><p>${inlineCode(r.fm.description || '')}</p>${roleChip(r.proc)}</a>`).join('')}</div></section>`;
  const how = `<div class="callout"><p><strong>How to run a workflow.</strong> Workflows have different names in each agent:</p><ul>
<li><code>/write-story</code> in Claude Code, Cursor and Antigravity CLI</li>
<li><code>/aidlc:write-story</code> in Gemini CLI (legacy)</li>
<li>a prompt file in GitHub Copilot</li>
<li>in Codex and tier-2 agents, ask for "the write-story workflow"</li></ul>
<p>Not sure what to run? Ask <a href="${base}docs/workflows/aidlc/"><code>/aidlc</code></a>, for example "I'm a QA and the story is merged, what now?"</p></div>`;
  catalogPage(
    'workflows',
    'Workflow catalog',
    `${workflows.length} role workflows covering every lifecycle phase, plus ${reviewers.length} reviewer agents. Each one is agent-neutral: the same file drives every supported AI agent.`,
    `<div class="prose">${how}</div>${filters}${groups}${rv}`
  );
}

{
  const base = baseFor(outFor('templates'));
  const grid = templates
    .map((t) => {
      const first = read(t.src).split(/\r?\n/).find((l) => l.startsWith('# ')) || '';
      return `<a class="wf-card" href="${base}docs/templates/${t.name}/"><div class="wf-top"><code>${esc(t.name)}</code></div><p>${esc(first.replace(/^#\s*/, ''))}</p></a>`;
    })
    .join('');
  catalogPage(
    'templates',
    'Artifact templates',
    `${templates.length} templates, one for each artifact in the lifecycle. The workflows produce these shapes, and the templates are the reference for "complete enough".`,
    `<div class="wf-grid">${grid}</div>`
  );
}

// 5. Landing page.
{
  const base = '';
  const wfLink = (w) =>
    workflowNames.has(w)
      ? `<a class="chip chip-link" href="docs/workflows/${w}/">/${esc(w)}</a>`
      : `<a class="chip chip-link chip-cli" href="docs/getting-started/">${esc(w)}</a>`;
  const rail = config.phases
    .map(
      (p, i) => `<button class="phase-node${i === 0 ? ' is-active' : ''}" type="button" role="tab" aria-selected="${i === 0}" data-phase="${p.n}">
  <span class="phase-num">${p.n}</span><span class="phase-name">${esc(p.name)}</span><span class="phase-owner">${esc(p.owner)}</span>
</button>`
    )
    .join('');
  const panels = config.phases
    .map(
      (p, i) => `<div class="phase-panel${i === 0 ? ' is-active' : ''}" role="tabpanel" data-panel="${p.n}"${i === 0 ? '' : ' hidden'}>
  <div class="phase-panel-head"><span class="phase-big">${String(p.n).padStart(2, '0')}</span><div><h3>${esc(p.name)}</h3><span class="owner-tag">Owner · ${esc(p.owner)}</span></div></div>
  <p>${inlineCode(p.blurb)}</p>
  <div class="phase-cols">
    <div><h4>Workflows</h4><div class="chip-row">${p.workflows.map(wfLink).join('')}</div></div>
    <div><h4>Exit gate</h4><p class="gate">${inlineCode(p.gate)}</p></div>
  </div>
</div>`
    )
    .join('');
  const agentsHtml = (tier) =>
    config.agents
      .filter((a) => a.tier === tier)
      .map((a) => `<div class="agent-card tier-${tier}"><div class="agent-dot"></div><div><strong>${esc(a.name)}</strong><span>${esc(a.how)}</span></div></div>`)
      .join('');
  const stacksHtml = stacks
    .map((s) => `<div class="stack-chip" title="${esc(s.detail)}"><code>${esc(s.name)}</code><span>${esc(s.label)}</span></div>`)
    .join('');
  const marquee = config.agents.map((a) => `<span>${esc(a.name)}</span>`).join('<i>◆</i>');

  let html = fs.readFileSync(path.join(SRC, 'pages', 'index.html'), 'utf8');
  const vars = {
    HEAD: head({ title: `${config.name} · ${config.tagline}`, description: config.description, base, out: 'index.html' }),
    HEADER: siteHeader(base, 'home'),
    FOOTER: siteFooter(base),
    SEARCH: searchModal(),
    SCRIPTS: scripts(base),
    VERSION: esc(VERSION),
    NAME: esc(config.name),
    FULLNAME: esc(config.fullName),
    REPO: config.repo,
    RAW: config.rawBase,
    PHASE_RAIL: rail,
    PHASE_PANELS: panels,
    AGENTS_T1: agentsHtml(1),
    AGENTS_T2: agentsHtml(2),
    AGENT_MARQUEE: marquee,
    STACKS: stacksHtml,
    LATEST_TITLE: esc((read('CHANGELOG.md').match(/^##\s+[\d.]+\s+[—-]\s+(.+)$/m) || [, 'See what changed'])[1].replace(/`/g, '')),
    N_WORKFLOWS: String(workflows.length),
    N_STACKS: String(stacks.length),
    N_TEMPLATES: String(templates.length),
    N_AGENTS_T1: String(config.agents.filter((a) => a.tier === 1).length),
  };
  html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  write('index.html', html);
}

// 6. 404, search index, sitemap, host hints.
{
  // Absolute base: a 404 can be served at any depth, so it links from the site root.
  const base = '/';
  write(
    '404.html',
    `${head({ title: `Page not found · ${config.name}`, description: config.description, base, out: '404.html' })}
<body class="page-404">
${siteHeader(base, '')}
<main class="notfound"><div class="nf-code">404</div><h1>This page drifted out of scope.</h1><p>No acceptance criterion covers it. Try the docs, or search.</p>
<div class="hero-ctas"><a class="btn btn-primary" href="${base}docs/">Open the docs ${ICON.arrow}</a><button class="btn btn-ghost" type="button" data-search-open>Search</button></div></main>
${siteFooter(base)}
${searchModal()}
${scripts(base)}
</body></html>`
  );
}
write('assets/search-index.js', `window.AIDLC_SEARCH=${JSON.stringify(searchIndex)};`);
write('.nojekyll', '');
if (config.siteUrl) {
  const site = config.siteUrl.replace(/\/$/, '');
  const urls = ['', ...pages.map((p) => docUrl(p.slug)), ...workflows.map((w) => docUrl(w.slug)), ...templates.map((t) => docUrl(t.slug))];
  write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${site}/${u}</loc></url>`).join('\n')}\n</urlset>\n`
  );
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
}

const total = navFlat.filter((p) => p.src).length + workflows.length + reviewers.length + templates.length + 3;
console.log(`✓ Built ${total} pages (framework v${VERSION}, ${workflows.length} workflows, ${stacks.length} stacks) into dist/ in ${Date.now() - t0} ms`);
