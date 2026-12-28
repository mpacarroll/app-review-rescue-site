// node --test tests/hq-2827-closed-test-planner.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const dir = path.join(__dirname, "../tools/closed-test-planner");
const file = path.join(dir, "plan.js");
const P = require(file);
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");

const d = P.parse;
const g = (date, joined, left = 0) => ({ date: d(date), joined, left });
const NOW = d("2027-01-10");

// The slow, obvious version: list each person who stayed, and test each day in turn.
function bruteForce(groups) {
  const people = groups.flatMap((x) => Array(x.joined - x.left).fill(x.date));
  if (people.length < 12) return null;
  for (let day = Math.min(...people); ; day += 1) {
    if (people.filter((p) => day - p >= 14).length >= 12) return day;
  }
}

test("twelve on one day: apply 14 days later, no spare", () => {
  const r = P.plan([g("2027-01-04", 12)], NOW);
  assert.equal(P.iso(r.ready), "2027-01-18");
  assert.equal(P.iso(r.answer), "2027-01-25");
  assert.equal(r.spare, 0);
  assert.equal(r.fallback, null);
  assert.equal(r.state, "running");
  assert.equal(r.left, 8);
});

test("the worked example on the page matches the logic", () => {
  const r = P.plan([g("2027-01-04", 10, 1), g("2027-01-08", 5)], NOW);
  const cells = [...html.matchAll(/<tr><td>([^<]+)<\/td>/g)].map((m) => m[1]);
  assert.deepEqual(cells, ["2027-01-04", P.iso(r.full), P.iso(r.ready), P.iso(r.answer)].map((x) => P.show(d(x))));
  assert.equal(r.total, 14);
  assert.equal(r.spare, 2);
});

test("agrees with counting person by person, and losing one past the spare gives the fallback", () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  let enough = 0, short = 0, fallbacks = 0;
  for (let i = 0; i < 5000; i += 1) {
    const groups = Array.from({ length: 1 + rnd(6) }, () => {
      const joined = 1 + rnd(9);
      return { date: NOW - 20 + rnd(41), joined, left: rnd(joined + 1) };
    });
    const before = JSON.stringify(groups);
    const r = P.plan(groups, NOW);
    assert.equal(JSON.stringify(groups), before, "input is not changed");
    const want = bruteForce(groups);
    if (want === null) { short += 1; assert.equal(r.enough, false); assert.ok(r.short > 0); continue; }
    enough += 1;
    assert.equal(r.ready, want);
    // Take people out of the groups that count now, one at a time.
    const lose = (n) => {
      const copy = groups.map((x) => ({ ...x }));
      for (const x of copy) while (n > 0 && x.date <= r.full && x.left < x.joined) { x.left += 1; n -= 1; }
      return bruteForce(copy);
    };
    assert.equal(lose(r.spare), r.ready, "the spare can leave");
    assert.equal(lose(r.spare + 1), r.fallback, "one more cannot");
    if (r.fallback !== null) fallbacks += 1;
  }
  assert.ok(enough > 500 && short > 500 && fallbacks > 100, `${enough} ${short} ${fallbacks}`);
});

test("too few testers: says how many, and the date if they opt in today", () => {
  const r = P.plan([g("2027-01-04", 11, 2)], NOW);
  assert.deepEqual([r.enough, r.total, r.short, P.iso(r.ifFilled)], [false, 9, 3, "2027-01-24"]);
  assert.equal(P.iso(P.plan([g("2027-01-20", 5)], NOW).ifFilled), "2027-02-03", "not before a later planned group");
});

test("state changes on exactly the right day", () => {
  const at = (now) => P.plan([g("2027-01-10", 12)], d(now)).state;
  assert.equal(at("2027-01-09"), "waiting");
  assert.equal(at("2027-01-10"), "running");
  assert.equal(at("2027-01-23"), "running");
  assert.equal(at("2027-01-24"), "ready");
});

test("month, year and leap day ends", () => {
  assert.equal(P.iso(P.plan([g("2028-02-20", 12)], d("2028-02-20")).ready), "2028-03-05");
  assert.equal(P.iso(P.plan([g("2026-12-28", 12)], d("2026-12-28")).ready), "2027-01-11");
});

test("plain errors that point at the right box", () => {
  const err = (...x) => { const e = P.plan(x, NOW).error; return [e.row, e.field]; };
  assert.deepEqual(err(), [0, "date"]);
  assert.deepEqual(err(g("2027-02-30", 12)), [0, "date"]);
  assert.deepEqual(err(g("2027-01-04", 12), g("2017-01-04", 1)), [1, "date"]);
  for (const bad of [0, 1.5, null, NaN, 5001]) assert.deepEqual(err(g("2027-01-04", bad)), [0, "joined"]);
  assert.deepEqual(err(g("2027-01-04", 5, null)), [0, "left"]);
  assert.deepEqual(err(g("2027-01-04", 5, 6)), [0, "left"]);
});

test("dates do not drift in any time zone", () => {
  const code = `const P=require(${JSON.stringify(file)});
    console.log([P.iso(P.today(new Date(2027,2,14,23,59))),P.iso(P.today(new Date(2027,2,14,0,1))),P.show(P.parse("2027-03-14"))].join("|"));`;
  for (const TZ of ["UTC", "America/New_York", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata"]) {
    assert.equal(execFileSync(process.execPath, ["-e", code], { env: { ...process.env, TZ } }).toString().trim(), "2027-03-14|2027-03-14|Sunday, March 14, 2027", TZ);
  }
});

test("the plan runs in order and applies on day 14", () => {
  const r = P.plan([g("2027-01-04", 12)], NOW);
  assert.ok(r.steps.every((s, i) => i === 0 || s.date > r.steps[i - 1].date));
  assert.equal(r.steps.find((s) => s.title.startsWith("Apply")).date, r.ready);
  assert.equal(r.steps.at(-1).date, r.answer);
});

test("the daily log has one row a day, day 0 to day 14", () => {
  const rows = P.logCsv(P.plan([g("2027-01-04", 12)], NOW)).trimEnd().split("\r\n");
  assert.equal(rows.length, 16);
  assert.equal(rows[1], "2027-01-04,0,,,,");
  assert.equal(rows[15], "2027-01-18,14,,,,");
  assert.ok(rows.every((x) => x.split(",").length === 6));
});

test("answers keep their order and mark what is missing", () => {
  const text = P.answersText({ audience: "  Night nurses\nin the US ", ready: "No crashes" }, "");
  assert.ok(text.includes("Who is it for?\nNight nurses\nin the US\n"));
  assert.equal(text.split("[not answered yet]").length - 1, 7);
  assert.deepEqual(P.QUESTIONS.map((p) => p.items.length), [4, 3, 2]);
});

test("the page quotes the rule the logic uses, dates it, and links Google", () => {
  assert.ok(html.includes("at least 12 testers") && html.includes("14 days") && html.includes("November 13, 2023"));
  assert.ok(html.includes("answer/14151465") && html.includes("read on December 28, 2026"));
  assert.ok(html.includes("We do not supply testers"));
});

test("house rules: no dashes, no exclamation points, no hidden test-mode line, links resolve", () => {
  const js = ["plan.js", "planner.js"].map((f) => fs.readFileSync(path.join(dir, f), "utf8").replace(/!==?|![a-zA-Z(]/g, "")).join("");
  assert.ok(!/[\u2013\u2014!]/.test(html.replace("<!doctype html>", "") + js));
  assert.ok(!/test mode|no real charge/i.test(html));
  for (const [, p] of html.matchAll(/(?:href|src)="\/app-review-rescue-site\/([^"#]*)/g)) {
    const at = path.join(__dirname, "..", p);
    assert.ok(fs.existsSync(p === "" || p.endsWith("/") ? path.join(at, "index.html") : at), p);
  }
});
