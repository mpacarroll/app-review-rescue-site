"use strict";

// Checks for hq#2926: what a keyboard or a screen reader needs on every page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const pages = fs.readdirSync(root, { recursive: true }).map(String)
  .filter((f) => f.endsWith(".html") && !/(^|[\\/])(node_modules|\.git)[\\/]/.test(f))
  .map((name) => ({ name, html: fs.readFileSync(path.join(root, name), "utf8") }));

test("every table that scrolls sideways can be reached and has a name", () => {
  for (const { name, html } of pages) {
    for (const [tag] of html.matchAll(/<div class="table-wrap[^>]*>/g)) {
      assert.match(tag, /tabindex="0"/, name);
      assert.match(tag, /role="region"/, name);
      assert.match(tag, /aria-label(ledby)?="[^"]+"/, name);
    }
  }
});

test("the launch planner says a new verdict without moving focus", () => {
  const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
  assert.match(read("tools/launch-planner/index.html"), /id="result-say" role="status"/);
  assert.match(read("tools/launch-planner/planner.js"), /moveFocus \? "" : byId\("result-title"\)/);
});
