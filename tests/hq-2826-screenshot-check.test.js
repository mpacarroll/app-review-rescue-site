// Screenshot checker tests (hq#2826). Run: node --test tests/hq-2826-screenshot-check.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const DIR = path.join(__dirname, "..", "tools", "screenshot-check");
const sizes = require(path.join(DIR, "sizes.js"));
const { readImage } = require(path.join(DIR, "read-image.js"));
const C = require(path.join(DIR, "check.js"));
const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");

function chunk(kind, body) {
  const name = Buffer.concat([Buffer.from(kind), body]);
  const out = Buffer.alloc(8);
  out.writeUInt32BE(body.length, 0);
  out.writeUInt32BE(zlib.crc32(name), 4);
  return Buffer.concat([out.subarray(0, 4), name, out.subarray(4)]);
}
function png(w, h, { color = 2, depth = 8, extra = [] } = {}) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = depth;
  head[9] = color;
  const bits = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color] * depth;
  const raw = Buffer.alloc((Math.ceil((w * bits) / 8) + 1) * h);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), ...extra,
    chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
function exif(value, little) {
  const t = Buffer.alloc(26);
  t.write(little ? "II" : "MM", 0);
  const u16 = (v, at) => (little ? t.writeUInt16LE(v, at) : t.writeUInt16BE(v, at));
  const u32 = (v, at) => (little ? t.writeUInt32LE(v, at) : t.writeUInt32BE(v, at));
  u16(42, 2); u32(8, 4); u16(1, 8); u16(0x0112, 10); u16(3, 12); u32(1, 14); u16(value, 18);
  return t;
}
function segment(marker, body) {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}
// Enough of a JPEG for the header reader. It is not a picture.
function jpeg(w, h, { parts = 3, sof = 0xc0, app = [], end = true } = {}) {
  const f = Buffer.alloc(6 + parts * 3);
  f[0] = 8; f.writeUInt16BE(h, 1); f.writeUInt16BE(w, 3); f[5] = parts;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...app, segment(0xc4, Buffer.alloc(20)), segment(sof, f),
    segment(0xda, Buffer.alloc(10)), Buffer.from([1, 2, 0xff, 0, 0xff, 0xd0, 3]), Buffer.from(end ? [0xff, 0xd9] : [])]);
}
function run(bytes, name = "a.png", transparent = null, size) {
  return C.checkFile({ name, bytes: size || bytes.length }, readImage(bytes), transparent);
}
const ids = (list) => list.map((s) => s.id);

test("reads PNG size, color and alpha from the bytes", () => {
  let i = readImage(png(1206, 2622));
  assert.deepEqual([i.ok, i.width, i.height, i.alpha, i.rgb24, i.damaged], [true, 1206, 2622, false, true, false]);
  i = readImage(png(10, 20, { color: 6 }));
  assert.equal(i.alpha, true);
  assert.equal(readImage(png(10, 20, { color: 4 })).alpha, true);
  i = readImage(png(10, 20, { extra: [chunk("tRNS", Buffer.alloc(6))] }));
  assert.deepEqual([i.alpha, i.alphaChannel, i.trns], [true, false, true]);
  assert.equal(readImage(png(10, 20, { extra: [chunk("eXIf", exif(6, false))] })).orientation, 6);
});

test("reads JPEG size, stored way up, whatever the rotation tag says", () => {
  for (const little of [true, false]) {
    const app = [segment(0xe1, Buffer.concat([Buffer.from("Exif\0\0"), exif(6, little)]))];
    const i = readImage(jpeg(2622, 1206, { app }));
    assert.deepEqual([i.ok, i.width, i.height, i.orientation, i.damaged], [true, 2622, 1206, 6, false]);
  }
  assert.equal(readImage(jpeg(100, 200, { sof: 0xc2 })).height, 200);
  assert.equal(readImage(jpeg(100, 200, { parts: 4 })).fourChannels, true);
  // A thumbnail inside an APP segment has its own size header and must not count.
  const app = [segment(0xe2, jpeg(16, 16))];
  assert.equal(readImage(jpeg(100, 200, { app })).width, 100);
});

test("every cut of a file is reported and never throws", () => {
  for (const whole of [png(60, 40), jpeg(60, 40)]) {
    for (let n = 0; n < whole.length; n++) {
      const i = readImage(whole.subarray(0, n));
      assert.ok(!i.ok || i.damaged, "cut at " + n);
      assert.ok(C.checkFile({ name: "x.png", bytes: n }, i, null).problem);
    }
  }
  const flipped = png(60, 40);
  flipped[18] ^= 1;
  assert.match(readImage(flipped).problem, /damaged/);
  const body = png(60, 40);
  body[45] ^= 1;
  assert.equal(readImage(body).damaged, true);
});

test("random bytes never throw", () => {
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255;
  for (let k = 0; k < 3000; k++) {
    const b = Uint8Array.from({ length: 80 }, next);
    if (k % 3 === 1) b.set([0xff, 0xd8, 0xff]);
    if (k % 3 === 2) b.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    readImage(b);
  }
});

test("a renamed file is named for what it is", () => {
  const webp = Buffer.from("RIFF\0\0\0\0WEBPVP8 ");
  assert.match(run(webp, "home.png").problem, /WebP file inside/);
  assert.match(run(Buffer.from("\0\0\0\x18ftypheic\0\0\0\0", "latin1"), "home.jpg").problem, /HEIC/);
  assert.match(run(Buffer.from("hello there"), "home.png").problem, /not a PNG or JPEG/);
  assert.match(run(Buffer.alloc(0)).problem, /empty/);
  const r = run(jpeg(1206, 2622), "home.png");
  assert.equal(r.apple.state, "ok");
  assert.match(r.notes.join(), /JPEG inside but its name ends in \.png.*end in \.jpg/);
  assert.deepEqual(run(jpeg(1206, 2622), "home.JPEG").notes, []);
});

test("every published App Store size fits its own set", () => {
  for (const set of sizes.APPLE) {
    for (const [w, h] of set.sizes) {
      assert.ok(ids(C.appleSets(w, h)).includes(set.id), set.id + w);
      assert.ok(!ids(C.appleSets(w + 1, h)).includes(set.id));
    }
  }
  assert.deepEqual(ids(C.appleSets(2048, 2732)), ["ipad-13", "ipad-129"]);
  assert.deepEqual(ids(C.appleSets(800, 1280)), []);
});

test("Google Play shapes and limits", () => {
  const p = (w, h) => ids(C.playSlots(w, h));
  assert.deepEqual(p(1080, 2400), ["phone", "tablet"]);
  assert.deepEqual(p(1000, 2300), ["phone"]);
  assert.deepEqual(p(1000, 2301), []);
  assert.deepEqual(p(319, 640), []);
  assert.deepEqual(p(320, 640), ["phone"]);
  assert.deepEqual(p(2106, 2106), ["phone", "foldable", "tablet", "wear"]);
  assert.deepEqual(p(2688, 2016), ["phone", "foldable", "tablet"]);
  assert.ok(p(1260, 2016).includes("foldable"));
  assert.ok(!p(1053, 1872).includes("foldable"));
  assert.ok(p(1920, 1080).includes("desktop"));
  assert.ok(!p(1366, 768).includes("desktop"));
  assert.deepEqual(p(7680, 4320), ["desktop"]);
});

test("says when resizing is enough and when the shape is wrong", () => {
  let a = C.appleAdvice(2160, 3840);
  assert.equal(a.scaleOnly, true);
  assert.deepEqual([a.width, a.height], [1242, 2208]);
  a = C.appleAdvice(603, 1311);
  assert.deepEqual([a.scaleOnly, a.width, a.height], [true, 1206, 2622]);
  assert.match(a.text, /larger/);
  a = C.appleAdvice(1080, 2400);
  assert.equal(a.scaleOnly, false);
  assert.deepEqual([a.width, a.height], [1080, 2340]);
  assert.match(a.text, /lose 60 px of height.*not one Apple requires.*1206 x 2622/);
  assert.match(C.appleAdvice(2400, 1080).text, /2622 x 1206/);
  assert.doesNotMatch(C.appleAdvice(603, 1311).text, /not one Apple requires/);
  assert.match(C.appleAdvice(5000, 1000).text, /Capture it again on that device/);
  assert.match(C.playAdvice(1000, 2400).text, /2\.40 times.*2,300 px or less/);
  const p = C.playAdvice(5000, 4000);
  assert.equal(p.scaleOnly, true);
  assert.match(p.text, /3840 x 3072/);
  assert.match(C.playAdvice(200, 300).text, /under 320 px/);
});

test("what the advice says to do then passes", () => {
  for (let w = 100; w < 9000; w += 397) {
    for (let h = 100; h < 9000; h += 313) {
      const n = C.nearestApple(w, h);
      assert.ok(C.appleSets(n.width, n.height).length);
      if (C.playSlots(w, h).length) continue;
      const t = C.playAdvice(w, h).text;
      let m = /Resize it to (\d+) x (\d+)/.exec(t);
      if (m) assert.ok(C.playSlots(+m[1], +m[2]).length, w + "x" + h + " " + t);
      m = /long side to ([\d,]+) px/.exec(t);
      if (m) {
        const l = +m[1].replace(",", "");
        assert.ok(C.playSlots(...(w > h ? [l, h] : [w, l])).length, w + "x" + h + " " + t);
      }
    }
  }
});

test("transparency, file size and bit depth", () => {
  const rgba = png(1206, 2622, { color: 6 });
  assert.match(run(rgba, "a.png", true).apple.fixes[0], /see-through/);
  assert.match(run(rgba, "a.png", false).apple.fixes[0], /no pixel uses it/);
  assert.equal(run(rgba, "a.png", false).play.state, "fix");
  assert.match(run(rgba, "a.png", null).apple.fixes[0], /It has an alpha channel\. Save/);
  const big = run(png(1206, 2622), "a.png", null, 8 * 1024 * 1024 + 1);
  assert.deepEqual([big.apple.state, big.play.state], ["ok", "fix"]);
  assert.match(run(png(1206, 2622, { color: 0 })).play.notes[0], /8-bit grayscale/);
});

test("summaries count ready files and name what is missing", () => {
  const f = (w, h, o, t) => run(png(w, h, o), "a.png", t);
  const states = (s) => s.needs.map((n) => n.state);
  assert.deepEqual(states(C.appleSummary([])), ["missing", "missing", "info"]);
  assert.equal(C.appleSummary([f(1206, 2622)]).needs[0].state, "warn");
  assert.equal(C.appleSummary([f(1320, 2868)]).needs[0].state, "warn");
  assert.equal(C.appleSummary([f(1320, 2868), f(1179, 2556)]).needs[0].state, "ok");
  const withFix = C.appleSummary([f(1206, 2622, { color: 6 }, false)]);
  assert.equal(withFix.needs[0].state, "missing");
  assert.deepEqual([withFix.rows[0].ready, withFix.rows[0].fix], [0, 1]);
  assert.match(C.appleSummary(Array(11).fill(f(1206, 2622))).needs.map((n) => n.text).join(), /11 files\. Apple takes up to 10/);
  assert.match(C.appleSummary([f(422, 514), f(416, 496)]).needs.map((n) => n.text).join(), /422 x 514 and 416 x 496/);
  assert.match(C.playSummary([f(1080, 1920)]).needs[0].text, /1 file fits/);
  const fold = C.playSummary([f(2106, 2106), f(2688, 2016), f(1260, 2016)]);
  assert.deepEqual(states(fold), ["ok", "ok"]);
  assert.match(C.playSummary([f(2106, 2106)]).needs[1].text, /4:3, 10:16/);
  assert.equal(C.playSummary([run(Buffer.from("x"))]).rows.length, 0);
});

test("the table on the page matches the rules", () => {
  for (const set of sizes.APPLE) {
    const row = new RegExp('<tr data-set="' + set.id + '">.*?</tr>').exec(html)[0];
    assert.ok(row.includes(set.name.replace(/"/g, "&quot;")));
    assert.deepEqual(row.match(/\d{3,4} x \d{3,4}/g), set.sizes.map((s) => s.join(" x ")));
  }
  assert.equal(html.match(/data-set=/g).length, sizes.APPLE.length);
});

test("page rules: no inline code, plain punctuation, no network calls", () => {
  assert.ok(!/<script(?![^>]*src=)/.test(html) && !/<style|\sstyle=|\son[a-z]+=/.test(html));
  for (const f of fs.readdirSync(DIR)) {
    const t = fs.readFileSync(path.join(DIR, f), "utf8");
    assert.ok(!/[\u2013\u2014\u2018\u2019\u201c\u201d]/.test(t), f);
    if (f.endsWith(".js")) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|WebSocket/.test(t), f);
  }
});
