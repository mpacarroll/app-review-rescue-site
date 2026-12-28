// hq#2782: node --test tests/review-notes-2782.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tools", "review-notes");
const n = require(path.join(dir, "notes.js"));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const has = (r, field) => r.missing.some((m) => m.field === field);

test("no answers give an empty note and a full missing list", () => {
  const r = n.build({});
  assert.equal(r.note, "");
  assert.equal(r.bytes, 0);
  assert.deepEqual(r.todo, []);
  for (const f of ["kind-new", "about", "steps", "signin-none", "invite-no", "paid-none", "hardware-no", "limits-no", "perms-no", "hidden-no"]) assert.ok(has(r, f), f);
});

test("only answered parts are in the note", () => {
  const r = n.build({ signin: "none" });
  assert.equal(r.note, "SIGNING IN\nNo sign-in is needed.");
});

test("a hidden follow-up answer never reaches the note", () => {
  const r = n.build({ kind: "new", changes: "Old change", signin: "none", access: "account", roles: "Admin, a@example.com", paid: "none", paidWhat: "Gold", expired: "other", expiredUser: "x@example.com", hardware: "no", hardwareWhat: "Lock", videoLink: "https://example.com/v" });
  for (const s of ["Old change", "a@example.com", "Gold", "x@example.com", "Lock", "example.com/v"]) assert.ok(!r.note.includes(s), s);
  assert.equal(r.gaps, 0);
});

test("a full set of answers leaves nothing missing", () => {
  const simple = { kind: "new", about: "A timer", version: "1.0 (1)", devices: "iPhone", steps: "Tap Start", signin: "none", invite: "no", paid: "none", hardware: "no", limits: "no", perms: "no", hidden: "no" };
  assert.deepEqual(n.build(simple).missing, []);
});

test("the example is complete, inside the limit and short", () => {
  const r = n.build(n.EXAMPLE);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.secrets, []);
  assert.ok(r.bytes < n.LIMIT && r.words <= 250, `${r.bytes} bytes, ${r.words} words`);
  assert.equal(r.gaps, 3);
  assert.ok(!/\.\.|: \.|undefined/.test(r.note));
});

test("bytes, not characters, count toward 4000", () => {
  assert.equal(n.byteLength("a\u00e9\u65e5"), 6);
  const r = n.build({ about: "\u65e5".repeat(1500) });
  assert.ok(r.note.length < 4000);
  assert.equal(r.over, r.bytes - 4000);
  assert.ok(r.over > 0);
  assert.equal(r.longest, "ABOUT THIS BUILD");
});

test("exactly 4000 bytes is not over", () => {
  const base = n.build({ about: "a" }).bytes;
  assert.equal(n.build({ about: "a".repeat(4001 - base) }).over, 0);
  assert.equal(n.build({ about: "a".repeat(4002 - base) }).over, 1);
});

test("a password is caught and left out", () => {
  for (const s of ["password: hunter2", "Password:hunter2", "pass = hunter2", "pw: hunter2.", "The password is hunter2", "The password is HUNTER2 ok", "passcode: \"hunter2\"", "PIN: hunter2", "api key: hunter2", "a@example.com password : hunter2, then tap Go"]) {
    const m = n.maskSecrets(s);
    assert.ok(m.found, s);
    assert.ok(!/hunter2/i.test(m.text), m.text);
  }
  assert.ok(n.maskSecrets("the password is sunshine").found);
  const r = n.build({ signin: "all", access: "account", code: "none", ready: "yes", roles: "Seller, s@example.com, password: hunter2" });
  assert.deepEqual(r.secrets, ["roles"]);
  assert.ok(!r.note.includes("hunter2"));
  assert.equal(r.gaps, 1);
});

test("plain talk about passwords is not flagged", () => {
  for (const s of ["The password is not needed", "Password: in App Review Information", "No password is required", "Tap Forgot password", "Password: [see above]", "Pass: none", "Opens the password screen", "Compass: north", "Your passcode is saved in the keychain", "A spin: fast"]) {
    assert.ok(!n.maskSecrets(s).found, s);
  }
});

test("codes: a sent code is missing, a fixed code is a marked gap", () => {
  const base = { signin: "all", access: "account", ready: "yes" };
  assert.ok(has(n.build({ ...base, code: "sent" }), "code-sent"));
  const fixed = n.build({ ...base, code: "fixed" });
  assert.ok(fixed.note.includes(n.CODE_GAP));
  assert.ok(!fixed.missing.some((m) => m.field.startsWith("code")));
});

test("demo mode without Apple's approval stays on the missing list", () => {
  const r = n.build({ signin: "all", access: "demo", demoHow: "Tap Demo", demoApproved: "no" });
  assert.ok(has(r, "demoApproved-no"));
  assert.ok(!r.note.includes("approved"));
});

test("subscriptions ask for an expired account only when there is a sign-in account", () => {
  assert.ok(has(n.build({ paid: "sub", signin: "all", access: "account", expired: "no" }), "expired-no"));
  assert.ok(!n.build({ paid: "sub", signin: "none" }).missing.some((m) => m.field.startsWith("expired")));
});

test("generic change lists are called out", () => {
  for (const s of ["Bug fixes and improvements", "- Minor bug fixes\n- Performance improvements."]) assert.ok(n.isGeneric(s), s);
  for (const s of ["Fixed the crash on the Budget screen", "Pantry scan", ""]) assert.ok(!n.isGeneric(s), s);
});

test("typed bullets and numbers are not doubled", () => {
  const r = n.build({ steps: "1. Open Lists\n2) Tap Add\n\n- 3 items show" });
  assert.equal(r.note, "HOW TO SEE THE MAIN FEATURES\n1. Open Lists\n2. Tap Add\n3. 3 items show");
});

test("the page has every field, every missing link target, and no password field", () => {
  for (const k of n.TEXTS) assert.ok(html.includes(`id="${k}"`), k);
  for (const k of n.RADIOS.concat(n.CHECKS)) assert.ok(html.includes(`name="${k}"`), k);
  const source = fs.readFileSync(path.join(dir, "notes.js"), "utf8");
  for (const m of source.matchAll(/need\("([^"]+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), m[1]);
  const shown = n.visible({});
  for (const m of html.matchAll(/data-show="([^"]+)"/g)) assert.ok(m[1] in shown, m[1]);
  assert.ok(!/type="password"/.test(html));
  assert.ok(!/\sstyle="|\son[a-z]+="/.test(html));
});
