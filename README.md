# AIDLC website

The documentation website for the AIDLC framework (`aidlc`). It has a landing page plus the
framework's complete documentation, rendered from the framework's own markdown so the two never
drift apart.

The output is a **static site**: plain HTML, CSS and JS with relative links. It runs on any web server
(nginx, Apache, IIS, S3, Netlify, GitHub Pages), at the domain root or under a sub-path. There is
no server-side code and no client-side framework.

## Requirements

- Node.js 18 or later (only for building, not for hosting)

## Commands

```sh
npm install          # once
npm run sync         # copy the docs from ../Aidlc into content/
npm run build        # render content/ + src/ into dist/
npm run dev          # build, serve on http://localhost:4321, rebuild on every change
npm run preview      # serve dist/ as it is
npm run release      # sync + build in one step
```

`npm run sync` reads the framework from `../Aidlc` by default. To use another checkout, run
`npm run sync -- /path/to/Aidlc`, or set `AIDLC_SRC=/path/to/Aidlc`.

## Updating the site when the framework changes

1. Change the docs in the framework repository (`Aidlc/docs`, `Aidlc/processes/...`, and so on).
2. Run `npm run release` in this folder.
3. Upload `dist/` to the server.

Everything is picked up automatically: the version number, the latest changelog headline, new
workflows (from each command's front matter), new templates, new stacks and the search index.

## Hosting

Upload **the contents of `dist/`** to the web root.

- **Clean URLs** such as `/docs/getting-started/` are folders with an `index.html` in them. Every
  static host serves these by default.
- **404 page.** Point the server's error page at `/404.html`.
- **Sitemap and canonical links.** Build with `SITE_URL=https://docs.example.com npm run build`
  to also write `sitemap.xml` and `robots.txt`.

nginx example:

```nginx
server {
  listen 80;
  server_name docs.example.com;
  root /var/www/aidlc;
  index index.html;
  error_page 404 /404.html;
  location / { try_files $uri $uri/ =404; }
  location /assets/ { expires 7d; add_header Cache-Control "public"; }
}
```

Apache: `ErrorDocument 404 /404.html` in `.htaccess`.

The pages load fonts from Google Fonts. To serve everything from your own server, remove the
three `fonts.googleapis.com` lines in `head()` in `scripts/build.mjs`. The site then falls back to
system fonts.

## Project layout

```
site.config.mjs        brand, repository URL, sidebar order, lifecycle phases, agent list
content/               the framework's docs (written by npm run sync; don't edit here)
src/pages/index.html   the landing page template ({{PLACEHOLDERS}} are filled at build)
src/assets/css/        site.css: the design system, light and dark themes
src/assets/js/         site.js: theme, search (Ctrl K or /), copy buttons, lifecycle, TOC
src/assets/img/        favicon
scripts/sync-content.mjs   copies the docs from the framework repository
scripts/build.mjs          renders markdown, rewrites links, builds catalogs and the search index
scripts/serve.mjs          local preview server
dist/                  the built site (upload this)
```

## Customising

- **Rename or rebrand.** Change `name`, `tagline` and `repo` in `site.config.mjs`. Change the colours
  in the `[data-theme]` blocks at the top of `site.css` (`--a1`, `--a2` and `--a3` are the accents).
- **Add a doc to the sidebar.** Add an entry to `nav` in `site.config.mjs`, then add the file to the
  `include` list in `scripts/sync-content.mjs` if it lives outside the folders already synced.
- **Links between docs** are rewritten automatically. A link to a file the site does not render
  goes to that file on GitHub.
