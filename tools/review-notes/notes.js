// App Review notes builder (hq#2782). Runs in the browser only: nothing is sent or
// stored. build() is plain logic with no page access, so tests can run it in Node.
(function (root) {
  "use strict";

  // Apple: "The Notes field can contain up to 4000 bytes." Read December 28, 2026.
  // Apple does not name the encoding. We count UTF-8.
  var LIMIT = 4000;
  // Past this many words the note is no longer a one minute read.
  var LONG_NOTE_WORDS = 250;
  var PASSWORD_GAP = "[PASSWORD GOES HERE]";
  var CODE_GAP = "[CODE GOES HERE]";

  var RADIOS = ["kind", "signin", "access", "code", "demoApproved", "invite", "paid", "expired", "hardware", "video", "limits", "perms", "hidden"];
  var TEXTS = ["about", "version", "services", "devices", "changes", "steps", "signinWhat", "roles", "demoHow", "inviteHow", "paidWhat", "paidHow", "expiredUser", "paidLimits", "hardwareWhat", "videoLink", "limitsWhat", "permsWhat", "hiddenWhat"];
  var CHECKS = ["ready"];

  // Words that can follow "password:" without being a password.
  var NOT_SECRET = /^(?:in|on|at|is|not|none|no|n\/a|na|required|needed|optional|sent|see|the|a|an|and|or|only|same|as|set|under|above|below|added|reset|given|provided|entered|with|will|you|your|we|to|for|screen|field|manager|blank|empty)$/i;
  var SECRET = /(\b(?:pass(?:word|code|phrase|wd)?|pwd|pw|pin|api[ _-]?key|secret|token)\b["']?[ \t]*(?:[:=][ \t]*|[ \t]is[ \t]*[:=]?[ \t]*))("[^"\n]+"|'[^'\n]+'|\[[^\]\n]*\]|[^\s]+)/gi;

  // "reviewer@example.com / Passw0rd1", with a digit or a symbol in the second part.
  var PAIR = /([\w.+-]+@[\w-]+\.[\w.]+[ \t]*[\/|][ \t]*)(?!https?:)(?=[^\s,;]*[\d!#$%^&*])([^\s,;]{4,})/gi;

  function maskSecrets(text) {
    var found = false;
    var out = String(text || "").replace(PAIR, function (all, label) { found = true; return label + PASSWORD_GAP; }).replace(SECRET, function (all, label, value, at, whole) {
      var bare = value.replace(/^["']|["'.,;:]+$/g, "");
      if (!bare || value.charAt(0) === "[" || NOT_SECRET.test(bare)) return all;
      // "is" is ordinary talk unless the next word looks like a secret or ends the line.
      if (/\sis\s*$/i.test(label) && /^[a-z]+$/.test(bare) && !/^[ \t]*(?:\n|$)/.test(whole.slice(at + all.length))) return all;
      // "PIN: four digits you pick" is a sentence. A PIN or a token is not a plain word.
      if (/^(?:pin|pass|token|secret|api)\b/i.test(label) && /^[a-z]+$/.test(bare) && /^[ \t]+[a-z]+[ \t]+[a-z]/i.test(whole.slice(at + all.length))) return all;
      found = true;
      return label + PASSWORD_GAP;
    });
    return { text: out, found: found };
  }

  function byteLength(text) {
    return new TextEncoder().encode(text).length;
  }

  function wordCount(text) {
    var words = text.trim().match(/\S+/g);
    return words ? words.length : 0;
  }

  function lines(text) {
    return String(text || "").split(/\r?\n/).map(function (line) {
      // Drop a bullet or step number the visitor typed: the note adds its own.
      return line.trim().replace(/^(?:[-*\u2022]|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").trim();
    }).filter(Boolean);
  }

  function sentence(text) {
    var one = lines(text).join(" ");
    if (!one || /[.!?:\])]$/.test(one) || /https?:\/\/\S+$/.test(one)) return one;
    return one + ".";
  }

  function list(text) {
    var all = lines(text);
    if (all.length < 2) return all.map(sentence);
    return all.map(function (line) { return "- " + line; });
  }

  // No period after a username: it could be copied as part of it.
  function withGap(account) {
    if (account.indexOf(PASSWORD_GAP) > -1) return account; // a masked password left one
    return account.replace(/[.,;\s]+$/, "") + ", password: " + PASSWORD_GAP;
  }

  function isGeneric(text) {
    var all = lines(text);
    return all.length > 0 && all.every(function (line) {
      return /^(?:(?:minor|various|small|general|some|other|and|&|bug|bugs|fix|fixes|fixed|performance|stability|improvements?|updates?|enhancements?|changes)[\s,.]*)+$/i.test(line);
    });
  }

  // Which follow-up answers count. A hidden question never reaches the note.
  function visible(a) {
    var signs = a.signin === "some" || a.signin === "all";
    var account = signs && a.access === "account";
    var pays = a.paid === "once" || a.paid === "sub" || a.paid === "outside";
    return {
      changes: a.kind === "update",
      signinWhat: a.signin === "some",
      access: signs,
      account: account,
      demo: signs && a.access === "demo",
      inviteHow: a.invite === "yes",
      paidWhat: pays,
      paidLimits: a.paid === "once" || a.paid === "sub",
      expired: a.paid === "sub" && account,
      expiredUser: a.paid === "sub" && account && a.expired === "other",
      hardware: a.hardware === "yes",
      videoLink: a.hardware === "yes" && a.video === "link",
      limitsWhat: a.limits === "yes",
      permsWhat: a.perms === "yes",
      hiddenWhat: a.hidden === "yes"
    };
  }

  function build(input) {
    var a = {};
    var secrets = [];
    var missing = [];
    var todo = [];
    var sections = [];
    var plain = []; // one line answers, kept together at the end
    RADIOS.concat(CHECKS).forEach(function (key) { a[key] = input[key] || ""; });
    var show = visible(a);
    TEXTS.forEach(function (key) {
      var masked = maskSecrets(input[key]);
      a[key] = masked.text.trim();
      if (masked.found) secrets.push(key);
    });
    if (!show.changes) a.changes = "";

    function need(field, text) { missing.push({ field: field, text: text }); }
    function section(title, body) {
      var kept = body.filter(Boolean);
      if (kept.length) sections.push({ title: title, text: title + "\n" + kept.join("\n") });
    }

    // The app and the build
    var version = a.version.replace(/^version\s+/i, "").replace(/^v\.?\s*(?=\d)/i, "").replace(/[.,\s]+$/, "");
    var kind = { "new": "a new app", update: "an update" }[a.kind] || "";
    section("ABOUT THIS BUILD", [
      sentence(a.about),
      version || kind ? "This is " + [version ? "version " + version : "", kind].filter(Boolean).join(", ") + "." : "",
      a.devices ? "Tested on: " + sentence(a.devices) : "",
      a.services ? "Outside services: " + sentence(a.services) : ""
    ]);
    if (!a.kind) need("kind-new", "Say whether this is a new app or an update.");
    if (!a.about) need("about", "Say what the app does and who it is for.");
    if (!a.version) need("version", "Add the version and build number.");
    if (!a.devices) need("devices", "Name the devices and system versions you tested on.");

    // Sign-in
    var sign = [];
    if (a.signin === "none") sign.push("No sign-in is needed.");
    if (a.signin === "all") sign.push("The whole app needs a sign-in.");
    if (a.signin === "some") sign.push(a.signinWhat ? "A sign-in is needed for: " + sentence(a.signinWhat) : "Some features need a sign-in.");
    if (!a.signin) need("signin-none", "Say whether the app needs a sign-in.");
    if (show.signinWhat && !a.signinWhat) need("signinWhat", "Say which features need the sign-in.");
    if (show.access && !a.access) need("access-account", "Say how the reviewer gets in: a demo account or a demo mode.");
    if (show.account) {
      sign.push("Use the demo account under Sign-in required in App Review Information.");
      if (a.ready) sign.push("The account does not expire and has sample data in it.");
      else need("ready", "Check that the demo account does not expire and is not empty.");
      if (a.code === "none") sign.push("No code is asked for after the password.");
      if (a.code === "fixed" || a.code === "sent") sign.push("Code to enter when asked: " + CODE_GAP);
      if (a.code === "sent") need("code-sent", "Give App Review a code it can use. It cannot open your phone or inbox. Set a fixed code for this account, or turn the code off for it.");
      if (!a.code) need("code-none", "Say whether the sign-in asks for a code.");
      lines(a.roles).forEach(function (role, i) {
        if (i === 0) sign.push("More accounts:");
        sign.push("- " + withGap(role));
      });
      todo.push("Under Sign-in required, type the demo account's username and password. Use a separate account, not your own.");
    }
    if (show.demo) {
      sign.push(a.demoHow ? "Use the built-in demo mode. To open it: " + sentence(a.demoHow) : "Use the built-in demo mode.");
      if (!a.demoHow) need("demoHow", "Say how to open the demo mode.");
      if (a.demoApproved === "yes") sign.push("Apple approved the use of a demo mode before this submission.");
      if (a.demoApproved === "no") need("demoApproved-no", "Get Apple's approval for the demo mode first. Guideline 2.1(a) asks for prior approval when it stands in for a demo account.");
      if (!a.demoApproved) need("demoApproved-yes", "Say whether Apple has approved the demo mode.");
    }
    section("SIGNING IN", sign);

    // Invites
    if (a.invite === "no") plain.push("No invite or approval is needed to get in.");
    if (a.invite === "yes") {
      section("INVITE OR APPROVAL", ["New users need an invite or approval." + (a.inviteHow ? " For App Review: " + sentence(a.inviteHow) : "")]);
      if (!a.inviteHow) need("inviteHow", "Say how the reviewer gets past the invite or approval step.");
    }
    if (!a.invite) need("invite-no", "Say whether people need an invite or approval to get in.");

    // Changes and the path
    if (show.changes) {
      section("WHAT CHANGED SINCE THE LAST VERSION", list(a.changes));
      if (!a.changes) need("changes", "List what changed since the last version, and where to see each change.");
      else if (isGeneric(a.changes)) need("changes", "Name each change. Apple says generic descriptions will be rejected.");
    }
    var steps = lines(a.steps);
    section("HOW TO SEE THE MAIN FEATURES", steps.length > 1 ? steps.map(function (step, i) { return (i + 1) + ". " + step; }) : steps.map(sentence));
    if (!steps.length) need("steps", "Write the steps to reach the main features, one tap per line.");

    // Paid features
    var paid = [];
    if (a.paid === "none") plain.push("There is nothing to buy in this app.");
    if (show.paidWhat) {
      paid.push({ once: "In-app purchases", sub: "Auto-renewable subscription", outside: "Paid outside the app" }[a.paid] + (a.paidWhat ? ": " + sentence(a.paidWhat) : "."));
      if (a.paidHow) paid.push("To reach it: " + sentence(a.paidHow));
      if (!a.paidWhat) need("paidWhat", "Name what is paid.");
      if (!a.paidHow) need("paidHow", "Say how the reviewer reaches the paid features.");
    }
    if (show.paidLimits && a.paidLimits) paid.push("Purchases that may not show, and why: " + sentence(a.paidLimits));
    if (show.expired) {
      if (a.expired === "main") paid.push("The demo account has an expired subscription, so the full purchase can be tested.");
      if (a.expired === "other" && a.expiredUser) paid.push("Account with an expired subscription: " + withGap(a.expiredUser));
      if (a.expired === "other" && !a.expiredUser) need("expiredUser", "Add the username of the account with the expired subscription.");
      if (a.expired === "no") need("expired-no", "Set up an account with an expired subscription. Apple asks for one so it can test the whole purchase.");
      if (!a.expired) need("expired-main", "Say whether you have an account with an expired subscription.");
    }
    section("PAID FEATURES", paid);
    if (!a.paid) need("paid-none", "Say whether anything in the app is paid.");

    // Hardware
    var hard = [];
    if (a.hardware === "no") plain.push("No extra hardware is needed.");
    if (show.hardware) {
      hard.push(a.hardwareWhat ? "The app works with: " + sentence(a.hardwareWhat) : "The app needs extra hardware.");
      if (!a.hardwareWhat) need("hardwareWhat", "Name the hardware.");
      if (a.video === "attached") {
        hard.push("A video of the app working with it on a real device is attached.");
        todo.push("Add the hardware video under Attachment.");
      }
      if (a.video === "link" && a.videoLink) hard.push("Video of the app working with it on a real device: " + sentence(a.videoLink));
      if (a.video === "link" && !a.videoLink) need("videoLink", "Add the link to the hardware video.");
      if (a.video === "no") need("video-no", "Film the app pairing and working with the hardware. Apple asks for a video of a real device, not a screen recording.");
      if (!a.video) need("video-attached", "Say whether you have a video of the hardware working.");
    }
    section("HARDWARE", hard);
    if (!a.hardware) need("hardware-no", "Say whether the app needs extra hardware.");

    // Regions and times
    if (a.limits === "no") plain.push("The app works the same in every region and at any time.");
    if (a.limits === "yes") {
      section("REGIONS AND TIMES", list(a.limitsWhat));
      if (!a.limitsWhat) need("limitsWhat", "Say what is limited by region or time, and how the reviewer can still see it.");
    }
    if (!a.limits) need("limits-no", "Say whether anything is limited by region or time.");

    // Background modes and permissions
    if (a.perms === "no") plain.push("The app does not run in the background or ask for sensitive permissions.");
    if (a.perms === "yes") {
      section("BACKGROUND MODES AND PERMISSIONS", list(a.permsWhat));
      if (!a.permsWhat) need("permsWhat", "Say what each background mode or permission is for, and where to see it.");
    }
    if (!a.perms) need("perms-no", "Say whether the app runs in the background or asks for sensitive permissions.");

    // Hidden or switched off
    if (a.hidden === "no") plain.push("Nothing in this build is hidden or switched off.");
    if (a.hidden === "yes") {
      section("HIDDEN OR SWITCHED OFF", list(a.hiddenWhat));
      todo.push("Make sure the reviewer can see every hidden or switched off item. If not, take it out of the build. Guideline 2.5.19 does not allow hidden or dormant features.");
      if (!a.hiddenWhat) need("hiddenWhat", "Say what is hidden or switched off, why, and how the reviewer can see it.");
    }
    if (!a.hidden) need("hidden-no", "Say whether anything is hidden or not switched on.");

    section("ALSO", plain);

    var note = sections.map(function (s) { return s.text; }).join("\n\n");
    var gaps = note.split(PASSWORD_GAP).length - 1 + note.split(CODE_GAP).length - 1;
    if (gaps) todo.push("Replace " + (gaps === 1 ? "the 1 marked gap" : "the " + gaps + " marked gaps") + " in the note. Leave room: what you type there counts toward the limit.");
    if (note) todo.push("Check the contact name, email and phone number. The phone number needs a plus sign and country code.");

    var bytes = byteLength(note);
    var longest = sections.slice().sort(function (x, y) { return byteLength(y.text) - byteLength(x.text); })[0];
    return {
      note: note,
      bytes: bytes,
      over: Math.max(0, bytes - LIMIT),
      words: wordCount(note),
      longest: longest ? longest.title : "",
      gaps: gaps,
      missing: missing,
      todo: todo,
      secrets: secrets
    };
  }

  // Made up. No real app, person or account.
  var EXAMPLE = {
    kind: "update",
    about: "A shared shopping list for people who live together",
    version: "2.4 (build 118)",
    devices: "iPhone 15 with iOS 26.1",
    services: "Sign in with Apple",
    changes: "Pantry scan: reads a barcode and adds the item. Lists tab, then the barcode button\nMonthly budget: shows spending by store. Home tab, then Budget",
    steps: "Sign in with the demo account\nOpen the Lists tab and tap Weekly Shop\nTap the barcode button and scan any grocery item\nOpen the Home tab and tap Budget",
    signin: "all", access: "account", ready: "yes", code: "fixed",
    roles: "View only member, username member@example.com",
    invite: "no",
    paid: "sub",
    paidWhat: "Plus, monthly or yearly. It opens Budget",
    paidHow: "Settings tab, then Plus",
    expired: "other", expiredUser: "expired@example.com",
    hardware: "no",
    limits: "no",
    perms: "yes",
    permsWhat: "Camera: reads barcodes in Pantry scan. It asks the first time you tap the barcode button",
    hidden: "yes",
    hiddenWhat: "Store coupons is off until you turn it on. Settings tab, then Extras"
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { build: build, maskSecrets: maskSecrets, byteLength: byteLength, isGeneric: isGeneric, visible: visible, EXAMPLE: EXAMPLE, LIMIT: LIMIT, RADIOS: RADIOS, TEXTS: TEXTS, CHECKS: CHECKS, PASSWORD_GAP: PASSWORD_GAP, CODE_GAP: CODE_GAP };
  }
  if (!root || !root.document) return;

  var doc = root.document;
  function id(name) { return doc.getElementById(name); }
  function number(n) { return n.toLocaleString("en-US"); }

  function read() {
    var form = id("rn-form");
    var out = {};
    RADIOS.concat(CHECKS).forEach(function (key) {
      var on = form.querySelector('input[name="' + key + '"]:checked');
      out[key] = on ? on.value : "";
    });
    TEXTS.forEach(function (key) { out[key] = id(key).value; });
    return out;
  }

  function write(answers) {
    RADIOS.concat(CHECKS).forEach(function (key) {
      Array.prototype.forEach.call(id("rn-form").querySelectorAll('input[name="' + key + '"]'), function (el) {
        el.checked = answers[key] === el.value;
      });
    });
    TEXTS.forEach(function (key) { id(key).value = answers[key] || ""; });
  }

  function same(a, b) {
    return RADIOS.concat(CHECKS, TEXTS).every(function (key) { return (a[key] || "") === (b[key] || ""); });
  }

  // Leaves an unchanged list alone. Leaving a field renders again, and rebuilding the
  // list then would take away the link that is being clicked.
  function fill(listEl, items, make) {
    var key = JSON.stringify(items);
    if (listEl.getAttribute("data-key") === key) return;
    listEl.setAttribute("data-key", key);
    listEl.textContent = "";
    items.forEach(function (item) {
      var li = doc.createElement("li");
      make(li, item);
      listEl.appendChild(li);
    });
  }

  var last = null;

  function render() {
    var answers = read();
    var show = visible(answers);
    Array.prototype.forEach.call(doc.querySelectorAll("[data-show]"), function (el) {
      el.hidden = !show[el.getAttribute("data-show")];
    });
    var r = build(answers);
    last = r;
    var empty = !r.note;

    var warned = false;
    TEXTS.forEach(function (key) {
      var bad = r.secrets.indexOf(key) > -1;
      var el = id(key);
      var warn = id(key + "-warn");
      if (bad && !warn) {
        warn = doc.createElement("p");
        warn.id = key + "-warn";
        warn.className = "rn-warn";
        warn.textContent = "This looks like a password or key. We left it out of the note. Delete it here and type it in App Store Connect.";
        el.parentNode.appendChild(warn);
        el.setAttribute("aria-describedby", ((el.getAttribute("aria-describedby") || "") + " " + warn.id).trim());
        warned = true;
      }
      if (!bad && warn) {
        el.setAttribute("aria-describedby", (el.getAttribute("aria-describedby") || "").replace(warn.id, "").trim());
        warn.parentNode.removeChild(warn);
      }
    });
    if (warned) id("rn-alert").textContent = "That looks like a password or key. Delete it here and type it in App Store Connect.";
    else if (!r.secrets.length) {
      var over = r.over ? "The note is now over the " + number(LIMIT) + " byte limit. The size line under the note says by how much." : "";
      if (id("rn-alert").textContent !== over) id("rn-alert").textContent = over;
    }

    var box = id("rn-note");
    if (box.value !== r.note) {
      box.value = r.note;
      id("rn-status").textContent = "";
    }
    box.style.height = "auto";
    box.style.height = Math.max(box.scrollHeight + 4, 160) + "px";

    var size = number(r.bytes) + " of " + number(LIMIT) + " bytes used.";
    if (r.over) size += " That is " + number(r.over) + " too many. The longest part is " + r.longest + ".";
    else if (r.words > LONG_NOTE_WORDS) size += " It fits, but at " + number(r.words) + " words it is more than a one minute read. Cut what a reviewer does not need.";
    id("rn-size").textContent = size;
    id("rn-size").classList.toggle("rn-over", r.over > 0);

    id("rn-empty").hidden = !empty;
    id("rn-missing-box").hidden = empty || !r.missing.length;
    id("rn-complete").hidden = empty || r.missing.length > 0;
    id("rn-todo-box").hidden = empty;
    id("rn-missing-count").textContent = String(r.missing.length);
    fill(id("rn-missing"), r.missing, function (li, item) {
      var link = doc.createElement("a");
      link.href = "#" + item.field;
      link.textContent = item.text;
      li.appendChild(link);
    });
    fill(id("rn-todo"), r.todo, function (li, item) { li.textContent = item; });
    id("rn-example-on").hidden = !same(answers, EXAMPLE);
    id("rn-clear").disabled = same(answers, {});
  }

  function say(text, bad) {
    var status = id("rn-status");
    status.textContent = text;
    status.classList.toggle("error", !!bad);
  }

  function copied() {
    var text = "Copied. Paste it into Notes in App Review Information.";
    if (last.gaps) text += last.gaps === 1 ? " It has 1 marked gap to fill in there." : " It has " + last.gaps + " marked gaps to fill in there.";
    if (last.over) text += " It is " + number(last.over) + " bytes over the limit, so shorten it first.";
    if (same(read(), EXAMPLE)) text = "Copied. This is the made-up example, not a note for your app.";
    say(text);
  }

  function fallback() {
    var box = id("rn-note");
    var ok = false;
    box.focus();
    box.select();
    box.setSelectionRange(0, box.value.length);
    try { ok = doc.execCommand("copy"); } catch (err) { ok = false; }
    if (ok) {
      id("rn-copy").focus();
      copied();
    } else {
      say("Your browser blocked the copy. The note is selected. Press Ctrl+C or Cmd+C, or touch and hold it and choose Copy.", true);
    }
  }

  function copy() {
    if (!last.note) { say("There is no note yet. Answer a question first.", true); return; }
    if (root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(last.note).then(copied, fallback);
    } else {
      fallback();
    }
  }

  // Your own answers are never thrown away without a question first.
  function mayReplace(question) {
    var now = read();
    return same(now, {}) || same(now, EXAMPLE) || root.confirm(question);
  }

  function start() {
    var form = id("rn-form");
    form.addEventListener("submit", function (event) { event.preventDefault(); });
    form.addEventListener("input", render);
    form.addEventListener("change", render);
    id("rn-copy").addEventListener("click", copy);
    id("rn-load").addEventListener("click", function () {
      if (!mayReplace("Replace your answers with the made-up example?")) return;
      write(EXAMPLE);
      render();
      id("rn-form-status").textContent = "Made-up example loaded.";
    });
    id("rn-clear").addEventListener("click", function () {
      if (!mayReplace("Clear all your answers?")) return;
      write({});
      render();
      id("rn-form-status").textContent = "All answers cleared.";
      id("rn-load").focus();
    });
    id("rn-missing").addEventListener("click", function (event) {
      var link = event.target.closest ? event.target.closest("a") : null;
      if (!link) return;
      var field = id(link.getAttribute("href").slice(1));
      if (!field) return;
      event.preventDefault();
      field.focus();
      (field.closest(".field, fieldset") || field).scrollIntoView({ block: "start" });
    });
    root.addEventListener("resize", render);
    // Runs again on pageshow because some browsers put form answers back on return.
    root.addEventListener("pageshow", render);
    id("rn-app").hidden = false;
    render();
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})(typeof window !== "undefined" ? window : null);
