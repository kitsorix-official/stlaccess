# STLACCESS

Static Astro site for the STLACCESS rebuild/holding page.

## Stack

- [Astro](https://astro.build/) (static output)
- Vanilla CSS + small vanilla JS (no runtime framework)
- Cloudflare Pages-style static headers/redirects via `public/_headers` and `public/_redirects`

## Project structure

```txt
public/                  # static files copied as-is (robots, headers, redirects, verification)
src/
  components/
    layout/              # shared site chrome (header/footer)
    ui/                  # reusable UI pieces (section head, feature card)
    home/                # homepage sections (data-driven)
    not-found/           # 404 memory game component
  data/                  # site config + homepage content (features/progress/FAQ/steps)
  layouts/               # BaseLayout (head/meta/skip link/document shell)
  pages/                 # route files (index.astro, 404.astro)
  scripts/               # client JS (home interactions, 404 game, legacy shipped scripts)
  styles/                # global tokens/base + page-scoped styles
scripts/                 # build/check/stress/indexnow helpers
```

## Commands

```bash
npm install
npm run dev      # astro dev
npm run build    # astro build + sitemap generation
npm run check    # static/security/content checks on dist/
npm run stress   # local stress/smoke test against dist/
npm run test     # build + check + stress
```

## Editing content

- Site-wide metadata: `src/data/site.ts`
- Homepage copy/sections: `src/data/home.ts`
- Homepage layout/composition: `src/pages/index.astro` + `src/components/home/*`
- 404 page/game: `src/pages/404.astro` + `src/components/not-found/MemoryGame.astro` + `src/scripts/404.js`

## Notes

- `public/_headers` contains the CSP/security headers; keep scripts/styles external (the check enforces this).
- `scripts/build.mjs` also copies legacy `observer.js`/`observatory.js` into `dist/js/` and regenerates `sitemap.xml` with the current date.
