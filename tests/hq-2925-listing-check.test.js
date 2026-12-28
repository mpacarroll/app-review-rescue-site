// Run with: node --test tests/hq-2925-listing-check.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../tools/listing-check/check.js");

const read = (x) => C.check({ name: x.n, subtitle: x.s, promo: x.p, keywords: x.k, description: x.d, whatsnew: x.w });
const ids = (field, text, category) => C.check({ [field]: text }, category).findings.map((f) => f.id);
const has = (field, text, id) => assert.ok(ids(field, text).includes(id), `${field}: "${text}" should give ${id}`);
const none = (field, text) => assert.deepEqual(ids(field, text), [], `${field}: "${text}" should be quiet`);

for (const file of ["hq-2925-listings-1.js", "hq-2925-listings-2.js"]) {
  for (const x of require(`./${file}`)) {
    test(`${file} ${x.id}`, () => assert.deepEqual([...new Set(read(x).findings.map((f) => f.id))].sort(), [...x.expect].sort()));
  }
}

test("counts accents, emoji and Chinese text", () => {
  assert.deepEqual(C.count("caf\u00e9"), { characters: 4, bytes: 5, units: 4 });
  assert.deepEqual(C.count("cafe\u0301"), { characters: 4, bytes: 6, units: 5 });
  assert.deepEqual(C.count("\u5929\u6c14"), { characters: 2, bytes: 6, units: 2 });
  assert.deepEqual(C.count("\u{1F468}\u200d\u{1F469}\u200d\u{1F467}"), { characters: 1, bytes: 18, units: 8 });
  assert.equal(C.count("").characters, 0);
});

test("limits hold at the edge and mark the part past it", () => {
  for (const f of C.FIELDS) {
    // Separate short words, so no other rule speaks.
    const at = "z".repeat(f.limit);
    none(f.id, at);
    const over = C.check({ [f.id]: at + "yy" }).findings.find((x) => x.id === "limit");
    assert.equal(over.level, "rule");
    assert.equal(over.hits[0].text, "yy", f.id);
  }
  none("keywords", "\u5929".repeat(33));
  const cn = C.check({ keywords: "\u5929".repeat(34) }).findings[0];
  assert.equal(cn.hits[0].text, "\u5929");
  assert.match(cn.why, /102 bytes, 2 over .* only 34 characters/);
  const emoji = C.check({ name: "Tea Time " + "\u2615\u{1F375}".repeat(9) }).findings[0];
  assert.equal(emoji.level, "advice");
  has("name", "Q", "limit");
});

test("words with two meanings stay quiet", () => {
  ["Find the best beaches", "Your best friend for sleep", "Personal best tracker", "Ad-free radio", "Ad free white noise", "Freelance invoices", "Free up space fast", "Free throws tracker", "Free parking near you", "Garage sale finder", "Volume #1 of the saga", "Test your memory", "Chapter #1"].forEach((t) => none("subtitle", t));
  ["Androids dream of electric sheep. A robot story.", "Runs on Windows PC too.", "Windows, phones and keys.", "A trial of the plan is free for 7 days.", "See beta decay in slow motion.", "We have early access to concert tickets.", "if a < b and c > d", "I <3 tea", "Tap [Start] to begin.", "Our app is no longer in beta.", "Your number one fan is your dog.", "Print a TODO list", "Save $500 this year. Start today.", "The most popular recipes this week."].forEach((t) => none("description", t));
  ["apple,banana,orange", "to do list,habit", "c++,python", "gluten free,vegan", "new,news", "glass,mass", "\u5929\u6c14,\u65e5\u5386"].forEach((t) => none("keywords", t));
  ["Free Spirit Yoga", "Greek: Alpha Beta", "Demolition Derby", "Android Uprising: Robot War", "No. 1 Ladies Book Club", "Planner for iPhone"].forEach((t) => none("name", t));
});

test("the same words are caught when they mean the other thing", () => {
  has("subtitle", "Free photo editor", "price");
  has("subtitle", "Learn Spanish for free", "price");
  has("subtitle", "World's best sudoku", "claim");
  has("description", "A robot game. Now on Android!", "platform");
  has("description", "The app is in beta", "beta");
  has("description", "Visit https://example.com/terms", "placeholder");
  has("description", "Premium costs $4.99 a month.", "descprice");
  has("keywords", "photo,instagram", "othername");
  has("keywords", "iphone,widget", "applename");
  has("keywords", "box,boxes", "waste");
  has("keywords", "tv,remote", "short");
  assert.deepEqual(ids("keywords", "health,yoga", "Health & Fitness"), ["waste"]);
});

test("hits point at the exact words", () => {
  const input = { name: "Zap \u2014 Free Notes", keywords: "notes, memo, memos", description: "\u201cHi\u201d\r\nAlso on Android." };
  const r = C.check(input);
  for (const f of r.findings) for (const h of f.hits) assert.equal(r.text[h.field].slice(h.start, h.end), h.text);
  const words = r.findings.flatMap((f) => f.hits.map((h) => h.text));
  for (const w of ["Free", "Android", "notes", "memos"]) assert.ok(words.includes(w), w);
  for (const f of C.FIELDS) {
    const parts = C.pieces(r.text[f.id], f.id, r.findings);
    if (parts.length) assert.equal(parts.map((p) => p.text).join(""), r.text[f.id]);
  }
});

test("hostile and huge input finishes quickly", () => {
  const nasty = ["<script>alert(1)</script>", "\ud800\udfff\ud800", "\u202eabc\u0000", "a".repeat(200000), "a-".repeat(50000), "best ".repeat(20000), "a.".repeat(50000), "[your ".repeat(9000), "$1".repeat(30000), ",".repeat(60000), "www.".repeat(20000), "{{".repeat(20000), " ".repeat(100000), "<a ".repeat(20000), "#1 a ".repeat(9000)];
  for (const text of nasty) {
    const at = Date.now();
    const r = C.check(Object.fromEntries(C.FIELDS.map((f) => [f.id, text])));
    C.FIELDS.forEach((f) => C.pieces(r.text[f.id], f.id, r.findings));
    assert.ok(Date.now() - at < 3000, `${JSON.stringify(text.slice(0, 12))} took ${Date.now() - at} ms`);
  }
  assert.equal(C.check({}).empty, true);
});

test("the page has every field, its counter and Apple's sources", () => {
  const html = fs.readFileSync(path.join(__dirname, "../tools/listing-check/index.html"), "utf8");
  for (const f of C.FIELDS) assert.ok(html.includes(`id="lc-${f.id}"`) && html.includes(`id="lc-${f.id}-count"`), f.id);
  for (const [, url] of Object.values(C.SOURCES)) assert.ok(html.includes(url.split("#")[0]), url);
  assert.ok(!/ style=|<script>|onclick=/.test(html));
});
