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
    "base-uri 'self'",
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
      warnings.push(`${name}: external reference ${url}`);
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

function rulesForAgent(agent) {
  const start = robotLines.findIndex(
    (line) => line.toLowerCase() === `user-agent: ${agent}`.toLowerCase(),
  );
  if (start === -1) return null;

  const rules = [];
  for (let i = start + 1; i < robotLines.length; i += 1) {
    const line = robotLines[i];
    if (!line || /^user-agent:/i.test(line)) break;
    rules.push(line);
  }
  return rules.join(" ").toLowerCase();
}

const robotChecks = [
  ["GPTBot", "disallow: /"],
  ["Google-Extended", "disallow: /"],
  ["CCBot", "disallow: /"],
  ["OAI-SearchBot", "allow: /"],
  ["PerplexityBot", "allow: /"],
];
for (const [agent, expected] of robotChecks) {
  const rules = rulesForAgent(agent);
  if (rules === null) problems.push(`robots.txt: missing ${agent}`);
  else if (!rules.includes(expected)) {
    problems.push(`robots.txt: expected ${agent} -> ${expected}`);
  }
}
if (!robots.includes("Sitemap: https://stlaccess.com/sitemap.xml")) {
  problems.push("robots.txt: missing sitemap declaration");
}

// --- Redirects --------------------------------------------------------------

const redirects = read(path.join(dist, "_redirects"));
if (/^\s*\/\*\s+\/\S*\s+30[12]/m.test(redirects)) {
  problems.push("_redirects: catch-all rule redirects / to itself (redirect loop)");
}

// --- Leak checks ------------------------------------------------------------

if (allFiles.some((f) => f.endsWith(".map"))) {
  problems.push("dist contains source maps");
}

const sensitiveName = /(^|\/)(\.env|\.git|id_rsa|id_ed25519|.*\.(pem|key|p12|pfx))$/i;
for (const file of allFiles) {
  const name = rel(file);
  if (sensitiveName.test(name)) problems.push(`sensitive file in dist: ${name}`);

  if (!/\.(?:html|css|js|txt|xml|json|svg|webmanifest)$/i.test(name)) continue;
  const text = read(file);
  for (const [label, pattern] of secretPatterns) {
    if (pattern.test(text) && !jsFiles.includes(file)) {
      problems.push(`${name}: possible secret (${label})`);
    }
  }
}

// --- Report -----------------------------------------------------------------

console.log("Security check");
console.log(`  dist files: ${allFiles.length}`);
console.log(`  html: ${htmlFiles.length}, css: ${cssFiles.length}, js: ${jsFiles.length}`);
console.log(`  problems: ${problems.length}, warnings: ${warnings.length}`);

for (const warning of warnings) console.log(`  warning: ${warning}`);

if (problems.length) {
  console.error("\nProblems:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log("\nAll checks passed.");
