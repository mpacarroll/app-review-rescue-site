// Date logic for the launch date planner (hq#2780). No page code here, so node can test it.
// A date is a whole number of days since January 1, 1970, built from a plain year, month
// and day. No clock time or time zone is ever involved, so a date cannot drift.
(function (root) {
  "use strict";

  var DAY = 86400000;
  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // Planning allowances, not store promises. The page says so and lets people change them.
  var DEFAULTS = {
    apple: { review: 3, fix: 3, ready: 2, release: 1 },
    google: { review: 7, fix: 3, ready: 2, release: 1 }
  };
  var LIMITS = { review: [1, 60], fix: [0, 60], ready: [0, 60], release: [0, 30] };
  var REPORT_DAYS = 2;
  var MAX_AHEAD = 1096;

  function make(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / DAY); }

  function parse(text) {
    var hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    if (!hit) return null;
    var n = make(+hit[1], +hit[2], +hit[3]);
    return iso(n) === text ? n : null;
  }

  function iso(n) { return new Date(n * DAY).toISOString().slice(0, 10); }

  // The visitor's own calendar day, from the local parts of the clock.
  function today(now) {
    var d = now || new Date();
    return make(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function weekday(n) { return (((n + 4) % 7) + 7) % 7; }
  function isWeekend(n) { var w = weekday(n); return w === 0 || w === 6; }

  function show(n) {
    var d = new Date(n * DAY);
    return WEEKDAYS[weekday(n)] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }

  // The same day, or the Friday before it when the team is off at weekends.
  function workdayOnOrBefore(n, weekends) {
    while (!weekends && isWeekend(n)) n -= 1;
    return n;
  }

  function workdaysBefore(n, count, weekends) {
    n = workdayOnOrBefore(n, weekends);
    for (var i = 0; i < count; i += 1) n = workdayOnOrBefore(n - 1, weekends);
    return n;
  }

  function dates(launch, o) {
    var scheduled = o.method === "scheduled";
    var release = launch - o.release;
    if (!scheduled) release = workdayOnOrBefore(release, o.weekends);
    var last = workdayOnOrBefore(release - o.review, o.weekends);
    var fixStart = workdaysBefore(last, o.fix, o.weekends);
    // The report's business days are always Monday to Friday.
    var heard = o.report ? workdaysBefore(fixStart, REPORT_DAYS, false) : fixStart;
    var first = workdayOnOrBefore(heard - o.review, o.weekends);
    var ready = workdaysBefore(first, o.ready, o.weekends);
    return {
      ready: ready, first: first, heard: heard,
      // Two business days after the notice, so a Friday when the next work day is a weekend.
      report: o.report ? workdayOnOrBefore(fixStart, false) : null,
      last: last, release: release,
      full: o.store === "apple" && o.method === "phased" ? release + 6 : null,
      launch: launch
    };
  }

  // Apple's 2024 notice named December 20 to 26. True when a planned review touches it.
  function touchesHolidays(start, days) {
    for (var n = start; n <= start + days; n += 1) {
      var md = iso(n).slice(5);
      if (md >= "12-20" && md <= "12-26") return true;
    }
    return false;
  }

  function check(launch, o, now) {
    if (launch === null) return { field: "launch", text: "Choose a launch date, with a day, month and year." };
    if (launch < now) return { field: "launch", text: show(launch) + " has already passed. Choose today or a later date." };
    if (launch > now + MAX_AHEAD) return { field: "launch", text: "That is more than three years away. Check the year." };
    var names = { review: "Days to allow for each review", fix: "Working days to fix a rejection", ready: "Working days to have the demo account and notes ready", release: "Days between release and launch" };
    for (var key in names) {
      var v = o[key];
      if (typeof v !== "number" || v !== Math.floor(v) || v < LIMITS[key][0] || v > LIMITS[key][1]) {
        return { field: key, text: names[key] + " must be a whole number from " + LIMITS[key][0] + " to " + LIMITS[key][1] + "." };
      }
    }
    return null;
  }

  function plan(launch, o, now) {
    var error = check(launch, o, now);
    if (error) return { error: error };
    var d = dates(launch, o);
    // If a review sent today used the whole allowance: release on the next working day.
    var out = now + o.review;
    while (o.method !== "scheduled" && !o.weekends && isWeekend(out)) out += 1;
    var oneReview = out + o.release;
    // On a weekend the last working day can be behind us while one review still fits.
    var fit = d.first >= now ? "room" : d.last >= now || oneReview <= launch ? "single" : "none";
    var roomy = launch;
    while (dates(roomy, o).ready < now) roomy += 1;
    return {
      dates: d, fit: fit, today: now,
      spare: (fit === "room" ? d.first : d.last) - now,
      earliest: roomy,
      oneReview: oneReview,
      holidays: o.store === "apple" && (touchesHolidays(d.first, o.review) || touchesHolidays(d.last, o.review)),
      steps: steps(d, o)
    };
  }

  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  function steps(d, o) {
    var apple = o.store === "apple";
    var list = [
      { id: "ready", date: d.ready, title: "Have the demo account and review notes ready",
        text: "Test the account on a clean install. Write down how to reach each new feature." },
      { id: "first", date: d.first, title: "First submission",
        text: "Submit by this date to leave room for one rejection and one resubmission." },
      { id: "heard", date: d.heard, title: "If it is rejected, know by here",
        text: "Your allowance for the first review ends by now. If you hear sooner, start sooner." }
    ];
    if (o.report) list.push({ id: "report", date: d.report, title: "Written report back, if you order one",
      text: "Two business days after the rejection date above, if you send the notice that day. Then you make the fixes." });
    list.push({ id: "last", date: d.last, title: "Last day to submit",
      text: "The final day to send the version you will launch with. From here the plan has no room for a rejection." });
    if (apple && o.method === "scheduled") {
      list.push({ id: "release", date: d.release, title: "Earliest release date to set in App Store Connect",
        text: "Choose \"Automatically release this version after App Review, no earlier than\" and enter this date and a time." });
    } else if (apple && o.method === "phased") {
      list.push({ id: "release", date: d.release, title: "Release the update, day 1 of phased release",
        text: "Needs an approved update with phased release turned on. Apple starts at 1% of users with automatic updates on." });
      list.push({ id: "full", date: d.full, title: "Phased release reaches 100%",
        text: "Day 7, if you never pause it." });
    } else if (apple) {
      list.push({ id: "release", date: d.release, title: "Release it yourself",
        text: "Before you submit, choose \"Manually release this version\". On this date, press Release This Version." });
    } else {
      list.push({ id: "release", date: d.release, title: "Release it on Google Play",
        text: "Set up how the release goes out in Play Console before you submit, so it does not go live before you want it to." });
    }
    list.push({ id: "launch", date: d.launch, title: "Launch day", text: "Check the listing on a phone before you announce it." });
    // Launch and the end of a phased release can swap places. The rest are in order already.
    return list.map(function (s, i) { s.order = i; return s; })
      .sort(function (a, b) { return a.date - b.date || a.order - b.order; });
  }

  function utf8Length(ch) {
    var c = ch.codePointAt(0);
    return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }

  // RFC 5545: a line is at most 75 octets, and a character is never split.
  function fold(line) {
    var out = "", used = 0;
    Array.from(line).forEach(function (ch) {
      var size = utf8Length(ch);
      if (used + size > 75) { out += "\r\n "; used = 1; }
      out += ch;
      used += size;
    });
    return out;
  }

  function escapeText(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
      .replace(/\r\n|\r|\n/g, "\\n").replace(/[\u0000-\u001f\u007f]/g, "");
  }

  // Steps before today are left out: a reminder in the past helps no one.
  function calendar(result, name, now) {
    var stamp = (now || new Date()).toISOString().replace(/[-:]|\.\d+/g, "");
    var day = function (n) { return iso(n).replace(/-/g, ""); };
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//App Review Rescue//Launch planner//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    result.steps.forEach(function (s) {
      if (s.date < result.today) return;
      lines.push("BEGIN:VEVENT",
        "UID:" + stamp + "-" + s.id + "-" + day(s.date) + "@launch-planner.invalid",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + day(s.date),
        "DTEND;VALUE=DATE:" + day(s.date + 1),
        "SUMMARY:" + escapeText((name ? name + ": " : "") + s.title),
        "DESCRIPTION:" + escapeText(s.text + "\nThis is a planning date from your own numbers, not a store promise."),
        "TRANSP:TRANSPARENT", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  var api = { DEFAULTS: DEFAULTS, LIMITS: LIMITS, parse: parse, iso: iso, today: today, show: show, weekday: weekday, isWeekend: isWeekend, dates: dates, plan: plan, plural: plural, fold: fold, escapeText: escapeText, calendar: calendar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.LaunchPlan = api;
})(typeof window !== "undefined" ? window : null);
