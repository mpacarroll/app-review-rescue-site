// Date logic for the closed test planner (hq#2827). No page code here, so node can test it.
// A date is a whole number of days since January 1, 1970, built from a plain year, month
// and day. No clock time or time zone is ever involved, so a date cannot drift.
//
// Google's rule, read December 28, 2026 at
// https://support.google.com/googleplay/android-developer/answer/14151465
// At least 12 testers opted in when you apply, and continuously for the preceding 14 days.
(function (root) {
  "use strict";

  var DAY = 86400000;
  var NEEDED = 12;
  var DAYS = 14;
  var ANSWER = 7; // "Review usually takes seven days or less, but can occasionally take longer."
  var MAX_TESTERS = 5000;
  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function make(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY); }
  function iso(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function parse(text) {
    var hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    if (!hit) return null;
    var n = make(+hit[1], +hit[2], +hit[3]);
    return iso(n) === text ? n : null;
  }
  // The visitor's own calendar day, from the local parts of the clock.
  function today(now) {
    var d = now || new Date();
    return make(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function show(n) {
    var d = new Date(n * DAY);
    return WEEKDAYS[d.getUTCDay()] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  // groups: [{ date, joined, left }]. "left" is people from that group who opted out.
  // Someone who came back belongs in a new group, because their 14 days start again.
  function check(groups, now) {
    if (!groups.length) return { row: 0, field: "date", text: "Add at least one group of testers." };
    for (var i = 0; i < groups.length; i += 1) {
      var g = groups[i];
      var name = "Group " + (i + 1) + ": ";
      if (g.date === null) return { row: i, field: "date", text: name + "choose the date they opted in, with a day, month and year." };
      if (g.date < now - 730 || g.date > now + 730) return { row: i, field: "date", text: name + "that date is more than two years away. Check the year." };
      if (!whole(g.joined, 1)) return { row: i, field: "joined", text: name + "testers who opted in must be a whole number from 1 to " + MAX_TESTERS + "." };
      if (!whole(g.left, 0)) return { row: i, field: "left", text: name + "testers who left must be a whole number, or 0." };
      if (g.left > g.joined) return { row: i, field: "left", text: name + "more testers left than opted in. Check the two numbers." };
    }
    return null;
  }
  function whole(v, min) { return typeof v === "number" && v === Math.floor(v) && v >= min && v <= MAX_TESTERS; }

  // The day the count of people still in first reaches `need`, or null.
  function reached(sorted, need) {
    var count = 0;
    for (var i = 0; i < sorted.length; i += 1) {
      count += sorted[i].joined - sorted[i].left;
      if (count >= need) return sorted[i].date;
    }
    return null;
  }

  function plan(groups, now) {
    var error = check(groups, now);
    if (error) return { error: error };
    var sorted = groups.slice().sort(function (a, b) { return a.date - b.date; });
    var total = 0;
    sorted.forEach(function (g) {
      total += g.joined - g.left;
    });
    var full = reached(sorted, NEEDED);
    if (full === null) {
      // The missing people cannot opt in before today, or before the last planned group.
      var soonest = Math.max(now, sorted[sorted.length - 1].date);
      return { enough: false, today: now, total: total, short: NEEDED - total, soonest: soonest, ifFilled: soonest + DAYS };
    }
    var counted = 0;
    sorted.forEach(function (g) { if (g.date <= full) counted += g.joined - g.left; });
    var spare = counted - NEEDED;
    // One more person leaving than the plan can spare, taken from those who count now.
    var next = reached(sorted, NEEDED + spare + 1);
    var ready = full + DAYS;
    return {
      enough: true, today: now, total: total, full: full, ready: ready, answer: ready + ANSWER,
      spare: spare, fallback: next === null ? null : next + DAYS,
      state: ready <= now ? "ready" : full <= now ? "running" : "waiting",
      left: Math.max(0, ready - now), steps: steps(full)
    };
  }

  function steps(full) {
    return [
      [0, "Your 12th tester is in", "The 14 days count from here. Write down how many testers are opted in today."],
      [1, "Ask everyone to install and open the app", "Opting in and installing are two steps. Tell testers which device problems you want to hear about and where to send them."],
      [3, "Ask for the first feedback", "Send three short tasks that cover the main features. Google asks later whether testers used everything the app offers."],
      [5, "Fix what the first testers found", "Note each change and the feedback behind it. You will be asked for both."],
      [7, "Halfway: check the count", "Look at how many testers are still opted in. Write to anyone who has gone quiet."],
      [10, "Send the build with your fixes", "Ask testers to try the parts you changed. Note how their use differs from what you expect of real users."],
      [12, "Draft your answers", "Use the form on this page. Remind testers to stay opted in until you hear back from Google."],
      [DAYS, "Apply for production access", "Check first that at least 12 testers are still opted in. Then open the Dashboard in Play Console and choose Apply for production."],
      [DAYS + ANSWER, "Google has usually answered by now", "Google says seven days or less is usual, and that it can take longer. The email goes to the account owner. Keep the test running until then."]
    ].map(function (s) { return { day: s[0], date: full + s[0], title: s[1], text: s[2] }; });
  }

  // Google's questions, in the order its help page lists them.
  var QUESTIONS = [
    { part: "About your closed test", items: [
      ["recruit", "How easy was it to recruit testers?", "Play Console gives you options to choose from. Note how you found them, so your choice matches."],
      ["features", "Did testers use all the features in the app?", "Name the features they used, and any they did not."],
      ["usage", "Did testers use it the way you expect real users to? What was different?", "Say how often they opened it and what they did."],
      ["feedback", "What feedback did you get, and how did you collect it?", "Sum it up. Name the channel: email, a form, a group chat, or private feedback in Google Play."]
    ] },
    { part: "About your app or game", items: [
      ["audience", "Who is it for?", "Google asks you to be as specific as possible."],
      ["value", "What value does it give users? For a game, what makes it unique?", "One or two plain sentences."],
      ["installs", "How many installs do you expect in the first year?", "Play Console gives you ranges to choose from."]
    ] },
    { part: "About your production readiness", items: [
      ["changes", "What did you change because of the closed test?", "List each change with the feedback that led to it."],
      ["ready", "How did you decide it was ready for production?", "For example: crashes fixed, main tasks finished by testers, policies checked."]
    ] }
  ];

  function answersText(values, name) {
    var out = ["Production access answers" + (name ? ": " + name : "")];
    QUESTIONS.forEach(function (p) {
      out.push("", p.part.toUpperCase());
      p.items.forEach(function (q) {
        out.push("", q[1], String(values[q[0]] || "").trim() || "[not answered yet]");
      });
    });
    return out.join("\n") + "\n";
  }

  // One row a day, from the 12th opt-in to the day to apply, to fill in as the test runs.
  function logCsv(result) {
    var rows = ["Date,Day,Testers opted in,Feedback received,Who or where it came from,What you changed"];
    for (var i = 0; i <= DAYS; i += 1) rows.push(iso(result.full + i) + "," + i + ",,,,");
    return rows.join("\r\n") + "\r\n";
  }

  var api = { NEEDED: NEEDED, DAYS: DAYS, ANSWER: ANSWER, QUESTIONS: QUESTIONS, parse: parse, iso: iso, today: today, show: show, plural: plural, plan: plan, answersText: answersText, logCsv: logCsv };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ClosedTestPlan = api;
})(typeof window !== "undefined" ? window : null);
