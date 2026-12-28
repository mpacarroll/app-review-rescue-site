// Checks for the three landing pages in /for/ (hq#2784).
// Run: node --test tests/hq-2784-landing-pages.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const BASE = "/app-review-rescue-site/";
const SITE = "https://mpacarroll.github.io" + BASE;
const SLUGS = ["agencies", "ai-built-apps", "launch-dates"];
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const pages = SLUGS.map((slug) => ({ slug, html: read("for/" + slug + "/index.html") }));
const reference = read("help/fix-it-yourself-or-get-a-report/index.html");
const between = (html, start, end) => {
  const from = html.indexOf(start);
  assert.notEqual(from, -1, "missing " + start);
  return html.slice(from, html.indexOf(end, from));
};
const words = (html) => between(html, "<main", "</main>").replace(/<[^>]+>/g, " ");

for (const { slug, html } of pages) {
  test(slug + ": the buy box and footer match the existing help page", () => {
    // hq#2773 adds this line to the older pages. Allow either order of merging.
    const accept = /\n *<p class="small">By paying, you accept the <a [^>]*>terms and refund policy<\/a>\.<\/p>/;
    const box = (h) => between(h, '<div class="price-card" data-checkout>', "</div>").replace(accept, "");
    assert.equal(box(html), box(reference));
    const footer = (h) => between(h, "<footer", "</footer>");
    assert.equal(footer(html), footer(reference));
  });

  test(slug + ": checkout.js controls every buy link", () => {
    const { decide, apply } = require("../checkout.js");
    assert.ok(html.indexOf("config.js") < html.indexOf("checkout.js"));
    const buys = html.match(/<a [^>]*data-buy[^>]*>/g) || [];
    const boxes = html.match(/data-checkout>/g) || [];
    assert.equal(buys.length, 2);
    assert.equal(boxes.length, buys.length);
    assert.equal((html.match(/<span data-checkout-on><a class="button" data-buy /g) || []).length, 2);
    assert.equal(typeof decide, "function");
    assert.equal(typeof apply, "function");
  });

  test(slug + ": every internal link and anchor exists", () => {
    for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https:|mailto:)/.test(href)) continue;
      const [url, hash] = href.split("#");
      let target = html;
      if (url) {
        assert.ok(url.startsWith(BASE), href);
        let file = url.slice(BASE.length);
        if (file === "" || file.endsWith("/")) file += "index.html";
        assert.ok(fs.existsSync(path.join(ROOT, file)), href);
        target = read(file);
      }
      if (hash) assert.ok(target.includes('id="' + hash + '"'), href);
    }
  });

  test(slug + ": head tags name this page", () => {
    assert.ok(html.includes('<link rel="canonical" href="' + SITE + "for/" + slug + '/">'));
    assert.ok(html.includes('<meta property="og:url" content="' + SITE + "for/" + slug + '/">'));
    assert.equal((html.match(/<h1/g) || []).length, 1);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, "duplicate id");
  });

  test(slug + ": nothing the content security policy would block", () => {
    assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*src="\/app-review-rescue-site\/)/);
  });

  test(slug + ": house style, the offer and who should not buy", () => {
    const text = words(html);
    assert.doesNotMatch(text, /[\u2013\u2014\u2018\u2019\u201c\u201d!]/);
    assert.deepEqual([...new Set(text.match(/\$\d[\d,.]*\d/g))], ["$399"]);
    assert.match(text, /two business days/);
    assert.match(text, /cannot guarantee approval/);
    assert.match(text, /Do not buy this if/);
    assert.match(text, /December 28, 2026/);
  });
}

test("the pages are not copies of each other", () => {
  // Share of five-word runs, outside the shared buy box, found in the other page too.
  const runs = (html) => {
    const own = html.replace(between(html, '<div class="price-card"', "</div>"), "");
    const list = words(own).toLowerCase().match(/[a-z0-9$']+/g);
    return new Set(list.map((_, i) => list.slice(i, i + 5).join(" ")));
  };
  for (const a of pages) for (const b of pages) {
    if (a === b) continue;
    const mine = runs(a.html), theirs = runs(b.html);
    const shared = [...mine].filter((r) => theirs.has(r)).length / mine.size;
    assert.ok(shared < 0.12, a.slug + " repeats " + Math.round(shared * 100) + "% of " + b.slug);
  }
});
