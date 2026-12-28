// Checks for the rejection quiz (hq#2781). Run with: node --test tests/hq-2781-quiz.test.js
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const quiz = require("../quiz/quiz.js");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, "quiz", name), "utf8");
const html = read("index.html");
const cards = html.match(/<article class="quiz-card"[\s\S]*?<\/article>/g) || [];

test("the result row has one square per app and gives no names or answers", () => {
  const text = quiz.shareText([true, false, true]);
  assert.equal(text, "Would App Review reject it? I got 2 of 3.\n\u25A0 \u25A1 \u25A0\n" + quiz.PAGE);
  assert.doesNotMatch(text, /likely|fine/i);
});

test("every score from 0 to 10 gets a line, and the line changes at the bands", () => {
  const lines = Array.from({ length: 11 }, (_, n) => quiz.scoreLine(n, 10));
  assert.ok(lines.every(Boolean));
  assert.deepEqual([0, 4, 7, 10].map((n) => lines.indexOf(lines[n])), [0, 4, 7, 10]);
  assert.equal(new Set(lines).size, 4);
});

test("ten cards, each with a stamp that agrees with its answer, a quote and Apple's rule", () => {
  assert.equal(cards.length, 10);
  for (const card of cards) {
    const answer = card.match(/data-answer="(\w+)"/)[1];
    const stamp = card.match(/quiz-stamp-(\w+)">([^<]+)</);
    assert.equal(stamp[1], answer);
    assert.equal(stamp[2], { reject: "Likely rejected", fine: "Likely fine" }[answer]);
    const cite = card.match(/<blockquote cite="([^"]+)"><p>[^<]+<\/p>/)[1];
    assert.match(cite, /^https:\/\/developer\.apple\.com\/app-store\/review\/guidelines\/#[\d.]+[a-z]?$/);
    assert.ok(card.includes(`<a href="${cite}">Apple's guideline `));
  }
  assert.equal(cards.filter((c) => c.includes('data-answer="fine"')).length, 4);
});

test("every link inside the site points at a page that exists", () => {
  const links = [...html.matchAll(/(?:href|src)="\/app-review-rescue-site\/([^"#]*)/g)].map((m) => m[1]);
  assert.ok(links.length > 15);
  for (const link of links) {
    const file = path.join(root, link, link === "" || link.endsWith("/") ? "index.html" : "");
    assert.ok(fs.existsSync(file), link);
  }
});

test("the page works under the site's content policy and calls nothing", () => {
  assert.doesNotMatch(html, /<script(?![^>]*src=)|<style|\sstyle=|\son\w+=/);
  assert.doesNotMatch(read("quiz.js"), /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|cookie/);
});

test("no long dashes, and no exclamation points outside Apple's own words", () => {
  const prose = html.replace(/<blockquote[\s\S]*?<\/blockquote>/g, "").replace("<!doctype", "");
  assert.doesNotMatch(prose, /[\u2013\u2014!\u2018\u2019\u201C\u201D]/);
  assert.doesNotMatch(read("quiz.js") + read("quiz.css"), /[\u2013\u2014]/);
});
