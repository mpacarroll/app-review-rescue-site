// Paywall check for App Store Guideline 3.1.2 (hq#2783). Runs in the page only:
// nothing typed here is sent or stored. The functions at the top hold the logic and
// are tested in tests/hq-2783-paywall-check.test.js.
(function (root) {
  "use strict";

  // The sample app is made up.
  var SAMPLE = { title: "Sample Trails Plus", full: "$59.99", month: "$5.00" };

  // One entry per rule on the page, in page order. "apple" is a line in Apple's text.
  // "practice" is our advice.
  var RULES = [
    { id: "title", group: "apple", name: "subscription name" },
    { id: "length", group: "apple", name: "subscription length" },
    { id: "gets", group: "apple", name: "what you get" },
    { id: "full", group: "apple", name: "full price" },
    { id: "largest", group: "apple", name: "billed amount as the largest price" },
    { id: "trialLength", group: "apple", name: "trial length" },
    { id: "trialAfter", group: "apple", name: "price after the trial" },
    { id: "restore", group: "apple", name: "restore or sign in" },
    { id: "terms", group: "apple", name: "terms link in the app" },
    { id: "privacy", group: "apple", name: "privacy link in the app" },
    { id: "listingTerms", group: "apple", name: "terms link in the listing" },
    { id: "listingPrivacy", group: "apple", name: "privacy link in the listing" },
    { id: "renews", group: "practice", name: "renewal line" },
    { id: "cancel", group: "practice", name: "where to cancel" },
    { id: "close", group: "practice", name: "close button" }
  ];

  // price: "full" | "full-first" | "month-first" | "month"
  function finished() {
    return {
      price: "full-first", trial: true, title: true, length: true, gets: true,
      trialLength: true, trialAfter: true, restore: true, terms: true, privacy: true,
      listingTerms: true, listingPrivacy: true, renews: true, cancel: true, close: true
    };
  }

  function withGaps() {
    var s = finished();
    s.price = "month-first";
    s.trialAfter = s.restore = s.terms = s.listingTerms = s.renews = s.cancel = false;
    return s;
  }

  function evaluate(s) {
    var out = {};
    RULES.forEach(function (r) { out[r.id] = s[r.id] ? "met" : "missing"; });
    out.full = s.price === "month" ? "missing" : "met";
    out.largest = s.price === "full" || s.price === "full-first" ? "met" : "missing";
    if (!s.trial) {
      out.trialLength = out.trialAfter = "na";
    } else if (s.price === "month") {
      // The line then names the per-month figure, which is not what is charged.
      out.trialAfter = "missing";
    }
    return out;
  }

  function join(names) {
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  function summary(result) {
    function pick(group, status) {
      return RULES.filter(function (r) { return r.group === group && result[r.id] === status; });
    }
    var missing = pick("apple", "missing");
    var met = pick("apple", "met").length;
    var tips = pick("practice", "missing");
    var names = function (list) { return join(list.map(function (r) { return r.name; })); };
    return {
      count: met + " of Apple's " + (met + missing.length) + " points shown",
      missing: missing.length ? "Missing: " + names(missing) + "." : "Nothing on this list is missing. That is not a promise of approval.",
      tips: tips.length ? "Good practice left out: " + names(tips) + "." : ""
    };
  }

  // The words on the drawn screen. An empty string means the part is not drawn.
  function screen(s) {
    var full = SAMPLE.full + (s.length ? " per year" : "");
    var month = SAMPLE.month + " per month";
    var big = full, small = "";
    if (s.price === "full-first") small = "About " + month;
    if (s.price === "month-first") { big = month; small = "Billed as " + full; }
    if (s.price === "month") big = month;
    var after = s.price === "month" ? month : full;
    var trial = "";
    if (s.trial) {
      trial = s.trialLength ? "Free for 7 days" : "Start with a free trial";
      if (s.trialAfter) trial += ", then " + after;
      trial += ".";
    }
    var renews = "";
    if (s.renews) renews = (s.trial ? "Payment starts automatically when the trial ends. " : "") + "Renews automatically until you cancel.";
    return {
      title: s.title ? SAMPLE.title : "Go further",
      length: s.length ? "1-year subscription" : "",
      big: big, small: small, trial: trial,
      button: s.trial ? "Start free trial" : "Subscribe",
      renews: renews,
      cancel: s.cancel ? "Cancel any time from Settings in this app." : ""
    };
  }

  // Lengths in Schedule 2, section 3.8(a). months is null for a week.
  var PERIODS = {
    week: { months: null, per: "per week", name: "1-week" },
    month: { months: 1, per: "per month", name: "1-month" },
    month2: { months: 2, per: "every 2 months", name: "2-month" },
    month3: { months: 3, per: "every 3 months", name: "3-month" },
    month6: { months: 6, per: "every 6 months", name: "6-month" },
    year: { months: 12, per: "per year", name: "1-year" }
  };
  // Free trial lengths App Store Connect offers.
  var TRIALS = {
    none: null, day3: [3, "day"], week1: [1, "week"], week2: [2, "week"], month1: [1, "month"],
    month2: [2, "month"], month3: [3, "month"], month6: [6, "month"], year1: [1, "year"]
  };

  function digits(currency) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).resolvedOptions().maximumFractionDigits;
  }

  function money(minor, currency) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency })
      .format(minor / Math.pow(10, digits(currency))).replace(/\u00a0/g, " ");
  }

  // Returns { minor } in the currency's smallest unit, or { error }.
  function parsePrice(text, currency) {
    var t = String(text == null ? "" : text).trim().replace(/^\.(?=\d)/, "0.");
    if (!t) return { error: "Enter a price, such as 59.99." };
    if (/^-/.test(t)) return { error: "Enter a price above zero." };
    if (/^\d+,\d{1,2}$/.test(t)) return { error: "Use a period before the cents, such as " + t.replace(",", ".") + "." };
    if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(t)) return { error: "Use numbers only, such as 59.99. Pick the currency in its own menu." };
    var parts = t.replace(/,/g, "").split(".");
    var d = digits(currency);
    var cents = parts[1] || "";
    if (cents.length > d) {
      return { error: d === 0 ? currency + " prices have no decimals. Enter a whole number." : "Use at most " + d + " digits after the period." };
    }
    while (cents.length < d) cents += "0";
    var minor = parseInt(parts[0] + cents, 10);
    if (!minor) return { error: "Enter a price above zero." };
    if (minor > 1e11) return { error: "That price is too large. Check the number." };
    return { minor: minor };
  }

  // Equivalent price for one month, rounded to the nearest smallest unit.
  // A week is counted as 52 weeks in 12 months.
  function monthly(minor, periodId) {
    var m = PERIODS[periodId].months;
    var num = m ? minor : minor * 52;
    var den = m || 12;
    return { minor: Math.floor((2 * num + den) / (2 * den)), exact: num % den === 0 };
  }

  function trialWords(id) {
    var t = TRIALS[id];
    if (!t) return null;
    return { long: t[0] + " " + t[1] + (t[0] === 1 ? "" : "s"), adjective: t[0] + "-" + t[1] };
  }

  function checkUrl(text) {
    var t = String(text || "").trim();
    if (!t) return { url: "" };
    try {
      var u = new URL(t);
      if (u.protocol === "https:" && u.hostname.indexOf(".") > 0 && !/\s/.test(t)) return { url: t };
    } catch (e) { /* falls through to the message */ }
    return { error: "Enter a full address that starts with https://" };
  }

  function disclosure(input) {
    var price = parsePrice(input.price, input.currency);
    var terms = checkUrl(input.terms);
    var privacy = checkUrl(input.privacy);
    var errors = {};
    if (price.error) errors.price = price.error;
    if (terms.error) errors.terms = terms.error;
    if (privacy.error) errors.privacy = privacy.error;
    if (Object.keys(errors).length) return { errors: errors };

    var p = PERIODS[input.period];
    var trial = trialWords(input.trial);
    var name = String(input.name || "").trim() || "[Subscription name]";
    var gets = String(input.gets || "").trim().replace(/\.+$/, "") || "[What people get]";
    var billed = money(price.minor, input.currency) + " " + p.per;
    var out = {
      errors: null,
      heading: name + "\n" + p.name + " subscription\n" + gets,
      price: billed,
      breakdown: "", math: "",
      trial: trial ? "Free for " + trial.long + ", then " + billed + "." : "",
      renewal: (trial ? "When the free trial ends, payment starts automatically. " : "") +
        "Your subscription renews automatically at " + billed + " until you cancel. [Say where to cancel.]",
      links: "Restore Purchases\nTerms of Use\nPrivacy Policy"
    };
    var m = monthly(price.minor, input.period);
    if (input.period !== "month" && m.minor > 0) {
      var each = money(m.minor, input.currency);
      out.breakdown = (m.exact ? "Equal to " : "About ") + each + " per month";
      out.math = "How we got it: " + money(price.minor, input.currency) +
        (p.months ? " divided by " + p.months + " months" : " times 52 weeks, divided by 12 months") +
        (m.exact ? " is " + each + "." : ", rounded to " + each + ".");
    }
    out.listing = name + " is a " + p.name + " auto-renewing subscription. It includes: " + gets + ".\n" +
      "Price: " + billed + "." + (trial ? " New subscribers who qualify get a " + trial.adjective + " free trial first." : "") + "\n" +
      "It renews automatically until you cancel.\n" +
      "Terms of Use: " + (terms.url || "[Terms of Use address]") + "\n" +
      "Privacy Policy: " + (privacy.url || "[Privacy Policy address]");
    out.status = "Lines ready for " + billed + (trial ? " with a " + trial.adjective + " free trial." : " with no free trial.");
    return out;
  }

  var api = {
    RULES: RULES, PERIODS: PERIODS, TRIALS: TRIALS, finished: finished, withGaps: withGaps, evaluate: evaluate,
    summary: summary, screen: screen, parsePrice: parsePrice, monthly: monthly, money: money,
    trialWords: trialWords, checkUrl: checkUrl, disclosure: disclosure
  };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  var doc = root.document;
  function $(id) { return doc.getElementById(id); }

  function setText(id, text) {
    var el = $(id);
    el.textContent = text;
    el.hidden = !text;
  }

  function startSample() {
    var form = $("pw-switches");
    var boxes = form.querySelectorAll("input[data-part]");
    var radios = form.querySelectorAll("input[name='pw-price']");
    var WORDS = { met: "Shown", missing: "Missing", na: "Not needed, no trial" };

    function read() {
      var s = {};
      boxes.forEach(function (b) { s[b.dataset.part] = b.checked; });
      radios.forEach(function (r) { if (r.checked) s.price = r.value; });
      return s;
    }

    function write(s) {
      boxes.forEach(function (b) { b.checked = s[b.dataset.part]; });
      radios.forEach(function (r) { r.checked = r.value === s.price; });
    }

    function draw() {
      var s = read();
      var result = evaluate(s);
      form.querySelectorAll("[data-trial-only]").forEach(function (b) { b.disabled = !s.trial; });
      RULES.forEach(function (r) {
        var tag = $("pw-status-" + r.id);
        tag.textContent = r.group === "practice" && result[r.id] === "missing" ? "Left out" : WORDS[result[r.id]];
        tag.className = "pw-status pw-" + (r.group === "practice" && result[r.id] === "missing" ? "na" : result[r.id]);
      });
      var words = screen(s);
      ["title", "length", "big", "small", "trial", "button", "renews", "cancel"].forEach(function (k) { setText("pw-s-" + k, words[k]); });
      ["gets", "restore", "terms", "privacy", "close", "listingTerms", "listingPrivacy"].forEach(function (k) { $("pw-s-" + k).hidden = !s[k]; });
      $("pw-s-nolisting").hidden = s.listingTerms || s.listingPrivacy;
      var sum = summary(result);
      $("pw-count").textContent = sum.count;
      $("pw-missing").textContent = sum.missing;
      setText("pw-tips", sum.tips);
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.addEventListener("change", draw);
    $("pw-finished").addEventListener("click", function () { write(finished()); draw(); });
    $("pw-gaps").addEventListener("click", function () { write(withGaps()); draw(); });
    // Some browsers restore old choices on reload, so read what is there.
    form.querySelectorAll("input, button").forEach(function (el) { el.disabled = false; });
    $("pw-summary").hidden = false;
    draw();
  }

  function copy(text) {
    if (root.navigator.clipboard && root.isSecureContext) return root.navigator.clipboard.writeText(text);
    return Promise.reject(new Error("no clipboard"));
  }

  function startLines() {
    var form = $("pw-own");
    var fields = ["name", "gets", "price", "currency", "period", "trial", "terms", "privacy"];
    var timer = 0;

    function update() {
      var input = {};
      fields.forEach(function (f) { input[f] = $("pw-" + f).value; });
      var out = disclosure(input);
      var errors = out.errors || {};
      ["price", "terms", "privacy"].forEach(function (f) {
        setText("pw-" + f + "-error", errors[f] || "");
        if (errors[f]) $("pw-" + f).setAttribute("aria-invalid", "true");
        else $("pw-" + f).removeAttribute("aria-invalid");
      });
      $("pw-lines").hidden = !!out.errors;
      if (!out.errors) {
        ["heading", "price", "breakdown", "trial", "renewal", "links", "listing"].forEach(function (k) {
          $("pw-o-" + k).textContent = out[k];
          $("pw-row-" + k).hidden = !out[k];
        });
        $("pw-o-math").textContent = out.math;
      }
      root.clearTimeout(timer);
      timer = root.setTimeout(function () {
        $("pw-own-status").textContent = out.errors ? "Fix the marked field to see the lines." : out.status;
      }, 500);
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    $("pw-lines").addEventListener("click", function (e) {
      var button = e.target.closest("button[data-copy]");
      if (!button) return;
      var source = $(button.dataset.copy);
      copy(source.textContent).then(function () {
        $("pw-copy-status").textContent = button.dataset.name + " copied.";
      }, function () {
        root.getSelection().selectAllChildren(source);
        $("pw-copy-status").textContent = "Your browser blocked copying. The text is selected, so copy it from here.";
      });
    });
    form.hidden = false;
    update();
  }

  startSample();
  startLines();
})(typeof window === "undefined" ? globalThis : window);
