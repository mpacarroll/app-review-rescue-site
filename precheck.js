// Pre-submission check (hq#2728). Counts the ticks and lists what is left, in this browser.
// It makes no request. The ticks are kept only in localStorage, under one key, and the
// Clear button removes it. Items come from precheck-items.js; the labels are in the HTML.
(function (root) {
  "use strict";

  var KEY = "arr.precheck.v1", SHOW = 5;

  function applies(item, has) { return (!item.needs || has[item.needs] !== false) && (!item.under || has[item.under] !== false); }

  // state: { has: { account: false }, done: ["no-crash"] }. A part of the app that is not
  // mentioned counts as there, so nothing is skipped by accident.
  function score(items, state) {
    var asked = items.filter(function (x) { return applies(x, state.has); });
    var left = asked.filter(function (x) { return state.done.indexOf(x.id) < 0; });
    var first = left.filter(function (x) { return x.first; });
    var done = asked.length - left.length;
    return {
      total: asked.length,
      done: done,
      // Rounded down, so 100 means every box.
      percent: asked.length ? Math.floor((done / asked.length) * 100) : 0,
      first: first,
      left: first.concat(left.filter(function (x) { return !x.first; })),
      level: !left.length ? "all" : !done ? "none" : first.length ? "first" : "nearly"
    };
  }

  // Saved text back to a state. Anything unknown or broken is dropped, never trusted.
  function parse(raw, items) {
    var out = { has: {}, done: [] }, data;
    try { data = JSON.parse(raw); } catch (e) { return out; }
    if (!data || typeof data !== "object") return out;
    items.forEach(function (x) {
      if (x.needs && data.has && data.has[x.needs] === false) out.has[x.needs] = false;
      if (Array.isArray(data.done) && data.done.indexOf(x.id) >= 0) out.done.push(x.id);
    });
    return out;
  }

  function words(s) {
    var n = s.left.length, f = s.first.length;
    if (s.level === "all") return ["Every box is ticked", "That is a good start, and not a promise. Only Apple decides. Send the build you just checked, and not a newer one."];
    if (s.level === "none") return ["Nothing ticked yet", "Go through the list above. These are the ones to start with:"];
    if (s.level === "first") return [f === 1 ? "1 thing to fix first" : f + " things to fix first", "We put these at the top because they are the ones that tend to stop a review. That order is our judgment, not Apple's."];
    return [n === 1 ? "1 box left" : n + " boxes left", "The big ones are done. Finish these before you submit:"];
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { KEY: KEY, SHOW: SHOW, score: score, parse: parse, words: words };
  if (!root || !root.document) return;

  var doc = root.document;
  function run() {
    var form = doc.getElementById("precheck"), items = root.ARR_CHECK || [];
    if (!form || !items.length) return;
    var el = function (id) { return doc.getElementById(id); };
    var boxes = Array.prototype.slice.call(form.querySelectorAll("input[data-item]"));
    var toggles = Array.prototype.slice.call(form.querySelectorAll("input[data-has]"));
    var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

    function load() { try { return root.localStorage.getItem(KEY); } catch (e) { return null; } }
    function save(state) {
      try { root.localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
    }
    function read() {
      var s = { has: {}, done: [] };
      toggles.forEach(function (t) { if (!t.checked) s.has[t.getAttribute("data-has")] = false; });
      boxes.forEach(function (b) { if (b.checked) s.done.push(b.getAttribute("data-item")); });
      return s;
    }
    function fill(state) {
      toggles.forEach(function (t) { t.checked = state.has[t.getAttribute("data-has")] !== false; });
      boxes.forEach(function (b) { b.checked = state.done.indexOf(b.getAttribute("data-item")) >= 0; });
    }
    function draw() {
      var state = read(), s = score(items, state), w = words(s), list = el("left");
      boxes.forEach(function (b, i) { b.closest("li").hidden = !applies(items[i], state.has); });
      each(form.querySelectorAll("[data-under]"), function (row) { row.hidden = state.has[row.getAttribute("data-under")] === false; });
      each(form.querySelectorAll("[data-group]"), function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
      el("tally").textContent = s.done + " of " + s.total + " ticked";
      el("score").textContent = s.percent + "%";
      el("score-of").textContent = s.done + " of " + s.total + " boxes ticked";
      el("bar").value = s.done; el("bar").max = s.total;
      el("result-title").textContent = w[0];
      el("result-text").textContent = w[1];
      list.textContent = "";
      s.left.slice(0, SHOW).forEach(function (x) {
        var li = doc.createElement("li"), a = doc.createElement("a");
        a.textContent = "Why, and how to check";
        a.setAttribute("href", "../../guides/before-you-submit-app-store/#" + x.id);
        a.setAttribute("aria-label", "Why, and how to check: " + x.fix);
        li.appendChild(doc.createTextNode(x.fix + " ")); li.appendChild(a); list.appendChild(li);
      });
      list.hidden = !s.left.length;
      var more = s.left.length - SHOW;
      el("left-more").hidden = more <= 0;
      el("left-more").textContent = more > 0 ? "And " + more + " more without a tick in the list above." : "";
    }

    fill(parse(load(), items));
    draw();
    form.addEventListener("change", function () {
      draw();
      el("not-saved").hidden = save(read());
    });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    el("clear").addEventListener("click", function () {
      if (!root.confirm("Clear every tick and start again?")) return;
      try { root.localStorage.removeItem(KEY); } catch (e) { /* nothing was kept */ }
      fill({ has: {}, done: [] }); draw();
    });
    // The same page open in another tab.
    root.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) { fill(parse(load(), items)); draw(); } });
    each(doc.querySelectorAll("[data-needs-js]"), function (x) { x.hidden = false; });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
})(typeof window !== "undefined" ? window : null);
