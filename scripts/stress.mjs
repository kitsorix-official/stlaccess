import fs from "node:fs";
import path from "node:path";
import http from "node:http";

const root = process.cwd();
const dist = path.join(root, "dist");

if (!fs.existsSync(dist)) {
  console.error("dist/ is missing. Run `npm run build` before `npm run stress`.");
  process.exit(1);
}

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith("--"))
    .map((arg) => {
      const [key, value = "true"] = arg.replace(/^--/, "").split("=");
      return [key, value];
    }),
);

const total = Number(args.requests ?? 500);
const concurrency = Number(args.concurrency ?? 25);

if (!Number.isInteger(total) || total < 1 || !Number.isInteger(concurrency) || concurrency < 1) {
  console.error("Usage: npm run stress -- --requests=500 --concurrency=25");
  process.exit(1);
}

function parseHeaderRules(text) {
  const rules = [];
  let current = null;

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    if (!current) continue;
    const line = raw.trim();
    const index = line.indexOf(":");
    if (index > 0) {
      current.headers.push([line.slice(0, index).trim(), line.slice(index + 1).trim()]);
    }
  }

  return rules;
}

const headerRules = parseHeaderRules(
  fs.readFileSync(path.join(dist, "_headers"), "utf8"),
);

function patternMatches(pattern, pathname) {
  if (pattern === "/*") return true;
  if (pattern === "/.*") return pathname.startsWith("/.");
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`).test(pathname);
}

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function resolveFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }

  const normalizedDist = path.resolve(dist);
  let target = path.normalize(path.join(normalizedDist, decoded));

  if (target !== normalizedDist && !target.startsWith(`${normalizedDist}${path.sep}`)) {
    return null;
  }

  if (decoded.endsWith("/") || (fs.existsSync(target) && fs.statSync(target).isDirectory())) {
    target = path.join(target, "index.html");
  }

  return target;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  let file = resolveFile(url.pathname);
  let status = 200;

  if (!file || !fs.existsSync(file)) {
    file = path.join(dist, "404.html");
    status = 404;
  }

  const headers = {
    "Content-Type": mime[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Cache-Control": "no-store",
  };

  for (const rule of headerRules) {
    if (!patternMatches(rule.pattern, url.pathname)) continue;
    for (const [key, value] of rule.headers) headers[key] = value;
  }

  res.writeHead(status, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(file).pipe(res);
});

function findLocalAsset(html, pattern) {
  const match = html.match(pattern);
  return match ? match[1] : null;
}

const indexHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const notFoundHtml = fs.readFileSync(path.join(dist, "404.html"), "utf8");
const homeCss = findLocalAsset(indexHtml, /href="([^"]+\.css)"/);
const homeJs = findLocalAsset(indexHtml, /src="([^"]+home[^"]*\.js)"/) || findLocalAsset(indexHtml, /src="([^"]+\.js)"/);
const notFoundCss = findLocalAsset(notFoundHtml, /href="([^"]+\.css)"/);
const notFoundJs = findLocalAsset(notFoundHtml, /src="([^"]+404[^"]*\.js)"/) || findLocalAsset(notFoundHtml, /src="([^"]+\.js)"/);

const targets = [
  { path: "/", status: 200, contains: "Local STL Scale" },
  { path: "/404.html", status: 200, contains: "404 Memory Match" },
  { path: "/about/", status: 200, contains: "Engineering Methodology" },
  { path: "/privacy/", status: 200, contains: "Zero-Upload" },
  { path: "/tools/", status: 200, contains: "Local tools for 3D printing math" },
  { path: "/tools/stl-inspector/", status: 200, contains: "Deep STL diagnostics" },
  { path: "/tools/scale-converter/", status: 200, contains: "Slicer percentage" },
  { path: "/scale/32mm-to-28mm-conversion/", status: 200, contains: "87.5%" },
  { path: "/fdm/", status: 200, contains: "Fine-detail filament printing hub" },
  { path: "/mesh/fix-slicer-scaling-and-unit-errors/", status: 200, contains: "25.4" },
  { path: "/robots.txt", status: 200, contains: "Sitemap: https://stlaccess.com/sitemap.xml" },
  { path: "/sitemap.xml", status: 200, contains: "<loc>https://stlaccess.com/</loc>" },
  { path: "/llms.txt", status: 200, contains: "Formula directory" },
  { path: "/index.md", status: 200, contains: "Browser tools" },
  { path: "/app.js", status: 200 },
  { path: "/workbench.js", status: 200 },
  { path: "/OrbitControls.js", status: 200 },
  { path: "/template-ui.js", status: 200 },
  { path: "/calculator-demo.js", status: 200 },
  { path: "/three.module.js", status: 200 },
  { path: "/three.core.js", status: 200 },
  { path: "/diagrams/stl-unit-scaling-10x.svg", status: 200 },
  { path: "/missing-page", status: 404, contains: "404 Memory Match" },
  { path: "/..%2f..%2fetc%2fpasswd", status: 404 },
];

for (const asset of [homeCss, homeJs, notFoundCss, notFoundJs]) {
  if (asset && asset.startsWith("/")) {
    targets.push({ path: asset, status: 200 });
  }
}

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

const latencies = [];
const failures = [];
let cursor = 0;
const started = performance.now();

async function worker() {
  while (true) {
    const index = cursor;
    cursor += 1;
    if (index >= total) return;

    const target = targets[index % targets.length];
    const requestStart = performance.now();

    try {
      const response = await fetch(base + target.path, { redirect: "manual" });
      if (target.contains) {
        const text = await response.text();
        if (!text.includes(target.contains)) {
          failures.push(`${target.path}: body did not contain expected text`);
        }
      } else {
        await response.arrayBuffer();
      }
      if (response.status !== target.status) {
        failures.push(`${target.path}: expected ${target.status}, got ${response.status}`);
      }
    } catch (error) {
      failures.push(`${target.path}: ${error.message}`);
    }

    latencies.push(performance.now() - requestStart);
  }
}

try {
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
} finally {
  server.close();
}

const elapsed = performance.now() - started;
const sorted = latencies.slice().sort((a, b) => a - b);

function percentile(p) {
  if (!sorted.length) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

console.log("Local stress test");
console.log(`  requests: ${total}`);
console.log(`  concurrency: ${concurrency}`);
console.log(`  duration: ${elapsed.toFixed(0)} ms`);
console.log(`  throughput: ${(total / (elapsed / 1000)).toFixed(0)} req/s`);
console.log(`  latency p50: ${percentile(50).toFixed(1)} ms`);
console.log(`  latency p95: ${percentile(95).toFixed(1)} ms`);
console.log(`  latency max: ${Math.max(...sorted).toFixed(1)} ms`);

if (failures.length) {
  console.error(`\nFailures (${failures.length}):`);
  for (const failure of failures.slice(0, 20)) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log("\nAll requests returned the expected status and content.");
