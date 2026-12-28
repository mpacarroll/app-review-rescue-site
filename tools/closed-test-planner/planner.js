// The form and the results for the closed test planner (hq#2827). Nothing is sent or stored.
(function () {
  "use strict";

  var P = window.ClosedTestPlan;
  var form = document.getElementById("planner");
  if (!P || !form) return;
  var byId = function (id) { return document.getElementById(id); };
  var MAX_ROWS = 12;
  var rows = byId("groups");
  var error = byId("form-error");
  var results = byId("results");
  var current = null;
  var made = 0;

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function input(row, name, label, type, value) {
    var field = el("div", "", "field");
    var id = name + "-" + made;
    var tag = el("label", label);
    tag.htmlFor = id;
    var box = el("input");
    box.type = type;
    box.id = id;
    box.setAttribute("data-field", name);
    box.setAttribute("aria-describedby", "form-error");
    if (type === "number") { box.min = name === "joined" ? "1" : "0"; box.step = "1"; box.inputMode = "numeric"; }
    box.value = value;
    field.appendChild(tag);
    field.appendChild(box);
    row.appendChild(field);
    return box;
  }

  function addRow(date, joined) {
    made += 1;
    var row = el("fieldset", "", "group");
    row.appendChild(el("legend"));
    var first = input(row, "date", "Date they opted in", "date", date);
    input(row, "joined", "Testers who opted in", "number", joined);
    input(row, "left", "Of these, how many have left", "number", "0");
    var remove = el("button", "Remove", "button-quiet remove");
    remove.type = "button";
    remove.addEventListener("click", function () {
      row.remove();
      relabel();
      stale();
      byId("add").focus();
    });
    row.appendChild(remove);
    rows.appendChild(row);
    relabel();
    return first;
  }

  function relabel() {
    var list = rows.children;
    Array.prototype.forEach.call(list, function (row, i) {
      row.querySelector("legend").textContent = "Group " + (i + 1);
      var remove = row.querySelector(".remove");
      remove.setAttribute("aria-label", "Remove group " + (i + 1));
      remove.hidden = list.length === 1;
    });
    byId("add").disabled = list.length >= MAX_ROWS;
  }

  function number(box) {
    var raw = box.value.trim();
    return /^\d+$/.test(raw) ? Number(raw) : null;
  }

  function read() {
    return Array.prototype.map.call(rows.children, function (row) {
      var get = function (name) { return row.querySelector('[data-field="' + name + '"]'); };
      return { date: P.parse(get("date").value), joined: number(get("joined")), left: number(get("left")) };
    });
  }

  function clearError() {
    error.hidden = true;
    error.textContent = "";
    Array.prototype.forEach.call(form.querySelectorAll("[aria-invalid]"), function (n) { n.removeAttribute("aria-invalid"); });
  }

  // Old dates beside new numbers would be wrong, so any change hides them.
  function stale() {
    clearError();
    results.hidden = true;
    current = null;
  }

  function headline(r) {
    if (!r.enough) return "You need " + P.plural(r.short, "more tester");
    if (r.state === "ready") return "By your numbers, you can apply now";
    return "Earliest day to apply: " + P.show(r.ready);
  }

  function lines(r) {
    if (!r.enough) return [
      "You have " + P.plural(r.total, "tester") + " who stayed in. Google asks for at least 12, so the 14 days have not started.",
      "If the rest opt in on " + P.show(r.soonest) + ", the earliest day to apply is " + P.show(r.ifFilled) + ". Every day you wait moves it by a day."
    ];
    var out = [];
    if (r.state === "ready") out.push("The 14 days ended on " + P.show(r.ready) + ". Check in Play Console that at least 12 testers are still opted in before you apply.");
    else if (r.state === "running") out.push("Your 12th tester opted in on " + P.show(r.full) + ". " + P.plural(r.left, "day") + " to go.");
    else out.push("This plan counts on your 12th tester opting in on " + P.show(r.full) + ". If that slips, the date slips with it.");
    var next = r.fallback === null
      ? "you need a new tester, and 14 days from the day they opt in."
      : r.fallback <= r.today ? "you can still apply, because 14 days with the others ended on " + P.show(r.fallback) + "."
      : "the earliest day becomes " + P.show(r.fallback) + ".";
    if (r.spare === 0) out.push("You have no spare testers. If one of these 12 leaves, " + next);
    else out.push("You have " + P.plural(r.spare, "spare tester") + ". " + (r.spare === 1 ? "One" : "Up to " + r.spare) + " can leave without moving the date. If one more than that leaves, " + next);
    return out;
  }

  function render(r) {
    current = r;
    byId("result-title").textContent = headline(r);
    var text = byId("result-text");
    text.textContent = "";
    lines(r).forEach(function (line) { text.appendChild(el("p", line)); });
    byId("schedule").hidden = !r.enough;
    var list = byId("steps");
    list.textContent = "";
    if (r.enough) r.steps.forEach(function (s) {
      var item = el("li", "", s.date < r.today ? "gone" : "");
      var when = el("p", "Day " + s.day + ": " + P.show(s.date), "when");
      if (s.date === r.today) when.appendChild(el("span", "Today", "flag"));
      if (s.date < r.today) when.appendChild(el("span", "Past", "flag"));
      item.appendChild(when);
      item.appendChild(el("h3", s.title));
      item.appendChild(el("p", s.text));
      list.appendChild(item);
    });
    byId("log-status").textContent = "";
    results.hidden = false;
    byId("result-title").focus();
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearError();
    var r = P.plan(read(), P.today());
    if (r.error) {
      results.hidden = true;
      current = null;
      error.textContent = r.error.text;
      error.hidden = false;
      var box = rows.children[r.error.row].querySelector('[data-field="' + r.error.field + '"]');
      box.setAttribute("aria-invalid", "true");
      box.focus();
      return;
    }
    render(r);
  });
  form.addEventListener("input", stale);
  byId("add").addEventListener("click", function () { stale(); addRow("", "").focus(); });

  function save(name, type, text) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var link = el("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  byId("log").addEventListener("click", function () {
    if (!current || !current.enough) return;
    save("closed-test-log.csv", "text/csv;charset=utf-8", P.logCsv(current));
    byId("log-status").textContent = "Saved as closed-test-log.csv. It opens in any spreadsheet.";
  });

  // The answers form, in the order Google's page lists the questions.
  var answers = byId("answers");
  P.QUESTIONS.forEach(function (part, i) {
    var set = el("fieldset");
    set.appendChild(el("legend", "Part " + (i + 1) + ": " + part.part));
    part.items.forEach(function (q) {
      var field = el("div", "", "field");
      var label = el("label", q[1]);
      label.htmlFor = "q-" + q[0];
      var hint = el("span", q[2], "hint");
      hint.id = "hint-" + q[0];
      var box = el("textarea");
      box.id = "q-" + q[0];
      box.rows = 3;
      box.setAttribute("aria-describedby", hint.id);
      field.appendChild(label);
      field.appendChild(hint);
      field.appendChild(box);
      set.appendChild(field);
    });
    byId("questions").appendChild(set);
  });

  function text() {
    var values = {};
    P.QUESTIONS.forEach(function (part) {
      part.items.forEach(function (q) { values[q[0]] = byId("q-" + q[0]).value; });
    });
    return P.answersText(values, "");
  }
  function say(message) { byId("copy-status").textContent = message; }

  byId("copy").addEventListener("click", function () {
    var failed = function () { say("Your browser did not allow the copy. Use Download as text instead."); };
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(text()).then(function () { say("Copied. Unanswered questions are marked in the text."); }, failed);
  });
  byId("save").addEventListener("click", function () {
    save("production-access-answers.txt", "text/plain;charset=utf-8", text());
    say("Saved as production-access-answers.txt.");
  });
  answers.addEventListener("input", function () { say(""); });
  answers.addEventListener("submit", function (event) { event.preventDefault(); });

  addRow(P.iso(P.today()), "12");
  byId("planner-app").hidden = false;
  answers.hidden = false;
})();
