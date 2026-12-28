// The buy link names the page it is on (hq#2779). Run: node --test tests/hq-2779-buy-link-page.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const SOURCE = fs.readFileSync(path.join(ROOT, "checkout.js"), "utf8");
const { decide, apply, pageName } = require("../checkout.js");

const REPO = "app-review-rescue-site";
const HOST = "mpacarroll.github.io";
const PREVIEW = "my-branch.example.pages.dev";
const TEST = "https://buy.stripe.com/test_abc123";
const LIVE = "https://buy.stripe.com/abc123";
const CONFIG = { checkout: "live", testPaymentLink: TEST, livePaymentLink: LIVE };

function element(attrs) {
  return {
    hidden: false,
    attrs: Object.assign({}, attrs),
    getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; },
    setAttribute(n, v) { this.attrs[n] = v; }
  };
}

function makeBox(plan) {
  const parts = {
    "[data-checkout-off]": element(),
    "[data-checkout-on]": element(),
    "[data-checkout-test]": element(),
    "[data-buy]": element({ href: LIVE })
  };
  const box = element({ "data-checkout": plan || "" });
  box.querySelector = (q) => parts[q] || null;
  box.parts = parts;
  box.href = () => parts["[data-buy]"].attrs.href;
  return box;
}

function makeDoc(boxes) {
  return { readyState: "complete", querySelectorAll: (q) => (q === "[data-checkout]" ? boxes : []) };
}

// Runs the shipped file the way a page does. Reading anything about the visitor throws.
function open(config, hostname, pathname, plan) {
  const boxes = [makeBox(plan), makeBox(plan)];
  const doc = makeDoc(boxes);
  const never = (object, name) => Object.defineProperty(object, name, { get() { throw new Error("read " + name); } });
  const location = { hostname, pathname };
  ["search", "hash", "href"].forEach((n) => never(location, n));
  ["referrer", "cookie", "URL"].forEach((n) => never(doc, n));
  const window = { document: doc, location, ARR_CONFIG: config };
  ["localStorage", "sessionStorage", "navigator", "history"].forEach((n) => never(window, n));
  vm.runInNewContext(SOURCE, { window });
  assert.strictEqual(boxes[0].href(), boxes[1].href(), "every box on the page has the same link");
  return boxes[0];
}

function htmlPages(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlPages(full);
    return entry.name.endsWith(".html") ? [path.relative(ROOT, full).split(path.sep).join("/")] : [];
  });
}

test("the page name comes from the path", () => {
  const cases = {
    ["/" + REPO + "/"]: "home",
    ["/" + REPO]: "home",
    ["/" + REPO + "/index.html"]: "home",
    "/": "home",
    ["/" + REPO + "/guides/guideline-4-3a-spam/"]: "guides-guideline-4-3a-spam",
    ["/" + REPO + "/guides/guideline-4-3a-spam"]: "guides-guideline-4-3a-spam",
    ["/" + REPO + "/guides/guideline-4-3a-spam/index.html"]: "guides-guideline-4-3a-spam",
    "/guides/guideline-4-3a-spam/": "guides-guideline-4-3a-spam",
    ["/" + REPO + "//guides/guideline-4-3a-spam//"]: "guides-guideline-4-3a-spam"
  };
  for (const [from, to] of Object.entries(cases)) assert.strictEqual(pageName(from), to, from);
});

test("a path Stripe would not accept gives no name", () => {
  const bad = [undefined, null, "", 7, "guides/", "/a b/", "/a%20b/", "/a.b/", "/caf\u00e9/", "/a&b=c/", "/a?b/", "/a#b/", "/<b>/", "/a\n/"];
  for (const value of bad) assert.strictEqual(pageName(value), "", String(value));
  assert.strictEqual(pageName("/" + "a".repeat(200) + "/").length, 200);
  assert.strictEqual(pageName("/" + "a".repeat(201) + "/"), "");
});

test("live mode opens the live link with the page name", () => {
  const box = open(CONFIG, HOST, "/" + REPO + "/guides/guideline-4-3a-spam/");
  assert.strictEqual(box.href(), LIVE + "?client_reference_id=guides-guideline-4-3a-spam");
  assert.strictEqual(box.parts["[data-checkout-on]"].hidden, false);
  assert.strictEqual(box.parts["[data-checkout-off]"].hidden, true);
  assert.strictEqual(box.parts["[data-checkout-test]"].hidden, true);
  assert.strictEqual(open(CONFIG, HOST, "/" + REPO + "/").href(), LIVE + "?client_reference_id=home");
});

test("test mode opens the test link with the page name, by config or on a preview", () => {
  for (const [checkout, host] of [["test", HOST], ["off", PREVIEW]]) {
    const box = open(Object.assign({}, CONFIG, { checkout }), host, "/" + REPO + "/guides/guideline-4-3a-spam/");
    assert.strictEqual(box.href(), TEST + "?client_reference_id=guides-guideline-4-3a-spam");
    assert.strictEqual(box.parts["[data-checkout-test]"].hidden, false);
  }
});

test("off mode closes the box and leaves the link alone", () => {
  const box = open(Object.assign({}, CONFIG, { checkout: "off" }), HOST, "/" + REPO + "/guides/guideline-4-3a-spam/");
  assert.strictEqual(box.href(), LIVE);
  assert.strictEqual(box.parts["[data-checkout-on]"].hidden, true);
  assert.strictEqual(box.parts["[data-checkout-off]"].hidden, false);
});

test("a bad path falls back to the plain link and the box still opens", () => {
  const box = open(CONFIG, HOST, "/" + REPO + "/a%20b/");
  assert.strictEqual(box.href(), LIVE);
  assert.strictEqual(box.parts["[data-checkout-on]"].hidden, false);
});

test("a configured link is still checked before anything is added", () => {
  const wrong = [LIVE + "?client_reference_id=x", LIVE + "?a=b", TEST, "https://example.com/abc", ""];
  for (const livePaymentLink of wrong) {
    const config = Object.assign({}, CONFIG, { livePaymentLink });
    assert.strictEqual(decide(config, HOST).state, "off", livePaymentLink);
    assert.strictEqual(open(config, HOST, "/" + REPO + "/").parts["[data-checkout-on]"].hidden, true);
  }
});

test("decide still returns the plain link, for the export that writes it into the pages", () => {
  assert.deepStrictEqual(decide(CONFIG, HOST), { state: "live", href: LIVE });
});

test("apply without a path works as it did before", () => {
  const box = makeBox();
  apply(makeDoc([box]), decide(CONFIG, HOST));
  assert.strictEqual(box.href(), LIVE);
});

test("every page with a buy box has its own name, and its written link stays plain", () => {
  const seen = new Map();
  for (const file of htmlPages(ROOT)) {
    const html = fs.readFileSync(path.join(ROOT, file), "utf8");
    if (!/<a\b[^>]*\sdata-buy\b/.test(html)) continue;
    const name = pageName("/" + REPO + "/" + file);
    assert.notStrictEqual(name, "", file);
    assert.ok(!seen.has(name), file + " and " + seen.get(name) + " share " + name);
    seen.set(name, file);
    assert.ok(!html.includes("client_reference_id"), file);
    for (const tag of html.match(/<a\b[^>]*\sdata-buy\b[^>]*>/g)) {
      assert.match(tag, /href="https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+"/, file);
    }
  }
  assert.ok(seen.size > 1);
});
