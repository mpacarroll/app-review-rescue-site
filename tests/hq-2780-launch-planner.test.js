// node --test tests/hq-2780-launch-planner.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const file = path.join(__dirname, "../tools/launch-planner/plan.js");
const P = require(file);
const html = fs.readFileSync(path.join(__dirname, "../tools/launch-planner/index.html"), "utf8");

const d = P.parse;
const opt = (o = {}) => ({ store: "apple", method: "manual", weekends: false, report: false, ...P.DEFAULTS[o.store || "apple"], ...o });
const isoAll = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v === null ? null : P.iso(v)]));

test("works backward from a launch with the starting numbers", () => {
  assert.deepEqual(isoAll(P.dates(d("2027-03-16"), opt())), {
    ready: "2027-03-03", first: "2027-03-05", heard: "2027-03-09", report: null,
    last: "2027-03-12", release: "2027-03-15", full: null, launch: "2027-03-16"
  });
});

test("the worked example on the page matches the logic", () => {
  const rows = [...html.matchAll(/<tr><td>([^<]+)<\/td>/g)].map((m) => m[1]);
  const r = P.plan(d("2027-03-16"), opt(), d("2026-12-28"));
  assert.deepEqual(rows, r.steps.map((s) => P.show(s.date)));
});

test("the page's starting numbers are the App Store defaults", () => {
  for (const [key, value] of Object.entries(P.DEFAULTS.apple)) {
    assert.match(html, new RegExp(`id="${key}"[^>]* min="${P.LIMITS[key][0]}" max="${P.LIMITS[key][1]}"[^>]* value="${value}"`));
  }
});

test("every launch date keeps the promised room, on workdays, in order", () => {
  for (const store of ["apple", "google"]) for (const weekends of [true, false]) for (const report of [true, false]) for (const method of ["manual", "scheduled", "phased"]) {
    const o = opt({ store, weekends, report, method });
    for (let n = d("2026-12-28"); n < d("2029-03-05"); n += 1) {
      const x = P.dates(n, o);
      assert.ok(x.ready <= x.first && x.first + o.review <= x.heard && x.heard <= x.last && x.last + o.review <= x.release && x.release + o.release <= n);
      let work = 0;
      for (let k = x.heard + 1; k <= x.last; k += 1) if (weekends || !P.isWeekend(k)) work += 1;
      assert.ok(work >= o.fix + (report ? 2 : 0), P.iso(n));
      if (!weekends) for (const k of ["ready", "first", "heard", "last"]) assert.ok(!P.isWeekend(x[k]));
    }
  }
});

test("month ends, leap days and year ends", () => {
  const o = opt({ weekends: true, fix: 0, ready: 0, review: 1, release: 1 });
  assert.equal(P.iso(P.dates(d("2028-03-01"), o).release), "2028-02-29");
  assert.equal(P.iso(P.dates(d("2027-03-01"), o).release), "2027-02-28");
  assert.equal(P.iso(P.dates(d("2027-01-01"), o).release), "2026-12-31");
  assert.equal(P.show(d("2028-02-29")), "Tuesday, February 29, 2028");
});

test("rejects dates that do not exist or are not dates", () => {
  for (const bad of ["", null, "2027-02-29", "2027-13-01", "2027-04-31", "03/16/2027", "27-03-16"]) assert.equal(P.parse(bad), null);
});

test("dates and today do not drift in any time zone", () => {
  const code = `const P=require(${JSON.stringify(file)});
    const late=new Date(2027,2,14,23,59), early=new Date(2027,2,14,0,1);
    console.log([P.iso(P.today(late)),P.iso(P.today(early)),P.show(P.parse("2027-03-14")),P.iso(P.today(new Date(2027,9,31,1,30)))].join("|"));`;
  for (const TZ of ["UTC", "America/New_York", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Europe/London", "Asia/Kolkata"]) {
    assert.equal(execFileSync(process.execPath, ["-e", code], { env: { ...process.env, TZ } }).toString().trim(),
      "2027-03-14|2027-03-14|Sunday, March 14, 2027|2027-10-31", TZ);
  }
});

test("fit changes on exactly the right day", () => {
  const fit = (now) => P.plan(d("2027-03-16"), opt(), d(now)).fit;
  assert.equal(fit("2027-03-05"), "room");
  assert.equal(fit("2027-03-06"), "single");
  assert.equal(fit("2027-03-12"), "single");
  assert.equal(fit("2027-03-13"), "none");
  assert.equal(fit("2027-03-16"), "none");
});

test("the earliest roomy date has room and the day before does not", () => {
  for (const store of ["apple", "google"]) for (let now = d("2027-01-01"); now < d("2027-02-01"); now += 1) {
    const o = opt({ store });
    const e = P.plan(now, o, now).earliest;
    assert.ok(P.dates(e, o).ready >= now && P.dates(e - 1, o).ready < now);
  }
});

test("plain errors for past, far and bad numbers", () => {
  const now = d("2026-12-28");
  const err = (l, o) => P.plan(l, opt(o), now).error;
  assert.match(err(d("2026-12-27")).text, /already passed/);
  assert.match(err(d("2036-01-01")).text, /three years/);
  assert.equal(err(null).field, "launch");
  for (const review of [0, 61, 1.5, null, NaN]) assert.equal(err(d("2027-03-16"), { review }).field, "review");
  assert.equal(P.plan(now, opt(), now).error, undefined);
});

test("the report adds two Monday to Friday days, even for a team that works weekends", () => {
  const x = P.dates(d("2027-03-16"), opt({ weekends: true, report: true }));
  assert.equal(P.iso(x.last), "2027-03-12");
  assert.equal(P.iso(x.report), "2027-03-09");
  assert.equal(P.iso(x.heard), "2027-03-05");
});

test("one review sent today is counted to a working day", () => {
  const one = (now, o) => P.iso(P.plan(d(now) + 1, opt(o), d(now)).oneReview);
  assert.equal(one("2026-12-28"), "2027-01-01");
  assert.equal(one("2026-12-30"), "2027-01-05"); // ends Saturday, released Monday
  assert.equal(one("2026-12-30", { weekends: true }), "2027-01-03");
});

test("release methods", () => {
  const monday = d("2027-03-15");
  assert.equal(P.iso(P.dates(monday, opt()).release), "2027-03-12");
  assert.equal(P.iso(P.dates(monday, opt({ method: "scheduled" })).release), "2027-03-14");
  const phased = P.plan(d("2027-03-16"), opt({ method: "phased" }), d("2027-01-01"));
  assert.equal(P.iso(phased.dates.full), "2027-03-21");
  assert.deepEqual(phased.steps.slice(-2).map((s) => s.id), ["launch", "full"]);
});

test("the holiday note shows only for App Store reviews that touch December 20 to 26", () => {
  const at = (l, store = "apple") => P.plan(d(l), opt({ store }), d("2027-06-01")).holidays;
  assert.equal(at("2027-12-24"), true);
  assert.equal(at("2027-12-24", "google"), false);
  assert.equal(at("2027-12-10"), false);
  assert.equal(at("2028-01-20"), false);
});

test("calendar file: CRLF, folding by octets, escaping, all-day dates, no past steps", () => {
  const name = "Caf\u00e9, Notes; \\ \u{1F680}".repeat(5);
  const r = P.plan(d("2027-02-28"), opt(), d("2027-02-20"));
  const past = r.steps.filter((s) => s.date < r.today).length;
  assert.ok(past > 0);
  const ics = P.calendar(r, name, new Date("2026-12-28T04:05:06.789Z"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n|\r[^\n]/.test(ics));
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(!ics.includes("\ufffd"));
  const lines = ics.replace(/\r\n /g, "").split("\r\n");
  const count = (x) => lines.filter((l) => l === x).length;
  assert.equal(count("BEGIN:VEVENT"), r.steps.length - past);
  assert.equal(count("END:VEVENT"), r.steps.length - past);
  assert.ok(lines.includes("DTSTAMP:20261228T040506Z"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20270228"));
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270301"));
  const uids = lines.filter((l) => l.startsWith("UID:"));
  assert.equal(new Set(uids).size, uids.length);
  const summary = lines.find((l) => l.startsWith("SUMMARY:")).slice(8).replace(/\\([\\;,])/g, "$1");
  assert.ok(summary.startsWith(name + ": "));
  assert.equal(P.escapeText("a\r\nb\u0007"), "a\\nb");
});

test("no em or en dashes and no exclamation points in prose", () => {
  const text = html.replace(/<!doctype html>/, "") + fs.readFileSync(file, "utf8").replace(/!==?|![a-zA-Z(\/]/g, "");
  assert.ok(!/[\u2013\u2014!]/.test(text));
});
