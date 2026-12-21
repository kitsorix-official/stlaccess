import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dataPath = path.join(root, 'src', 'data', 'pages.json');
const publicDir = path.join(root, 'public');

const manifest = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const { pages, pillars, site: baseUrl } = manifest;

// --- _redirects: canonical slash form + every legacy/archive/brand path -----
const redirects = new Map();
redirects.set('/index.html', '/');

for (const page of pages) {
  if (page.path !== '/' && page.path.endsWith('/')) {
    redirects.set(page.path.slice(0, -1), page.path);
  }
  for (const source of page.legacy) {
    if (source !== page.path && !redirects.has(source)) {
      redirects.set(source, page.path);
    }
  }
}

const redirectLines = [
  '# 301 canonicalisation and legacy/archive redirects for stlaccess.com.',
  '# Generated from src/data/pages.json — edit the manifest, not this file.',
  '',
  ...[...redirects.entries()].map(([source, destination]) => `${source} ${destination} 301`),
  '',
];

fs.writeFileSync(path.join(publicDir, '_redirects'), redirectLines.join('\n'), 'utf8');

// --- llms.txt: machine-readable site and formula directory ------------------
const byUrl = (page) => `${page.path} — ${page.title}`;
const llms = [
  '# STLACCESS',
  '',
  '> Browser-local STL inspector, scale conversions, FDM engineering and mesh preparation. No uploads, no accounts, no product reviews.',
  '',
  `Site: ${baseUrl}`,
  'Trailing slash: true',
  'Processing: browser RAM only',
  '',
  '## Pillars',
  ...pillars.map((pillar) => `- [${pillar.title}](${baseUrl}${pillar.path}) — ${pillar.description}`),
  '',
  '## Pages',
  ...pages.map((page) => `- [${page.title}](${baseUrl}${page.path}) — ${page.description}`),
  '',
  '## Formula directory',
  ...pages.flatMap((page) =>
    page.formulas.map(
      (formula) =>
        `- ${formula.name}: ${formula.expression}${formula.note ? ` (${formula.note})` : ''} [${byUrl(page)}]`,
    ),
  ),
  '',
  '## Diagrams',
  ...[...new Set(pages.map((page) => page.diagram).filter(Boolean))].map(
    (diagram) => `- ${baseUrl}${diagram}`,
  ),
  '',
];

fs.writeFileSync(path.join(publicDir, 'llms.txt'), llms.join('\n'), 'utf8');

// --- index.md: clean Markdown mirror of the site ----------------------------
const markdown = [
  '# STLACCESS',
  '',
  'Browser tools and calculators for local 3D print preparation. Every tool runs in the browser; no file is uploaded.',
  '',
  '## Sections',
  ...pillars.map((pillar) => `- [${pillar.title}](${pillar.path}) — ${pillar.description}`),
  '',
  '## Pages',
  ...pages.map((page) => `- [${page.title}](${page.path}) — ${page.description}`),
  '',
  '## Methods and formulae',
  ...pages.flatMap((page) =>
    page.formulas.map((formula) => `- **${formula.name}**: \`${formula.expression}\` — ${byUrl(page)}`),
  ),
  '',
];

fs.writeFileSync(path.join(publicDir, 'index.md'), markdown.join('\n'), 'utf8');

console.log(`Generated ${redirects.size} redirects, llms.txt and index.md from pages.json.`);
