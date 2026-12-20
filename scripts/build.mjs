import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "dist");

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const astroBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "astro.cmd" : "astro");
if (fs.existsSync(astroBin)) {
  run(astroBin, ["build"]);
} else {
  // Falls back to npx for environments where deps are installed differently.
  run("npx", ["--no-install", "astro", "build"]);
}

// Page scripts are served as same-origin external files so strict CSP does not block them.
// Legacy/diagnostic scripts remain intentionally shipped as well.
const shippedScripts = ["home.js", "404.js", "observer.js", "observatory.js"];
fs.mkdirSync(path.join(distDir, "js"), { recursive: true });
for (const name of shippedScripts) {
  const src = path.join(root, "src", "scripts", name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distDir, "js", name));
  }
}

const lastmod = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://stlaccess.com/</loc>
    <lastmod>${lastmod}</lastmod>
  </url>
</urlset>
`;

fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemap, "utf8");
console.log(`Built dist/ (sitemap lastmod ${lastmod})`);
