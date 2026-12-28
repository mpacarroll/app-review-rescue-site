// Rejection notice decoder (hq#2726). Reads the pasted notice in this browser, matches it
// against decoder-rules.js and shows the likely rules. It makes no request and keeps nothing.
// The notice is only ever written back with textContent, never as HTML.
(function (root) {
  "use strict";

  function clean(text) {
    return String(text || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, "-").replace(/\u00a0/g, " ").replace(/\*\*|__/g, "");
  }

  // A code: 4.3, 5.1.1(v), and the short forms people type, 4.3a and 5.1.1v.
  var SUB = "(?:[a-z]|i{2,3}|iv|vi{1,3}|ix)", CODE = "[1-5]\\.\\d{1,2}(?:\\.\\d{1,2})?(?:(?:\\s?\\(" + SUB + "\\)){1,2}|(?:[a-h]|i{1,3}|iv|vi{0,3}|ix)(?![a-z0-9]))?";
  // "Guideline" in English, with the usual slip, and in the languages with a known word for it.
  var WORD = "(?:guide?lines?|directri(?:z|ces)|richtlinien?|r[e\u00e8]gles?|diretriz(?:es)?|linea guida|\u30ac\u30a4\u30c9\u30e9\u30a4\u30f3)";
  var NAMED = "(?:^|[^a-z\u00c0-\u024f])" + WORD + "[\\s:#]*(?:(?:no\\.?|number)\\s*)?";
  var JOIN = "(?:\\s*(?:,|;|&|\\/|as well as|and|or))+\\s*";
  // Apple's older notices: "4. 3 Design: Spam" and "2.3.10 Performance: Accurate Metadata".
  var OLD = "^[ \\t*\\u2022-]*([1-5]\\.\\s?\\d{1,2}(?:\\.\\d{1,2})?)\\s+(?:safety|performance|business|design|legal)\\s*[:-]";

  // Codes the notice cites: "Guideline 4.3(a)", "Guidelines 2.1, 3.1.1, and 5.1.2", "rule 5.1.1(v)".
  // A number alone counts only at the start of a line and before a dash or the line's end,
  // so "iOS 18.2" and "version 2.1.0" are never read as rules. "Section 4.8" counts only
  // when it is a section of the guidelines, because agreements have sections too.
  function cited(text) {
    var out = [], m;
    function add(c) {
      var m = /^([\d.]+)\(?([a-z]+)?/i.exec(c.replace(/\s/g, ""));
      var x = m[1] + (m[2] ? "(" + m[2].toLowerCase() + ")" : "");
      if (out.indexOf(x) < 0) out.push(x);
      return m;
    }
    // "2.1, 3.1.1, and 5.1.2", and "4.3(a) and (b)", where the second half has no number.
    var item = "(" + CODE + "(?:" + JOIN + "(?:" + WORD + "\\s+)?(?:" + CODE + "|\\(" + SUB + "\\)))*)(?![\\d.]*\\d)";
    function addList(list) {
      var last = null;
      (list.match(new RegExp(CODE + "|\\(" + SUB + "\\)", "gi")) || []).forEach(function (c) {
        if (c.charAt(0) !== "(") last = add(c);
        else if (last && last[2]) add(last[1] + c);
      });
    }
    var list = new RegExp(NAMED + item, "gim");
    while ((m = list.exec(text))) addList(m[1]);
    var other = new RegExp("\\b(rules?|sections?)\\s*:?\\s+" + item + "([^.\\n]{0,60})", "gi");
    while ((m = other.exec(text))) {
      var ours = /^\s*(?:of|in) (?:the |apple's )?(?:app (?:store|review) )*(?:review )?guidelines/i.test(m[3]);
      if (ours || (/^rule/i.test(m[1]) && !/^\s*(?:of|in|under) (?!app)/i.test(m[3]))) addList(m[2]);
    }
    var rejected = new RegExp("\\breject\\w*\\b[^.\\n]{0,20}\\b(?:for|under) (" + CODE + ")(?![\\d.]*\\d)", "gi");
    // With no word for "guideline", only a number with its letter is clear enough: "rejected for 4.3a".
    while ((m = rejected.exec(text))) if (/[a-z]/i.test(m[1])) add(m[1]);
    [new RegExp("^[ \\t*\\u2022-]*(" + CODE + ")(?=\\s*(?:-|:|$))", "gim"), new RegExp(OLD, "gim")].forEach(function (alone) {
      while ((m = alone.exec(text))) add(m[1]);
    });
    // A link to one rule on Apple's page, when nothing else names a rule.
    m = !out.length && new RegExp("review\\/guidelines\\/?#(" + CODE + ")(?![\\d.]*\\d)", "i").exec(text);
    if (m) add(m[1]);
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
    var words = text.replace(/google play app review/g, "google play");
    var apple = /app store connect|app review|testflight|resolution center|\bapple\b|\b(?:ios|ipados) \d/.test(words) || new RegExp(NAMED + "\\d", "m").test(text) || new RegExp(OLD, "m").test(text);
    var play = /google play|play console|\bapk\b|version code|package name|data safety/.test(text);
    return apple === play ? "" : apple ? "app-store" : "google-play";
  }

  function causesFor(rule, text) {
    // A rule number is not a cause: 5.1.1(ii) is about more than one thing. Nor is the rule's
    // own title: every 2.3 notice says "Accurate Metadata".
    text = text.replace(/([-:]\s*)(?:accurate metadata|in-app purchase|intellectual property)(?=\s|$)/g, "$1");
    return rule.causes
      .map(function (c, i) { return { text: c.text, i: i, hits: c.signals.filter(function (s) { return !/^\d+\.\d/.test(s) && hasWord(text, s); }).length }; })
      .filter(function (c) { return c.hits > 0; })
      .sort(function (a, b) { return b.hits - a.hits || a.i - b.i; })
      .slice(0, 2)
      .map(function (c) { return c.text; });
  }

  // "Your app is now live" is good news, even when it names the Data safety section.
  function goodNews(text) {
    return /\b(?:has been|is|was) approved\b|\b(?:is|are) now (?:live|available)\b/.test(text) &&
      !/reject|not (?:been )?(?:approved|compl|meet|follow)|n't|violat|issue|unable|remov|suspend|terminat|however|\bbut\b|\bmust\b/.test(text);
  }

  /** { how: "empty" | "short" | "cited" | "wording" | "approved" | "none", store, findings, unlisted, account } */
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
    if (goodNews(low)) { out.how = "approved"; return out; }
    // A phrase is [words, points, unless]: it does not count when the "unless" words are there too.
    var scored = rules
      .filter(function (r) { return !out.store || r.store === out.store; })
      .map(function (r, i) { return { rule: r, i: i, score: r.phrases.reduce(function (n, p) { return n + (hasWord(low, p[0]) && !(p[2] && hasWord(low, p[2])) ? p[1] : 0); }, 0) }; })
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
      res.how === "approved" ? "This does not read like a rejection" :
      res.how === "none" ? "No rule we know matches this notice" :
      !n ? "Your notice names a rule we have no page for" :
      n === 1 ? (res.how === "cited" ? "Your notice names one rule" : "The wording points to one rule") :
      (res.how === "cited" ? "Rules to read for your notice: " + n : "The wording could point to " + n + " rules");
    var h = el("h2", title); h.id = "result-title"; h.tabIndex = -1; box.appendChild(h);
    if (res.account) para("This notice seems to be about your developer account, not only one app. The free pages below can still help you read it, but our paid report does not cover account suspensions or terminations.", "notice");
    if (res.how === "empty") para("Copy the whole message from App Store Connect or the Play Console email into the box.");
    if (res.how === "short") para("Paste the whole message, with the line that names the guideline or the policy.");
    if (res.how === "approved") para("It seems to say your app is approved or live. If you also have a rejection notice, paste that one.");
    if (res.how === "wording") para("We found no guideline number, so this is a guess from the words used. Look for the line in the notice that names the rule, and trust that over this page.");
    res.findings.forEach(function (f) {
      var s = el("div", "", "decoded"); s.appendChild(el("h3", f.rule.name));
      if (f.cited && f.cited !== f.rule.code) s.appendChild(el("p", f.cited === "4.3" ? "Your notice says 4.3 and not which half. Read both." : f.rule.guides.some(function (g) { return g.section === f.cited; }) ? "Your notice says " + f.cited + ". The first guide below is about exactly that." : "Your notice says " + f.cited + ". This is the closest rule we have a page for.", "small"));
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
      var form = doc.getElementById("decoder"), box = doc.getElementById("result"), area = doc.getElementById("notice"), offer = doc.getElementById("offer");
      if (!form) return;
      form.hidden = false;
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var res = decode(area.value, root.ARR_RULES || []);
        render(doc, box, res, "../../");
        // The paid report comes after the free answer, and never for an account notice, which it does not cover.
        offer.hidden = res.how !== "cited" && res.how !== "wording" || res.account;
      });
      doc.getElementById("clear").addEventListener("click", function () { area.value = ""; box.textContent = ""; box.hidden = true; offer.hidden = true; area.focus(); });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }
})(typeof window !== "undefined" ? window : null);
