# STLACCESS

Static Astro site for local, browser-only 3D print tools and guides.

## Stack

- [Astro](https://astro.build/) static output, directory build format (trailing-slash URLs)
- Vanilla CSS + external vanilla JS (no inline scripts or styles)
- Cloudflare Pages-style static headers/redirects via `public/_headers` and `public/_redirects`
- Local Three.js copy for the STL inspector ES module

## Project structure

```txt
public/                  # static files copied as-is
  app.js                 # deep STL inspector module (imports ./three.module.js)
  workbench.js           # homepage workbench: viewport, telemetry, unit fixes, slicer math
  OrbitControls.js       # same-origin copy with a local Three.js import
  template-ui.js         # mobile nav + copy-button helper + footer year
  calculator-demo.js     # client-side calculator math + ASCII STL download
  index.md               # generated clean Markdown mirror for LLMs
  llms.txt               # generated machine-readable site + formula directory
  _redirects             # generated 301 canonical/legacy map
  robots.txt             # crawler policy incl. Googlebot, Bingbot, OAI, Perplexity, Claude
  diagrams/*.svg         # external lightweight diagrams (never inlined in articles)
src/
  components/
    calculators/         # calculator form fields by tool id
    inspector/           # reusable STL workspace markup
    layout/              # shared header/footer
    templates/           # guide, calculator, hub and inspector page templates
    ui/                  # breadcrumbs, CTA, related links, diagrams
  data/
    pages.json           # SINGLE SOURCE OF TRUTH: 37 pages, content, legacy URLs, formulas
    site.ts              # typed helpers used by Astro routes/templates
    home.ts              # legacy homepage data (not used by the current workbench)
  layouts/               # BaseLayout + ContentLayout
  pages/
    index.astro          # homepage / quick inspector
    404.astro            # error page (noindex, links to / and /tools/)
    [...slug].astro      # all remaining pages from pages.json
  scripts/               # legacy/diagnostic shipped scripts
  styles/                # global tokens, responsive header, home chrome and content styles
scripts/
  generate.mjs           # pages.json -> _redirects, llms.txt, index.md
  build.mjs              # generate -> astro build -> copy local JS -> sitemap.xml
  check.mjs              # dist security/content/canonical/redirect checks
  stress.mjs             # local smoke/stress test against dist/
```

## Commands

```bash
npm ci
npm run dev      # astro dev (run npm run build first for generated public files)
npm run build    # generate assets + astro build + sitemap
npm run check    # static/security/content checks on dist/
npm run stress   # local stress/smoke test against dist/
npm run test     # build + check + stress
```

## Editing content

Edit `src/data/pages.json`. It defines all canonical pages, template kind, pillar,
title/H1/description, CTA target, supporting diagram, legacy 301 sources, article
sections, facts and formulae. `npm run build` regenerates `_redirects`, `llms.txt`,
`index.md` and `sitemap.xml` from that file.

Constraints enforced by content and checks: no uploaded files, no printer/slicer
brand names in prose, no product reviews, no copyrighted game IPs, strict CSP with
external same-origin scripts and styles only.

## Notes

- `public/_headers` contains the CSP/security headers; keep scripts/styles external.
- `scripts/build.mjs` copies legacy `observer.js`/`observatory.js` into `dist/js/`, the
  vendored `three.module.js`/`three.core.js` and a locally rewritten `OrbitControls.js`
  into `dist/` root.
- Sitemap contains all 37 canonical URLs with today's `lastmod`; 404 is intentionally
  excluded and marked `noindex`.
