// Checks this static site on your own machine. See SKILL.md beside this file.
//   node .claude/skills/verify/check.js            everything
//   node .claude/skills/verify/check.js --links    files and links only, no browser
//   node .claude/skills/verify/check.js --serve    only serve the site, until Ctrl+C
// Options: --port=8123, --headers=off|on (serve only), --shots=<folder> for screenshots.
// The browser may reach this local server and nothing else, so no run can open checkout,
// send an email or submit anything. The main journey is in journey.js.
"use strict";
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "../../..");
const journey = require("./journey.js");
const BASE = journey.base;
const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=").slice(1).join("=");
const has = (name) => process.argv.includes(`--${name}`);
const problems = new Set();
const bad = (text) => problems.add(text);

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf", ".png": "image/png", ".json": "application/json", ".csv": "text/csv" };
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.name.startsWith(".") || e.name === "node_modules" ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.relative(ROOT, path.join(dir, e.name))]);

// _headers: every matching block adds its headers.
const blocks = [];
if (fs.existsSync(path.join(ROOT, "_headers"))) for (const line of fs.readFileSync(path.join(ROOT, "_headers"), "utf8").split("\n")) {
  if (!line.trim() || line.trim().startsWith("#")) continue;
  if (/^\S/.test(line)) blocks.push({ path: line.trim(), set: [] });
  else { const i = line.indexOf(":"); blocks[blocks.length - 1].set.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}
const headersFor = (p) => blocks.filter((b) => (b.path.endsWith("*") ? p.startsWith(b.path.slice(0, -1)) : p === b.path)).flatMap((b) => b.set);

// What the host does with a path: folder -> index.html, no slash -> redirect, missing -> 404.html.
function resolve(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath); } catch { return { status: 404 }; }
  if (!p.startsWith(BASE)) return { status: 404 };
  const file = path.join(ROOT, p.slice(BASE.length));
  const inside = file === ROOT || file.startsWith(ROOT + path.sep);
  if (!inside || path.relative(ROOT, file).split(path.sep)[0] === ".git" || !fs.existsSync(file)) return { status: 404 };
  if (!fs.statSync(file).isDirectory()) return { status: 200, file };
  if (!p.endsWith("/")) return { status: 301, to: p + "/" };
  const index = path.join(file, "index.html");
  return fs.existsSync(index) ? { status: 200, file: index } : { status: 404 };
}
function serve(withHeaders, port) {
  const server = http.createServer((req, res) => {
    const p = req.url.split("?")[0];
    if (req.method !== "GET" && req.method !== "HEAD") { bad(`${req.method} ${p}: the site tried to send something`); res.writeHead(405).end(); return; }
    const r = resolve(p);
    if (r.status === 301) { res.writeHead(301, { Location: r.to }).end(); return; }
    const file = r.file || path.join(ROOT, "404.html");
    res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
    if (withHeaders) for (const [k, v] of headersFor("/" + p.slice(BASE.length))) res.appendHeader(k, v);
    res.writeHead(r.status);
    res.end(req.method === "HEAD" ? "" : fs.readFileSync(file));
  });
  return new Promise((ok, no) => server.once("error", no).listen(port, "127.0.0.1", () => ok(server)));
}

const files = walk(ROOT);
const pages = files.filter((f) => f.endsWith(".html"));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const pathOf = (f) => BASE + f.replace(/(^|\/)index\.html$/, "$1");
const unescape = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const idsOf = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

function checkLinks() {
  const window = {};
  new Function("window", read("config.js"))(window);
  const config = window[journey.configName];
  const payLinks = new Set(config.checkout === "live" ? Object.entries(config).filter(([k, v]) => /livePaymentLink$/i.test(k) && v).map(([, v]) => v) : []);
  const linked = new Set();
  let count = 0;
  const check = (from, raw, baseUrl) => {
    const href = unescape(raw);
    if (/^(mailto|tel|data):/.test(href)) return;
    const u = new URL(href, baseUrl);
    if (u.hostname === "buy.stripe.com") {
      if (!payLinks.has(u.origin + u.pathname)) bad(`${from}: pay link ${u.origin}${u.pathname} is not the live link in config.js`);
      return;
    }
    if (u.origin !== journey.origin) return;
    count++;
    const r = resolve(u.pathname);
    if (r.status !== 200) { bad(`${from}: ${href} answers ${r.status}`); return; }
    const target = path.relative(ROOT, r.file);
    if (target !== from) linked.add(target);
    const id = decodeURIComponent(u.hash.slice(1));
    if (id && target.endsWith(".html") && !idsOf(read(target)).includes(id)) bad(`${from}: ${href} points at a missing section`);
  };
  const open = new Set();
  for (const f of pages) {
    const html = read(f), url = journey.origin + pathOf(f);
    for (const m of html.replace(/<link rel="canonical"[^>]*>/, "").matchAll(/\s(?:href|src|action)="([^"]*)"/g)) check(f, m[1], url);
    const ids = idsOf(html);
    ids.filter((x, i) => ids.indexOf(x) !== i).forEach((x) => bad(`${f}: id "${x}" is used twice`));
    for (const [what, re] of [["title", /<title>[^<]+<\/title>/g], ["h1", /<h1[\s>]/g], ["main", /<main[\s>]/g]])
      if ((html.match(re) || []).length !== 1) bad(`${f}: needs exactly one ${what}`);
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { JSON.parse(m[1]); } catch { bad(`${f}: structured data is not valid JSON`); }
    if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
    open.add(url);
    if (!html.includes(`<link rel="canonical" href="${url}">`)) bad(`${f}: canonical is missing or is not ${url}`);
  }
  const mapped = new Set([...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
  for (const u of mapped) if (!open.has(u)) bad(`sitemap.xml: ${u} is not an indexable page here`);
  for (const u of open) if (!mapped.has(u)) bad(`sitemap.xml: ${u} is missing`);
  for (const f of files.filter((x) => /^(llms\.txt|feed\.xml)$/.test(x)))
    for (const m of read(f).matchAll(new RegExp(journey.origin.replace(/\./g, "\\.") + "[^\\s)<\"]*", "g"))) check(f, m[0], journey.origin);
  for (const f of pages) if (!linked.has(f) && open.has(journey.origin + pathOf(f))) bad(`${f}: no other page links to it`);
  console.log(`links: ${pages.length} pages, ${count} internal links, ${mapped.size} sitemap addresses, checkout "${config.checkout}"`);
}

async function checkBrowser() {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch { bad("playwright is not installed here, so the browser half did not run"); return; }
  const browser = await chromium.launch();
  const shots = arg("shots");
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const withHeaders of [false, true]) {
    const server = await serve(withHeaders, 0);
    const origin = `http://127.0.0.1:${server.address().port}`;
    for (const [size, width, height] of [["phone", 390, 844], ["desktop", 1280, 900]]) {
      const name = `${size}, _headers ${withHeaders ? "on" : "off"}`;
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: withHeaders ? "dark" : "light" });
      await context.route("**/*", (route) => {
        if (route.request().url().startsWith(origin + "/")) return route.continue();
        bad(`${name}: the site asked for ${route.request().url()}`);
        return route.abort();
      });
      const page = await context.newPage();
      let at = "", expect404 = false;
      page.on("pageerror", (e) => bad(`${name}, ${at}: ${e.message}`));
      page.on("console", (m) => { if (m.type() === "error" && !(expect404 && /404/.test(m.text()))) bad(`${name}, ${at}: console error: ${m.text()}`); });
      for (const f of pages) {
        at = f;
        const res = await page.goto(origin + pathOf(f));
        if (res.status() !== 200) bad(`${name}, ${f}: answered ${res.status()}`);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) bad(`${name}, ${f}: scrolls sideways by ${over}px`);
        if (!(await page.locator("h1").isVisible())) bad(`${name}, ${f}: the h1 is not visible`);
        for (const sel of ["[data-checkout-test]", "[data-checkout-off]", "[data-launch]"])
          for (const el of await page.locator(sel).all()) if (await el.isVisible()) bad(`${name}, ${f}: ${sel} copy is showing`);
      }
      at = "missing page"; expect404 = true;
      const gone = await page.goto(origin + BASE + "no-such-page/");
      if (gone.status() !== 404 || !/not here/i.test(await page.locator("h1").innerText())) bad(`${name}: a missing page does not show 404.html`);
      expect404 = false; at = "journey";
      const expect = (ok, text) => { if (!ok) bad(`${name}, journey: ${text}`); };
      const shot = async (label) => { if (shots) await page.screenshot({ path: path.join(shots, `${size}-${withHeaders ? "dark" : "light"}-${label}.png`), fullPage: true }); };
      page.setDefaultTimeout(5000);
      try { await journey.walk({ page, home: origin + BASE, expect, shot }); } catch (e) { bad(`${name}, journey stopped: ${e.message.split("\n")[0]}`); }
      await context.close();
      console.log(`browser: ${name}: ${pages.length} pages and the journey`);
    }
    await new Promise((ok) => server.close(ok));
  }
  await browser.close();
}

(async () => {
  if (has("serve")) {
    const server = await serve(arg("headers") === "on", Number(arg("port") || 8123));
    console.log(`http://127.0.0.1:${server.address().port}${BASE} (_headers ${arg("headers") === "on" ? "on" : "off"}), Ctrl+C to stop`);
    return;
  }
  checkLinks();
  if (!has("links")) await checkBrowser();
  for (const p of problems) console.log(`FAIL ${p}`);
  console.log(problems.size ? `${problems.size} problems` : "PASS");
  process.exitCode = problems.size ? 1 : 0;
})();
