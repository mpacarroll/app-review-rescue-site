// hq#2838: node --test tests/reply-check-2838.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tools", "reply-check");
const { check, pieces, EXAMPLES } = require(path.join(dir, "reply.js"));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const js = fs.readFileSync(path.join(dir, "reply.js"), "utf8");
const ids = (r) => r.findings.map((f) => f.id).sort();

// Every reply is made up. Each row lists every finding expected, so a new false alarm fails.
const good = [
  ["crash fix", "Hello, about Guideline 2.1: we fixed the crash in version 2.0 (build 31). The Export button no longer closes the app. Tested on iPhone 14 with iOS 26.1. Tap Reports, then Export."],
  ["listing change", "Hello,\nGuideline 2.3.7. In version 1.1 (build 9) we removed the word free from the subtitle and the keywords in App Store Connect.\nThank you"],
  ["account deletion", "Guideline 5.1.1(v)\nVersion 3.2, build 77 now includes account deletion.\nSettings > Account > Delete account\nThe demo account is in App Review Information."],
  ["sign in with apple", "Re Guideline 4.8: we added Sign in with Apple to the first screen in version 5.0 (201). Open the app and tap Sign in with Apple. It sits above the Google button."],
  ["demo mode approval", "Guideline 2.1. Our demo mode was approved by Apple in March. In version 1.8 (build 60) we moved it to the first screen. Tap Try the demo to open it."],
  ["different from other apps", "Guideline 4.3(a) - Design - Spam: unlike other apps that have the same maps, ours records trail noise. In version 1.2 (build 14) we removed our other apps from sale and combined them here. Tap Record on the Map tab."],
  ["button with question mark", "Guideline 2.1: in version 1.4 (build 20) we fixed the reset link. On the first screen, tap \"Forgot password?\" and then tap \"Need help?\" to see it."],
  ["rights answer", "Hello, this is about Guideline 5.2.1. Our legal team confirmed that we own the music. In version 2.2 (build 8) we added the license to the About page. Tap Settings, then About. The license is attached."],
  ["law app", "Guideline 2.1. In version 1.0 (build 3) we fixed the form that people use before they take legal action. Tap Cases, then New case. The app helps them find an attorney."],
  ["to do app", "Guideline 2.3.3: in version 4.1 (build 88) we replaced the screenshots for the TODO list app. The new screenshots show tasks on iPhone."],
  ["offer to answer", "Guideline 3.1.2: version 2.5 (build 90) now shows the price and length on the paywall. Tap Upgrade to see it. If anything is unclear, let us know and we will add more detail. Do you need anything else from us?"],
  ["curly quotes", "Guideline 1.2: we\u2019ve added a Report button to every post in version 1.6 (build 41). Open Community, tap any post, then tap \u201cReport\u201d."],
  ["support link", "Guideline 1.5: the support URL now works without a login, for version 1.0 (build 2). It opens https://example.com/help with an email address."],
  ["pasted notice", "> Your app crashed and you clearly did not test it.\nGuideline 2.1: we removed the old import screen in version 1.1 (build 6). Tap Import to see the new one."],
  ["share sheet", "Guideline 2.5.1: we replaced the private call in version 3.0 (build 12). The share sheet lets other apps use the file. Tap Share on any note."],
  ["password talk", "Guideline 2.1: we fixed password reset in version 1.3 (build 7). Tap Forgot, enter the email, then open the link. The password is in App Review Information with the demo account."],
  ["family app", "Guideline 1.3: in version 2.0 (build 15) we removed all ads from the family area. Tap Family, then Games. Users will be updated in the news tab."],
  ["bank app", "Guideline 5.1.1: version 6.1 (build 300) no longer asks for contacts. Open the app and tap Send. The app shows when you are losing money on fees."],
  ["can now", "Hi, thanks for the feedback on 5.1.1(v). You can now delete your account from Profile > Settings > Delete My Account. This is in build 1042 (v3.4.1)."],
  ["same build", "Regarding Guideline 3.1.2(c) - Business, we've updated the App Description to include a link to the Terms of Use. No binary changes were made, so this is the same build, 2.0.1 (55)."],
  ["inline list", "Guideline 1.2 - Safety. Version 4.0 (400): 1. Added block user (Profile > ... > Block) 2. Added report 3. Added terms at sign up."],
  ["users log in", "Guideline 4.8. Version 2.0. We removed Google login. Users log in with email only. Tap Continue and enter reviewer@example.com. The password is listed in App Review Information."],
  ["hardware video", "Guideline 2.1. Version 1.9 (19). We have attached a video that shows an iPhone 15 on iOS 26 pairing with the scale. We added a Pair button. Open the app and tap Pair. Will you need a scale?"],
  ["apology", "Guideline 5.6. Version 2.2. We removed the hidden web view. Tap Home to see the only screen left. We understand this was wrong and we are sorry."]
];
for (const [name, text] of good) test("good reply, no findings: " + name, () => assert.deepEqual(ids(check(text, "fixed")), []));

const bad = [
  ["blame", "Your reviewer clearly did not test it. Guideline 2.1, version 1.0. We added a hint. Tap Start.", ["blame"]],
  ["unfair", "This is totally unfair. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["blame"]],
  ["sarcasm", "Great job, as always!! Guideline 4.2, version 1.0. We added maps. Tap Start.", ["sarcasm"]],
  ["pleading", "Please approve our app, my family depends on it. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["plead"]],
  ["threat", "Fix this or our lawyers will call you. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["threat"]],
  ["press", "We are going to the press. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["threat"]],
  ["promise", "Guideline 4.2, version 1.0. We will add maps in the next update. Tap Start to see the list.", ["change", "promise"]],
  ["others do this", "Guideline 3.1.1. Other apps do this. Version 1.0 is the same. We added a note. Tap Start.", ["others"]],
  ["why allowed", "Guideline 3.1.1, version 1.0. Why is that big store app allowed to do it? We added a note. Tap Start.", ["others"]],
  ["approved before", "Guideline 3.1.1, version 1.4. The previous version was approved with this screen. We added a note. Tap Start.", ["before"]],
  ["you approved", "Guideline 3.1.1, build 14. You already approved this in May. We added a note. Tap Start.", ["before"]],
  ["placeholders", "Hello, about Guideline [number]: in version [version] (build XXX) we changed the sign up form. Tap Start, then Join.", ["guideline", "placeholder", "version"]],
  ["double brackets", "Guideline 2.1, version 1.0. We fixed [[FILL IN: what you fixed]] and it shows up when you tap Start.", ["placeholder"]],
  ["password", "Guideline 2.1, version 1.0. We added a tour. Log in with a@example.com and password: Bread123, then tap Tour.", ["password"]],
  ["password pair", "Guideline 2.1, version 1.0. We added a tour. The demo account is demo@example.com / Bread123. Tap Tour.", ["password"]],
  ["appeal", "We would like to appeal. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["route"]],
  ["expedite", "Please expedite the review. Guideline 4.2, version 1.0. We added maps. Tap Start.", ["route"]],
  ["no device", "Guideline 2.1, version 1.0 (build 4). We fixed the crash when the list is empty. Tap Start to see it.", ["device"]],
  ["no system", "Guideline 2.1, version 1.0 (build 4). We fixed the crash on iPhone 15. Tap Start to see it.", ["device"]],
  ["simulator", "Guideline 2.1, version 1.0 (build 4). We added maps and tested it in the simulator for iPhone 15, iOS 26. Tap Start to see it.", ["simulator"]],
  ["demo account missing", "Guideline 4.2, version 1.0. We added maps. Sign in, then tap Start to see it.", ["demo"]],
  ["demo account place missing", "Guideline 4.2, version 1.0. We added maps. Sign in with the demo account, then tap Start.", ["demo-where"]],
  ["vague fix", "Hello. We fixed the issue. Thank you for your review and have a nice day.", ["guideline", "vague", "version", "where"]],
  ["ios is not the app version", "Guideline 4.2. We added maps for people on iOS version 26. Tap Start to see it.", ["version"]],
  ["many questions", "Guideline 4.2, version 1.0. We added maps. Tap Start. Is that enough? Which screen did you mean? Can you send a picture?", ["questions"]],
  ["angry, no facts", "Every other fitness app does this. It has been approved 5 times. If this is not sorted by Friday I'm contacting my lawyer.", ["before", "change", "guideline", "others", "threat", "version", "where"]],
  ["capitals", "WHY DO YOU KEEP REJECTING US? Guideline 4.2, version 1.0. We added maps. Tap Start.", ["sarcasm"]],
  ["polite but empty", "Please kindly check again our application, all the problems are solved. We are waiting for your positive answer.", ["change", "guideline", "version", "where"]],
  ["place without steps", "Guideline 4.2, version 1.0. We added a map on the home screen.", ["steps"]]
];
for (const [name, text, want] of bad) test("finds: " + name, () => assert.deepEqual(ids(check(text, "fixed")), want.slice().sort()));

test("a question reply needs a guideline and one question, not a version", () => {
  assert.deepEqual(ids(check("This is about Guideline 4.3(a). Which part of the app looks like another one to you?", "ask")), []);
  assert.deepEqual(ids(check("This is about Guideline 4.3(a). Please tell us which screen you mean.", "ask")), []);
  assert.deepEqual(ids(check("Your message about Guideline 4.2 mentions the map. We take that to mean the pin colors. Is that right? If so, build 12 will use shapes.", "ask")), []);
  assert.deepEqual(ids(check("For guideline 2.1 we could not reproduce the crash. Could you share the crash log and which iPad you used? We tested on iPad Air (M2) with iPadOS 26.2.", "ask")), []);
  assert.deepEqual(ids(check("We'd like to request a call about guideline 4.3(a). Our time zone is Pacific.", "ask")), []);
  assert.deepEqual(ids(check("This is about Guideline 4.3(a). We do not follow the message.", "ask")), ["question"]);
  assert.deepEqual(ids(check("Why was my app rejected? I do not understand it.", "ask")), ["broad", "guideline"]);
});

test("an explaining reply does not need a change", () => {
  assert.deepEqual(ids(check("Guideline 4.2: version 1.0 (build 3) works offline and saves each hike. To see it, tap Record and turn on airplane mode.", "explain")), []);
});

test("empty, short and other languages are not judged", () => {
  assert.equal(check("").state, "empty");
  assert.equal(check(null).state, "empty");
  assert.equal(check(" \n\t ").state, "empty");
  assert.equal(check("Fixed.").state, "short");
  const others = [
    "Bonjour, nous avons corrig\u00e9 le probl\u00e8me dans la version 1.2. Vous pouvez voir le changement dans les r\u00e9glages.",
    "Hola, hemos corregido el error en la versi\u00f3n 1.2. Puede ver el cambio en la pantalla de ajustes.",
    "Hallo, wir haben den Fehler in der Version 1.2 behoben und die App auf dem iPhone getestet.",
    "Ol\u00e1, corrigimos o erro na vers\u00e3o 1.2. O bot\u00e3o de exportar funciona em todos os dispositivos.",
    "\u3053\u3093\u306b\u3061\u306f\u3002\u30d0\u30fc\u30b8\u30e7\u30f31.2\u3067\u554f\u984c\u3092\u4fee\u6b63\u3057\u307e\u3057\u305f\u3002\u8a2d\u5b9a\u753b\u9762\u3067\u78ba\u8a8d\u3067\u304d\u307e\u3059\u3002",
    "\u60a8\u597d\uff0c\u6211\u4eec\u5728 1.2 \u7248\u672c\u4e2d\u4fee\u590d\u4e86\u8fd9\u4e2a\u95ee\u9898\u3002",
    "\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435, \u043c\u044b \u0438\u0441\u043f\u0440\u0430\u0432\u0438\u043b\u0438 \u043e\u0448\u0438\u0431\u043a\u0443 \u0432 \u0432\u0435\u0440\u0441\u0438\u0438 1.2.",
    "\u0645\u0631\u062d\u0628\u0627\u060c \u0644\u0642\u062f \u0623\u0635\u0644\u062d\u0646\u0627 \u0627\u0644\u0645\u0634\u0643\u0644\u0629 \u0641\u064a \u0627\u0644\u0625\u0635\u062f\u0627\u0631 1.2."
  ];
  for (const text of others) {
    const r = check(text);
    assert.equal(r.state, "other", text);
    assert.deepEqual(r.findings, []);
  }
});

test("length: long at 350 words, over at 4,000 characters", () => {
  const base = "Guideline 4.2, version 1.0. We added maps. Tap Start to see it. ";
  assert.deepEqual(ids(check(base + "The map is of the park. ".repeat(60))), ["long"]);
  assert.deepEqual(ids(check(base + "x".repeat(4000 - base.length))), []);
  const r = check(base + "x".repeat(4001 - base.length));
  assert.deepEqual(ids(r), ["over"]);
  assert.equal(r.over, 1);
});

test("odd input stays quick and quiet", () => {
  for (const s of ["a ".repeat(30000), "we ".repeat(20000), "?".repeat(20000), "[".repeat(20000), "\"".repeat(9999), "_".repeat(20000), "sign in ".repeat(5000), "<script>alert(1)</script> ".repeat(500), "the other apps ".repeat(3000)]) {
    const t = Date.now();
    pieces(s, check(s).findings);
    assert.ok(Date.now() - t < 2000, s.slice(0, 12) + " " + (Date.now() - t));
  }
});

test("each hit is the visitor's exact words, and the marked text loses nothing", () => {
  for (const [, text] of bad) {
    const r = check(text);
    for (const f of r.findings) for (const h of f.hits) assert.equal(text.slice(h.start, h.end), h.text);
    assert.equal(pieces(text, r.findings).map((p) => p.text).join(""), text);
  }
  const hit = check(bad[0][1]).findings[0].hits[0].text;
  assert.equal(hit, "Your reviewer clearly did not");
});

test("the made-up examples do what the page says", () => {
  assert.deepEqual(ids(check(EXAMPLES.good.text, "fixed")), []);
  assert.deepEqual(ids(check(EXAMPLES.weak.text, "fixed")), ["before", "blame", "device", "guideline", "others", "password", "placeholder", "plead", "promise", "vague", "version", "where"]);
});

test("the page and script keep the site's rules", () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|fetch\(|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/.test(js));
  assert.ok(!/<script(?![^>]*(?:src=|ld\+json))/.test(html));
  assert.ok(!/\sstyle=|\son\w+=/.test(html));
  assert.ok(!/[\u2013\u2014]/.test(html + js));
  assert.ok(!/!/.test(html.replace(/<!doctype html>/i, "")));
  assert.match(html, /nothing about whether/i);
  assert.match(html, /read them on December 28, 2026/);
  for (const [, name] of js.matchAll(/id\("([a-z-]+)"\)/g)) assert.ok(html.includes(`id="${name}"`), name);
});
