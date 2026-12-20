import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const dist = path.join(root, "dist");

const problems = [];
const warnings = [];

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function rel(file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

if (!fs.existsSync(dist)) {
  console.error("dist/ is missing. Run `npm run build` before `npm run check`.");
  process.exit(1);
}

const allFiles = walk(dist);
const htmlFiles = allFiles.filter((f) => f.endsWith(".html"));
const jsFiles = allFiles.filter((f) => f.endsWith(".js"));
const cssFiles = allFiles.filter((f) => f.endsWith(".css"));

const required = [
  "index.html",
  "404.html",
  "robots.txt",
  "sitemap.xml",
  "_headers",
  "_redirects",
  "js/home.js",
  "js/404.js",
  "js/observer.js",
  "js/observatory.js",
  "9dbd07f275014956985b10cb375fe465.txt",
];

for (const file of required) {
  if (!fs.existsSync(path.join(dist, file))) {
    problems.push(`missing required file: ${file}`);
  }
}

// --- Response headers / CSP -------------------------------------------------

const headers = read(path.join(dist, "_headers"));
const cspMatch = headers.match(/^\s*Content-Security-Policy:\s*(.+)$/m);
const csp = cspMatch ? cspMatch[1].trim() : "";

if (!csp) {
  problems.push("no Content-Security-Policy found in _headers");
} else {
  for (const bad of ["'unsafe-inline'", "'unsafe-eval'"]) {
    if (csp.includes(bad)) problems.push(`CSP contains ${bad}`);
  }
  for (const need of [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ]) {
    if (!csp.includes(need)) problems.push(`CSP is missing: ${need}`);
  }
}

for (const header of [
  "X-Content-Type-Options: nosniff",
  "Strict-Transport-Security:",
  "Referrer-Policy:",
  "Permissions-Policy:",
]) {
  if (!headers.includes(header)) problems.push(`_headers is missing: ${header}`);
}

// --- HTML -------------------------------------------------------------------

const secretPatterns = [
  ["AWS access key", /AKIA[0-9A-Z]{16}/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{20,}/],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9]{20,}\b/],
];

for (const file of htmlFiles) {
  const html = read(file);
  const name = rel(file);

  if (/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(html)) {
    problems.push(`${name}: contains an inline <script> block`);
  }
  if (/<style[\s>]/i.test(html)) problems.push(`${name}: contains an inline <style> block`);
  if (/\son[a-z]+\s*=/i.test(html)) problems.push(`${name}: contains an inline event handler`);
  if (/\sstyle\s*=/i.test(html)) problems.push(`${name}: contains an inline style attribute`);
  if (/javascript:/i.test(html)) problems.push(`${name}: contains a javascript: URL`);
  if (/(?:href|src)\s*=\s*["']http:\/\//i.test(html)) {
    problems.push(`${name}: contains an insecure http:// URL`);
  }

  if (
    /target\s*=\s*["']_blank["']/i.test(html) &&
    !/rel\s*=\s*["'][^"']*noopener/i.test(html)
  ) {
    warnings.push(`${name}: target="_blank" without rel="noopener"`);
  }

  const refRe = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = refRe.exec(html))) {
    const url = match[1];
    if (
      !url ||
      url.startsWith("#") ||
      /^(?:data|mailto|tel|javascript):/i.test(url)
    ) {
      continue;
    }
    if (/^https?:\/\//i.test(url)) {
      continue;
    }

    const clean = url.split("#")[0].split("?")[0];
    if (!clean) continue;

    let target = clean.startsWith("/")
      ? path.join(dist, clean)
      : path.join(path.dirname(file), clean);

    if (clean.endsWith("/")) {
      target = path.join(target, "index.html");
    } else if (!path.extname(target)) {
      if (fs.existsSync(`${target}.html`)) target = `${target}.html`;
      else if (fs.existsSync(path.join(target, "index.html"))) {
        target = path.join(target, "index.html");
      }
    }

    if (!fs.existsSync(target)) {
      problems.push(`${name}: broken local reference ${url}`);
    }
  }
}

// --- CSS --------------------------------------------------------------------

for (const file of cssFiles) {
  const css = read(file);
  const name = rel(file);
  if (/@import\s+url\(\s*['"]?https?:/i.test(css)) {
    problems.push(`${name}: external @import`);
  }
  if (/url\(\s*['"]?http:/i.test(css)) {
    problems.push(`${name}: insecure url(http://...) reference`);
  }
  if (/expression\s*\(/i.test(css)) {
    problems.push(`${name}: legacy CSS expression()`);
  }
}

// --- JavaScript -------------------------------------------------------------

for (const file of jsFiles) {
  const js = read(file);
  const name = rel(file);

  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (error) {
    problems.push(`${name}: JavaScript syntax error`);
  }

  for (const [label, pattern] of [
    ["eval()", /\beval\s*\(/],
    ["new Function()", /\bnew\s+Function\s*\(/],
    ["document.write()", /document\.write\s*\(/],
    ["innerHTML/outerHTML assignment", /\.(?:inner|outer)HTML\s*=/],
    ["insertAdjacentHTML()", /insertAdjacentHTML\s*\(/],
    ["srcdoc assignment", /\.srcdoc\s*=/],
  ]) {
    if (pattern.test(js)) problems.push(`${name}: ${label}`);
  }

  if (/http:\/\//i.test(js)) problems.push(`${name}: insecure http:// URL`);

  for (const [label, pattern] of secretPatterns) {
    if (pattern.test(js)) problems.push(`${name}: possible secret (${label})`);
  }
}

// --- Sitemap ----------------------------------------------------------------

const sitemap = read(path.join(dist, "sitemap.xml"));
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (locs.length !== 1 || locs[0] !== "https://stlaccess.com/") {
  problems.push(`sitemap should contain only https://stlaccess.com/ (found: ${locs.join(", ") || "none"})`);
}
if (!/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap)) {
  warnings.push("sitemap lastmod is missing or not YYYY-MM-DD");
}

// --- robots.txt -------------------------------------------------------------

const robots = read(path.join(dist, "robots.txt"));
const robotLines = robots.split(/\r?\n/).map((line) => line.trim());
if (!robotLines.includes("Sitemap: https://stlaccess.com/sitemap.xml")) {
  problems.push("robots.txt is missing the sitemap URL");
}
if (!/^User-agent:\s*\*/im.test(robots)) {
  problems.push("robots.txt is missing a User-agent: * rule");
}

if (warnings.length) {
  console.warn("Warnings:");
  for (const warning of warnings) console.warn(`  - ${warning}`);
}

if (problems.length) {
  console.error(`\nCheck failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`Check passed (${htmlFiles.length} html, ${cssFiles.length} css, ${jsFiles.length} js).`);
