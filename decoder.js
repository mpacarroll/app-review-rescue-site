// Rejection notice decoder (hq#2726). Reads the pasted notice in this browser, matches it
// against decoder-rules.js and shows the likely rules. It makes no request and keeps nothing.
// The notice is only ever written back with textContent, never as HTML.
(function (root) {
  "use strict";

  function clean(text) {
    return String(text || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-").replace(/\u00a0/g, " ");
  }

  // Codes the notice cites: "Guideline 4.3(a)", "Guidelines 2.1 and 3.1.1", "rule 5.1.1(v)".
  // A number alone counts only at the start of a line and before a dash or the line's end,
  // so "iOS 18.2" and "version 2.1.0" are never read as rules.
  function cited(text) {
    var out = [], code = "[1-5]\\.\\d{1,2}(?:\\.\\d{1,2})?(?:\\s?\\([a-z]{1,4}\\)){0,2}";
    function add(c) {
      var m = /^([\d.]+)\s?(?:\(([a-z]+)\))?/i.exec(c);
      var x = m[1] + (m[2] ? "(" + m[2].toLowerCase() + ")" : "");
      if (out.indexOf(x) < 0) out.push(x);
    }
    var list = new RegExp("\\b(?:guidelines?|rules?|sections?)\\s*:?\\s+(" + code + "(?:\\s*(?:,|and|&|or)+\\s*(?:guideline\\s+)?" + code + ")*)(?![\\d.]*\\d)", "gi"), m;
    while ((m = list.exec(text))) (m[1].match(new RegExp(code, "gi")) || []).forEach(add);
    var alone = new RegExp("^[\\s*\\u2022-]*(" + code + ")(?=\\s*(?:-|:|$))", "gim");
    while ((m = alone.exec(text))) add(m[1]);
    return out;
  }

  // The rule for a code, or its nearest parent: 5.1.1(v) -> 5.1.1, 2.3.10 -> 2.3.
  function ruleFor(code, rules) {
    var c = code;
    while (c) {
      for (var i = 0; i < rules.length; i++) if (rules[i].store === "app-store" && rules[i].code === c) return rules[i];
      if (/\(/.test(c)) c = c.replace(/\([a-z]+\)$/, "");
      else if (c.split(".").length > 2) c = c.slice(0, c.lastIndexOf("."));
      else c = "";
    }
    return null;
  }

  function hasWord(text, phrase) {
    var i = text.indexOf(phrase);
    while (i >= 0) {
      var before = text.charAt(i - 1), after = text.charAt(i + phrase.length);
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
      i = text.indexOf(phrase, i + 1);
    }
    return false;
  }

  function store(text) {
    var apple = /guidelines?\s+\d|app store connect|app review|testflight|resolution center|\bapple\b/.test(text);
    var play = /google play|play console|\bapk\b|version code|package name|data safety/.test(text);
    return apple === play ? "" : apple ? "app-store" : "google-play";
  }

  function causesFor(rule, text) {
    return rule.causes
      .map(function (c, i) { return { text: c.text, i: i, hits: c.signals.filter(function (s) { return hasWord(text, s); }).length }; })
      .filter(function (c) { return c.hits > 0; })
      .sort(function (a, b) { return b.hits - a.hits || a.i - b.i; })
      .slice(0, 2)
      .map(function (c) { return c.text; });
  }

  /** { how: "empty" | "short" | "cited" | "wording" | "none", store, findings, unlisted, account } */
  function decode(notice, rules) {
    var text = clean(notice).trim(), low = text.toLowerCase();
    var out = { how: "empty", store: store(low), findings: [], unlisted: [], account: false };
    if (!text) return out;
    out.account = /(account|membership|enrollment)[^.\n]{0,60}\b(has been|was|is|will be|have been)\b[^.\n]{0,30}\b(terminated|suspended)/.test(low) || /\bterminat\w+ (of )?your [^.\n]{0,40}(account|membership)/.test(low);
    function add(rule, code) {
      for (var i = 0; i < out.findings.length; i++) if (out.findings[i].rule === rule) return;
      out.findings.push({ rule: rule, cited: code || "", causes: causesFor(rule, low) });
    }
    var codes = out.store === "google-play" ? [] : cited(text);
    codes.forEach(function (c) {
      // "4.3" alone does not say which half, so show both.
      if (c === "4.3") { rules.forEach(function (r) { if (r.code.indexOf("4.3(") === 0) add(r, c); }); return; }
      var r = ruleFor(c, rules);
      if (r) add(r, c); else out.unlisted.push(c);
    });
    if (codes.length) { out.how = "cited"; out.store = "app-store"; return out; }
    var scored = rules
      .filter(function (r) { return !out.store || r.store === out.store; })
      .map(function (r, i) { return { rule: r, i: i, score: r.phrases.reduce(function (n, p) { return n + (hasWord(low, p[0]) ? p[1] : 0); }, 0) }; })
      .filter(function (s) { return s.score >= 3; })
      .sort(function (a, b) { return b.score - a.score || a.i - b.i; })
      .slice(0, 3);
    scored.forEach(function (s) { add(s.rule, ""); });
    out.how = scored.length ? "wording" : low.length < 25 ? "short" : "none";
    return out;
  }

  // Two guides at most. One about the exact sub-rule cited goes first: 5.1.1(v), 2.3.10.
  function guidesFor(f) {
    var exact = f.rule.guides.filter(function (g) { return f.cited && g.section === f.cited; });
    return exact.concat(f.rule.guides.filter(function (g) { return exact.indexOf(g) < 0; })).slice(0, 2);
  }

  function render(doc, box, res, up) {
    function el(tag, text, cls) { var e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
    function link(text, path) { var a = el("a", text); a.setAttribute("href", up + path); return a; }
    function para(text, cls) { box.appendChild(el("p", text, cls)); }
    box.textContent = "";
    var n = res.findings.length, title =
      res.how === "empty" ? "Paste your notice first" :
      res.how === "short" ? "That is not enough to go on" :
      res.how === "none" ? "No rule we know matches this notice" :
      !n ? "Your notice names a rule we have no page for" :
      n === 1 ? (res.how === "cited" ? "Your notice names one rule" : "The wording points to one rule") :
      (res.how === "cited" ? "Rules to read for your notice: " + n : "The wording could point to " + n + " rules");
    var h = el("h2", title); h.id = "result-title"; h.tabIndex = -1; box.appendChild(h);
    if (res.account) para("This notice seems to be about your developer account, not only one app. The free pages below can still help you read it, but our paid report does not cover account suspensions or terminations.", "notice");
    if (res.how === "empty") para("Copy the whole message from App Store Connect or the Play Console email into the box.");
    if (res.how === "short") para("Paste the whole message, with the line that names the guideline or the policy.");
    if (res.how === "wording") para("We found no guideline number, so this is a guess from the words used. Look for the line in the notice that names the rule, and trust that over this page.");
    res.findings.forEach(function (f) {
      var s = el("div", "", "decoded"); s.appendChild(el("h3", f.rule.name));
      if (f.cited && f.cited !== f.rule.code) s.appendChild(el("p", f.cited === "4.3" ? "Your notice says 4.3 and not which half. Read both." : "Your notice says " + f.cited + ". This is the closest rule we have a page for.", "small"));
      s.appendChild(el("p", f.rule.asks));
      if (f.causes.length) {
        s.appendChild(el("p", "Words in your notice point to:", "label"));
        var ul = el("ul"); f.causes.forEach(function (c) { ul.appendChild(el("li", c)); }); s.appendChild(ul);
      }
      s.appendChild(el("p", "Read next:", "label"));
      var next = el("ul");
      guidesFor(f).forEach(function (g) { var li = el("li"); li.appendChild(link(g.title, g.path)); next.appendChild(li); });
      var li = el("li"); li.appendChild(link("Causes, fixes and what to keep as evidence", f.rule.library)); next.appendChild(li);
      s.appendChild(next); box.appendChild(s);
    });
    if (res.unlisted.length) {
      var p = el("p", "We have no page for " + res.unlisted.join(", ") + ". Read it in ");
      var a = el("a", "Apple's own guidelines"); a.setAttribute("href", "https://developer.apple.com/app-store/review/guidelines/"); p.appendChild(a); p.appendChild(doc.createTextNode(".")); box.appendChild(p);
    }
    if (res.how === "none" || res.how === "short") {
      var t = el("ul");
      [["All the guides, by rule", "guides/"], ["Rejection library: 26 rules in plain words", "library/"], ["Checklist for any notice", "checklist/"]].forEach(function (x) { var i = el("li"); i.appendChild(link(x[0], x[1])); t.appendChild(i); });
      box.appendChild(t);
    }
    box.hidden = false;
    h.focus();
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { decode: decode, cited: cited, guidesFor: guidesFor, render: render };
  if (root && root.document) {
    var doc = root.document, run = function () {
      var form = doc.getElementById("decoder"), box = doc.getElementById("result"), area = doc.getElementById("notice");
      if (!form) return;
      form.hidden = false;
      form.addEventListener("submit", function (e) { e.preventDefault(); render(doc, box, decode(area.value, root.ARR_RULES || []), "../../"); });
      doc.getElementById("clear").addEventListener("click", function () { area.value = ""; box.textContent = ""; box.hidden = true; area.focus(); });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }
})(typeof window !== "undefined" ? window : null);
