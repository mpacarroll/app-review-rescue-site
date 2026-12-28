// Run with: node --test tests/hq-2783-paywall-check.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tools", "paywall-check");
const p = require(path.join(dir, "paywall-check.js"));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const input = (o) => ({ price: "59.99", currency: "USD", period: "year", trial: "none", name: "", gets: "", terms: "", privacy: "", ...o });
const minor = (t, c = "USD") => p.parsePrice(t, c).minor;

test("the finished sample misses nothing and promises nothing", () => {
  const r = p.evaluate(p.finished());
  assert.ok(Object.values(r).every((v) => v === "met"));
  const s = p.summary(r);
  assert.equal(s.count, "12 of Apple's 12 points shown");
  assert.match(s.missing, /not a promise of approval/);
});

test("each switch changes only its own rule", () => {
  for (const { id } of p.RULES.filter((r) => !["full", "largest"].includes(r.id))) {
    const r = p.evaluate({ ...p.finished(), [id]: false });
    assert.deepEqual(Object.keys(r).filter((k) => r[k] !== "met"), [id]);
  }
});

test("price layouts", () => {
  const at = (price) => { const r = p.evaluate({ ...p.finished(), price }); return [r.full, r.largest, r.trialAfter]; };
  assert.deepEqual(at("full"), ["met", "met", "met"]);
  assert.deepEqual(at("full-first"), ["met", "met", "met"]);
  assert.deepEqual(at("month-first"), ["met", "missing", "met"]);
  assert.deepEqual(at("month"), ["missing", "missing", "missing"]);
});

test("the drawn screen never shows a part that is marked missing", () => {
  const text = (s) => Object.values(p.screen({ ...p.finished(), ...s })).join(" | ");
  assert.doesNotMatch(text({ price: "month" }), /59\.99/);
  assert.doesNotMatch(text({ length: false }), /year/);
  assert.doesNotMatch(text({ trialLength: false }), /7 days/);
  assert.doesNotMatch(text({ trialAfter: false }), /then/);
  assert.doesNotMatch(text({ title: false }), /Sample Trails/);
  assert.doesNotMatch(text({ trial: false }), /trial|free/i);
});

test("no trial means the trial rules do not count", () => {
  const r = p.evaluate({ ...p.finished(), trial: false, trialAfter: false });
  assert.equal(r.trialAfter, "na");
  assert.equal(p.summary(r).count, "10 of Apple's 10 points shown");
});

test("reads prices and explains the ones it cannot read", () => {
  assert.equal(minor("59.99"), 5999);
  assert.equal(minor(" 59.9 "), 5990);
  assert.equal(minor("59."), 5900);
  assert.equal(minor("1,299.00"), 129900);
  assert.equal(minor("1,300", "JPY"), 1300);
  assert.match(p.parsePrice("59,99", "USD").error, /59\.99/);
  assert.match(p.parsePrice("9.5", "JPY").error, /no decimals/);
  for (const bad of ["", "0", "0.00", "-5", "$5", "abc", "1.999", "1,29,9", "1e3", "."]) assert.ok(p.parsePrice(bad, "USD").error, bad);
});

test("equivalent monthly price, to the nearest cent", () => {
  assert.deepEqual(p.monthly(5999, "year"), { minor: 500, exact: false });
  assert.deepEqual(p.monthly(4788, "year"), { minor: 399, exact: true });
  assert.deepEqual(p.monthly(499, "week"), { minor: 2162, exact: false }); // 4.99 x 52 / 12 = 21.623
  assert.deepEqual(p.monthly(2999, "month6"), { minor: 500, exact: false });
  assert.deepEqual(p.monthly(999, "month2"), { minor: 500, exact: false }); // 4.995 rounds up
  assert.deepEqual(p.monthly(1000, "month3"), { minor: 333, exact: false });
  assert.deepEqual(p.monthly(5000, "year"), { minor: 417, exact: false });
});

test("singular and plural", () => {
  const words = Object.keys(p.TRIALS).filter((k) => k !== "none").map((k) => p.trialWords(k).long);
  assert.deepEqual(words, ["3 days", "1 week", "2 weeks", "1 month", "2 months", "3 months", "6 months", "1 year"]);
  const d = (o) => p.disclosure(input(o));
  assert.equal(d({ trial: "week1" }).trial, "Free for 1 week, then $59.99 per year.");
  assert.equal(d({ trial: "day3", period: "month3" }).trial, "Free for 3 days, then $59.99 every 3 months.");
  assert.match(d({ trial: "week2" }).listing, /a 2-week free trial/);
  assert.match(d({ period: "month6" }).heading, /6-month subscription/);
});

test("lines leave out what does not apply", () => {
  const month = p.disclosure(input({ period: "month" }));
  assert.equal(month.breakdown, "");
  assert.equal(month.trial, "");
  assert.doesNotMatch(month.renewal + month.listing, /trial/);
  assert.equal(p.disclosure(input({ price: "0.01" })).breakdown, "");
  assert.equal(p.disclosure(input({ price: "47.88" })).breakdown, "Equal to $3.99 per month");
  assert.equal(p.disclosure(input({ price: "6000", currency: "JPY" })).breakdown, "Equal to ¥500 per month");
});

test("addresses must be https", () => {
  assert.equal(p.disclosure(input({ terms: "https://example.com/t" })).errors, null);
  for (const bad of ["example.com", "http://example.com", "javascript:alert(1)", "https://x"]) assert.ok(p.disclosure(input({ terms: bad })).errors.terms, bad);
});

test("the page has a status and the menus match the script", () => {
  for (const r of p.RULES) assert.equal(html.split(`id="pw-status-${r.id}"`).length, 2, r.id);
  const options = (id) => [...html.match(new RegExp(`<select id="${id}">(.*?)</select>`))[1].matchAll(/value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(options("pw-period"), Object.keys(p.PERIODS));
  assert.deepEqual(options("pw-trial"), Object.keys(p.TRIALS));
});

test("house style and the site's content security policy", () => {
  const all = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  assert.doesNotMatch(all, /[\u2013\u2014\u2018\u2019\u201c\u201d]/);
  const words = html.replace(/<!doctype html>/i, "").replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(words, /!/);
  assert.doesNotMatch(html, / style=| on[a-z]+=|<style|<script>/);
});
