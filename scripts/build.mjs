import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
};

// Keep generated public files (_redirects, llms.txt, index.md) in sync with the manifest.
run(process.execPath, [path.join(root, 'scripts', 'generate.mjs')]);

const astroBin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'astro.cmd' : 'astro');
if (fs.existsSync(astroBin)) {
  run(astroBin, ['build']);
} else {
  // Falls back to npx for environments where deps are installed differently.
  run('npx', ['--no-install', 'astro', 'build']);
}

// Page scripts are served as same-origin external files so strict CSP does not block them.
// Legacy/diagnostic scripts remain intentionally shipped as well.
const shippedScripts = ['home.js', '404.js', 'observer.js', 'observatory.js'];
fs.mkdirSync(path.join(distDir, 'js'), { recursive: true });
for (const name of shippedScripts) {
  const src = path.join(root, 'src', 'scripts', name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distDir, 'js', name));
  }
}

// Local Three.js build, imported by /app.js as a same-origin ES module.
// Recent Three.js releases split the module into three.module.js + three.core.js.
for (const name of ['three.module.js', 'three.core.js']) {
  const source = path.join(root, 'node_modules', 'three', 'build', name);
  if (!fs.existsSync(source)) {
    console.error(`${name} is missing; run npm ci before building.`);
    process.exit(1);
  }
  fs.copyFileSync(source, path.join(distDir, name));
}

// Same-origin OrbitControls with its bare "three" import rewritten to the local module.
const orbitSource = path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'controls', 'OrbitControls.js');
if (!fs.existsSync(orbitSource)) {
  console.error('OrbitControls.js is missing; run npm ci before building.');
  process.exit(1);
}
const orbitControls = fs
  .readFileSync(orbitSource, 'utf8')
  .replace("} from 'three';", "} from './three.module.js';");
fs.writeFileSync(path.join(distDir, 'OrbitControls.js'), orbitControls, 'utf8');

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'pages.json'), 'utf8'));
const lastmod = new Date().toISOString().slice(0, 10);
const urls = manifest.pages
  .map((page) => `  <url>\n    <loc>${manifest.site}${page.path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
  .join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8');
console.log(`Built dist/ with ${manifest.pages.length} canonical URLs (sitemap lastmod ${lastmod})`);
