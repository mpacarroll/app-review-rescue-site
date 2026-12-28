// The form and the results for the launch date planner (hq#2780). Nothing is sent or stored.
(function () {
  "use strict";

  var P = window.LaunchPlan;
  var form = document.getElementById("planner");
  if (!P || !form) return;
  var byId = function (id) { return document.getElementById(id); };
  var NUMBERS = ["review", "fix", "ready", "release"];
  var results = byId("results");
  var error = byId("form-error");
  var current = null;
  var shown = false;
  var store = "apple";
  var reviewFor = { apple: P.DEFAULTS.apple.review, google: P.DEFAULTS.google.review };

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  // A browser can bring back old form values after Back or a reload, later than this
  // script runs. The review days it brings back belong to the store it brings back.
  function readStore() {
    var now = byId("store-google").checked ? "google" : "apple";
    if (now !== store) reviewFor[now] = byId("review").value;
    store = now;
    byId("method-field").hidden = store !== "apple";
  }

  function options() {
    readStore();
    var o = { store: store, weekends: byId("weekends").checked, report: byId("report").checked, method: byId("method").value };
    if (store !== "apple") o.method = "manual";
    NUMBERS.forEach(function (key) {
      var raw = byId(key).value.trim();
      o[key] = /^\d+$/.test(raw) ? Number(raw) : null;
    });
    return o;
  }

  function clearError() {
    error.hidden = true;
    error.textContent = "";
    ["launch"].concat(NUMBERS).forEach(function (key) { byId(key).removeAttribute("aria-invalid"); });
  }

  function verdict(r, o) {
    var days = function (n) { return P.plural(n, "day"); };
    if (r.fit === "room") {
      var late = r.dates.ready < r.today;
      return {
        title: late ? "It fits, but preparation starts now" : "There is room for one rejection",
        text: (r.spare === 0 ? "The first submission is due today." : "You have " + days(r.spare) + " until the first submission.") +
          (late ? " The date to have your demo account and notes ready has already passed, so do those first." : "") +
          " This holds only if reviews and fixes stay inside your numbers.",
        close: late || r.spare === 0
      };
    }
    if (r.fit === "single") return {
      title: "No room for a rejection",
      text: "By your numbers there is time for one review, and nothing to spare if it is rejected. " +
        (r.spare < 0 ? "The last working day to submit was " + P.show(r.dates.last) + ", so submit today." :
          r.spare === 0 ? "Today is the last day to submit." : "The last day to submit is " + P.show(r.dates.last) + ".") +
        " Here is what is still possible.",
      close: true
    };
    return {
      title: "The last day to submit has passed",
      text: "By your numbers it was " + P.show(r.dates.last) + ". A review can finish sooner than you allowed, but no one can promise that. Here is what is still possible.",
      close: true
    };
  }

  function link(li, before, href, label, after) {
    li.append(before);
    var a = el("a", label);
    a.href = href;
    li.append(a, after);
  }

  function possible(r, o) {
    var list = byId("possible-list");
    list.textContent = "";
    var add = function () { return list.appendChild(el("li")); };
    if (r.fit === "room") {
      add().append("Test the demo account and write the review notes today, then submit by " + P.show(r.dates.first) + ".");
    } else if (r.fit === "single") {
      add().append("Submit as soon as the build is finished. Every day earlier is a day back if it is rejected.");
    } else {
      add().append("Submit now if the build is finished. If one review takes your full allowance and passes, the earliest launch is " + P.show(r.oneReview) + ".");
    }
    if (r.fit !== "room") add().append("Announce the date only after the version is approved.");
    if (o.store === "apple" && r.fit !== "room") {
      link(add(), "Ask Apple for a faster review if you qualify. Apple says you ", "https://developer.apple.com/distribute/app-review/", "can request one for extenuating circumstances", ", such as a critical bug fix or an event you are directly associated with. It is a request, not a right.");
    }
    if (r.earliest > r.dates.launch) {
      add().append("Move the launch. " + P.show(r.earliest) + " is the first date with room for preparation, one rejection and one resubmission.");
    }
    byId("use-earliest").hidden = !(r.earliest > r.dates.launch);
    byId("use-earliest").textContent = "Use " + P.show(r.earliest);
    byId("guides-apple").hidden = o.store !== "apple";
    byId("guides-google").hidden = o.store !== "google";
  }

  function draw(r, o) {
    var v = verdict(r, o);
    byId("result-title").textContent = v.title;
    byId("result-text").textContent = v.text;
    byId("possible").hidden = !v.close;
    if (v.close) possible(r, o);
    byId("holiday-note").hidden = !r.holidays;

    var list = byId("steps");
    list.textContent = "";
    var left = 0;
    r.steps.forEach(function (s) {
      var gone = s.date < r.today;
      if (!gone) left += 1;
      var li = el("li", "", gone ? "gone" : s.id === "launch" ? "goal" : "");
      var when = el("p", "", "when");
      var time = el("time", P.show(s.date));
      time.dateTime = P.iso(s.date);
      when.append(time);
      if (gone) when.append(" ", el("span", "Passed", "flag"));
      else if (s.date === r.today) when.append(" ", el("span", "Today", "flag"));
      li.append(when, el("h3", s.title), el("p", s.text, "small"));
      list.append(li);
    });
    var out = r.steps.length - left;
    byId("calendar-note").textContent = P.plural(left, "all-day event") + ", made in your browser." +
      (out ? " " + P.plural(out, "date") + " already passed and " + (out === 1 ? "is" : "are") + " left out." : "");
  }

  function run(moveFocus) {
    clearError();
    var o = options();
    var r = P.plan(P.parse(byId("launch").value), o, P.today());
    byId("download-status").textContent = "";
    byId("result-say").textContent = "";
    if (r.error) {
      current = null;
      results.hidden = true;
      error.textContent = r.error.text;
      error.hidden = false;
      var field = byId(r.error.field);
      field.setAttribute("aria-invalid", "true");
      if (moveFocus) {
        if (field.closest("details")) field.closest("details").open = true;
        field.focus();
      }
      return;
    }
    current = r;
    draw(r, o);
    results.hidden = false;
    shown = true;
    // After the button, focus moves to the heading. After a change to a number it stays put,
    // so a screen reader is told the new verdict instead.
    byId("result-say").textContent = moveFocus ? "" : byId("result-title").textContent + ". " + byId("result-text").textContent;
    if (moveFocus) byId("result-title").focus();
  }

  function setStore() {
    reviewFor[store] = byId("review").value;
    store = byId("store-google").checked ? "google" : "apple";
    byId("review").value = reviewFor[store];
    byId("method-field").hidden = store !== "apple";
  }

  form.addEventListener("submit", function (event) { event.preventDefault(); run(true); });
  form.addEventListener("change", function (event) {
    byId("reset-status").textContent = "";
    if (event.target.name === "store") setStore();
    if (shown && event.target.id !== "app-name") run(false);
  });

  byId("reset").addEventListener("click", function () {
    reviewFor = { apple: P.DEFAULTS.apple.review, google: P.DEFAULTS.google.review };
    NUMBERS.forEach(function (key) { byId(key).value = P.DEFAULTS[store][key]; });
    byId("weekends").checked = false;
    if (shown) run(false);
    byId("reset-status").textContent = "Starting numbers are back.";
  });

  byId("use-earliest").addEventListener("click", function () {
    if (!current) return;
    byId("launch").value = P.iso(current.earliest);
    run(true);
  });

  byId("download").addEventListener("click", function () {
    // Work it out again, in case the page was left open past midnight.
    run(false);
    if (!current) { error.scrollIntoView({ block: "center" }); return; }
    var name = byId("app-name").value.trim();
    var url = URL.createObjectURL(new Blob([P.calendar(current, name)], { type: "text/calendar;charset=utf-8" }));
    var a = el("a");
    a.href = url;
    a.download = "launch-plan-" + P.iso(current.dates.launch) + ".ics";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    byId("download-status").textContent = "Calendar file made. Open it to add the dates to your calendar.";
  });

  readStore();
  window.addEventListener("pageshow", readStore);
  byId("planner-app").hidden = false;
})();
