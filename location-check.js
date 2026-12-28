// Google Play precise location check (hq#2921). Reads a pasted AndroidManifest.xml, or a few
// ticked boxes, in this browser. It makes no request and keeps nothing. Pasted text is only
// ever written back with textContent, never as HTML. Every rule comes from a page in LINKS;
// lib/location.mjs builds the page's list of rules from RULES below, so the two cannot differ.
// When something is not certain the answer is "Check this".
(function (root) {
  "use strict";

  var HELP = "https://support.google.com/googleplay/android-developer/answer/", DEV = "https://developer.android.com/";
  var LINKS = {
    precise: HELP + "17033915", background: HELP + "9799150", more: HELP + "15644220", declare: HELP + "9214102",
    android: DEV + "develop/sensors-and-location/location/permissions", merge: DEV + "build/manage-manifests"
  };
  var FINE = "ACCESS_FINE_LOCATION", COARSE = "ACCESS_COARSE_LOCATION", BACK = "ACCESS_BACKGROUND_LOCATION", NAMES = [FINE, COARSE, BACK];
  var ANDROID_NS = "http://schemas.android.com/apk/res/android", TOOLS_NS = "http://schemas.android.com/tools";
  var LIMIT = 3000000, DEPTH = 200;

  // Text is a list of parts: a string, a link to one of LINKS, or a bit of code.
  function L(key, text) { return { link: key, text: text }; }
  function C(text) { return { code: String(text).length > 60 ? String(text).slice(0, 60) + "..." : String(text) }; }

  var RULES = [
    ["All apps that ask for precise location, ", C(FINE), ", must complete a declaration in Play Console. ", L("precise", "Google's page"), " makes this mandatory on January 27, 2027."],
    ["Precise location has to be essential to the app's main purpose, or to a major feature your store listing promotes. It cannot be only for advertising or analytics, and location data may never be sold. ", L("precise", "Same page"), "."],
    ["If the app targets Android 17 (API level 37) or higher and needs precise location only for a moment, it must use the Android location button. Google expects to start enforcing this in late January 2027 and says the timing may still firm up. ", L("precise", "Same page"), "."],
    ["Location the app reads while it is not on screen goes through its own review, with a form, a short video and a message inside the app. ", L("background", "Google's page on background location"), "."],
    ["A 60 day extension will be offered in Play Console, says the precise location page. ", L("more", "How to request more time"), "."],
    ["While a required permissions declaration is missing, you cannot publish any changes, including changes to your store listing. ", L("declare", "Google's page on declaring permissions"), "."],
    ["Libraries can add permissions to your app. The final list is in the merged manifest. ", L("merge", "Android's page on merging manifests"), "."]
  ];

  // ---- Reading the manifest ----

  function entities(raw) {
    var unknown = false;
    var value = raw.replace(/&(#x[0-9a-f]{1,8}|#\d{1,8}|\w{1,20});/gi, function (all, e) {
      var named = ["amp", "lt", "gt", "quot", "apos"].indexOf(e);
      if (named >= 0) return "&<>\"'".charAt(named);
      var n = e.charAt(0) !== "#" ? NaN : /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (n > 0 && n <= 0x10ffff) return String.fromCodePoint(n);
      unknown = true;
      return all;
    });
    return { value: value, unknown: unknown };
  }

  // A small forward-only XML reader. It expands nothing from a DOCTYPE, loads nothing, and
  // never goes back over text it has read, so a large or hostile paste cannot hang the page.
  // visit(el) gets every start tag; comment(text) every comment. Returns true if the text ends
  // early or is not well formed.
  function scan(text, visit, comment) {
    var i = 0, n = text.length, stack = [], broken = false, line = 1, counted = 0;
    var tagName = /[^\s\/>=<"']+/y, attr = /\s*([^\s=<>"'\/]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y, tagEnd = /\s*(\/?>)/y, stop = /[<>]/g;
    function lineAt(pos) { for (; counted < pos; counted++) if (text.charCodeAt(counted) === 10) line++; return line; }
    function skipTo(mark, from) { var e = text.indexOf(mark, from); if (e < 0) { broken = true; return n; } return e + mark.length; }
    while (i < n) {
      var lt = text.indexOf("<", i);
      if (lt < 0) break;
      if (text.startsWith("<!--", lt)) { i = skipTo("-->", lt + 4); comment(text.slice(lt, i)); continue; }
      if (text.startsWith("<![CDATA[", lt)) { i = skipTo("]]>", lt); continue; }
      if (text.startsWith("<?", lt)) { i = skipTo("?>", lt); continue; }
      if (text.startsWith("<!", lt)) {
        var g = text.indexOf(">", lt), b = text.slice(lt, g < 0 ? n : g).indexOf("[");
        i = b < 0 ? skipTo(">", lt) : skipTo("]>", lt);
        continue;
      }
      if (text.charAt(lt + 1) === "/") {
        i = skipTo(">", lt);
        var name = text.slice(lt + 2, i - 1).trim();
        // One bad tag must not hide the lines after it: close back to the tag that matches.
        for (var k = stack.length - 1; k >= 0 && stack[k].tag !== name; k--);
        if (k !== stack.length - 1 || k < 0) broken = true;
        if (k >= 0) stack.length = k;
        continue;
      }
      tagName.lastIndex = lt + 1;
      var m = tagName.exec(text);
      if (!m) { broken = true; i = lt + 1; continue; }
      var up = stack[stack.length - 1], el = { tag: m[0], line: lineAt(lt), depth: stack.length, parent: up ? up.tag : "", attrs: [], ns: up ? up.ns : Object.create(null), bad: false }, own = false, seen = Object.create(null), a, end;
      i = attr.lastIndex = tagName.lastIndex;
      while ((a = attr.exec(text))) {
        i = attr.lastIndex;
        var v = entities(a[2] === undefined ? a[3] : a[2]);
        if (seen[a[1]]) el.bad = true;
        seen[a[1]] = true;
        if (a[1].indexOf("xmlns:") === 0) {
          if (!own) { el.ns = Object.create(el.ns); own = true; }
          el.ns[a[1].slice(6)] = v.value;
        } else el.attrs.push({ name: a[1], value: v.value, unknown: v.unknown });
      }
      tagEnd.lastIndex = i;
      end = tagEnd.exec(text);
      if (end) i = tagEnd.lastIndex;
      else {
        el.bad = true;
        stop.lastIndex = i;
        var s = stop.exec(text);
        i = !s ? n : s[0] === ">" ? s.index + 1 : s.index;
        if (!s) broken = true;
      }
      if (el.bad) { broken = true; el.raw = text.slice(lt, Math.min(i, lt + 500)); }
      visit(el);
      if (end && end[1] === ">") {
        stack.push({ tag: el.tag, ns: el.ns });
        if (stack.length > DEPTH) return true;
      }
    }
    return broken || stack.length > 0;
  }

  // The value of a namespaced attribute, whatever prefix the file uses for the namespace.
  // `loose` is set when the usual prefix is used and never declared.
  function get(el, uri, local) {
    var usual = uri === TOOLS_NS ? "tools" : "android";
    for (var i = 0; i < el.attrs.length; i++) {
      var c = el.attrs[i].name.indexOf(":"), p = el.attrs[i].name.slice(0, c);
      if (c < 1 || el.attrs[i].name.slice(c + 1) !== local) continue;
      if (el.ns[p] === uri || (el.ns[p] === undefined && p === usual)) return { value: el.attrs[i].value, unknown: el.attrs[i].unknown, loose: el.ns[p] === undefined };
    }
    return null;
  }

  function mentions(text) { return NAMES.filter(function (p) { return text.indexOf(p) >= 0; }); }

  /** { kind: "empty" | "huge" | "binary" | "text" | "other" | "ok", ... } */
  function read(input) {
    var text = String(input || "").replace(/^\ufeff/, "");
    var out = { kind: "ok", mentions: [], perms: {}, target: "", targetText: "", targetSeen: false, broken: false, part: false, source: false, several: false, service: false, removeAll: false };
    NAMES.forEach(function (p) { out.perms[p] = { asked: [], removed: [], odd: [], commented: false }; });
    if (!text.trim()) { out.kind = "empty"; return out; }
    if (text.length > LIMIT) { out.kind = "huge"; return out; }
    out.mentions = mentions(text);
    if (/^(?:\u0003\u0000|PK\u0003\u0004)/.test(text) || text.indexOf("\u0000") >= 0 || text.slice(0, 5000).split("\ufffd").length > 5) { out.kind = "binary"; return out; }
    if (!/<[\w!?]/.test(text)) { out.kind = "text"; return out; }
    var roots = [], any = 0, first = null;
    out.broken = scan(text, function (el) {
      if (el.depth === 0) { roots.push(el.tag); first = first || el; }
      if (el.attrs.some(function (a) { return (el.ns[a.name.split(":")[0]] === TOOLS_NS || /^tools:/.test(a.name)) || /\$\{/.test(a.value); })) out.source = true;
      var local = el.tag.slice(el.tag.indexOf(":") + 1), name = get(el, ANDROID_NS, "name");
      if (/^(activity|service|receiver|provider)$/.test(el.tag) && name && name.value.charAt(0) === ".") out.source = true;
      if (el.tag === "service") {
        var type = get(el, ANDROID_NS, "foregroundServiceType");
        if (type && type.value.split("|").some(function (t) { return t.trim() === "location"; })) out.service = true;
      }
      if (el.tag === "uses-sdk") {
        var t = get(el, ANDROID_NS, "targetSdkVersion");
        if (t && !out.targetSeen) {
          out.targetSeen = true; out.targetText = t.value;
          if (/^\s*\d{1,2}\s*$/.test(t.value)) out.target = band(Number(t.value));
        }
      }
      if (local !== "uses-permission" && local !== "uses-permission-sdk-23") return;
      any++;
      var node = get(el, TOOLS_NS, "node"), rule = node ? node.value.trim() : "";
      if (rule === "removeAll") { out.removeAll = true; return; }
      var value = name ? name.value : "", hit = NAMES.filter(function (p) { return value === "android.permission." + p; })[0];
      if (hit === undefined || el.bad || local !== el.tag || (el.depth !== 0 && !(el.depth === 1 && el.parent === "manifest"))) {
        // Not a line we can count, but close enough to a location permission to say so.
        var rough = (el.raw || "") + " " + el.attrs.map(function (a) { return a.value; }).join(" ").toUpperCase();
        mentions(rough).forEach(function (p) { out.perms[p].odd.push({ line: el.line, text: value }); });
        if (!name || name.unknown) if (!mentions(rough).length) out.unnamed = true;
        return;
      }
      var max = get(el, ANDROID_NS, "maxSdkVersion"), flags = get(el, ANDROID_NS, "usesPermissionFlags"), only = get(el, TOOLS_NS, "selector");
      var item = { line: el.line, tag: el.tag, max: max ? max.value : "", flags: flags ? flags.value : "", button: !!flags && flags.value.split("|").some(function (f) { return f.trim() === "onlyForLocationButton"; }) };
      if (rule === "remove" && !only && !node.loose) out.perms[hit].removed.push(item);
      else if (rule === "remove") out.perms[hit].odd.push({ line: el.line, text: value, only: only ? only.value : "", loose: node.loose });
      else out.perms[hit].asked.push(item);
    }, function (c) {
      if (/uses-permission/.test(c)) mentions(c).forEach(function (p) { out.perms[p].commented = true; });
    });
    var whole = roots.indexOf("manifest") >= 0;
    if (!whole && !any) { out.kind = roots.length || out.mentions.length ? "other" : "text"; return out; }
    if (whole && !any && first.tag === "manifest" && first.attrs.some(function (a) { return a.name === "xmlns"; }) && !Object.keys(first.ns).some(function (p) { return first.ns[p] === ANDROID_NS; })) { out.kind = "other"; return out; }
    out.part = !whole;
    out.several = roots.filter(function (r) { return r === "manifest"; }).length > 1;
    return out;
  }

  function band(n) { return n < 1 ? "" : n <= 28 ? "28" : n <= 36 ? "36" : "37"; }

  // ---- The rules ----

  /** input: { manifest, boxes: [names], target: "" | "28" | "36" | "37", use: ["once", "live", "away", "ads", "unsure"], today: "yyyy-mm-dd" } */
  function check(input) {
    var use = input.use || [], boxes = input.boxes || [], file = read(input.manifest), typed = input.target || "";
    var pasted = file.kind !== "empty";
    if (file.kind !== "ok" && (pasted || !boxes.length)) return { how: file.kind, mentions: file.mentions, answers: [], notes: [], steps: [], drafts: [] };

    var has = {}, notes = [], unsure = !pasted || file.broken || file.part || file.source || file.several;
    NAMES.forEach(function (p) {
      var f = file.perms[p], ticked = boxes.indexOf(p) >= 0;
      if (!pasted) { has[p] = ticked ? "asked" : "none"; return; }
      var clash = f.asked.some(function (a) { return f.removed.some(function (r) { return r.tag === a.tag; }); });
      if (f.asked.length) has[p] = clash || (file.removeAll && f.asked.some(function (a) { return a.tag === "uses-permission"; })) ? "check" : "asked";
      else has[p] = f.odd.length || ticked ? "check" : "none";
      var at = function (list) { return (list.length > 1 ? "Lines " : "Line ") + list.map(function (x) { return x.line; }).slice(0, 6).join(", "); };
      if (f.asked.length) notes.push([at(f.asked) + (f.asked.length > 1 ? " ask for " : " asks for "), C(p), "."]);
      f.asked.forEach(function (x) {
        if (x.tag !== "uses-permission") notes.push(["Line " + x.line + " is a ", C(x.tag), " line. Google's page names the permission and not the kind of line, so we count it."]);
        if (x.flags && !x.button && p === FINE) notes.push(["Line " + x.line + " has ", C("usesPermissionFlags"), " set to ", C(x.flags), ". We could not match that to ", C("onlyForLocationButton"), ". Check this."]);
      });
      if (p === BACK && f.asked.some(function (x) { return x.max; })) notes.push(["The line has ", C("maxSdkVersion"), ". ", L("background", "Google's background location page"), " does not mention it, so do not count on it to excuse you."]);
      if (f.removed.length) notes.push([at(f.removed) + (f.removed.length > 1 ? " take " : " takes "), C(p), " out of the build with ", C('tools:node="remove"'), clash ? ", but another line asks for it. Check this in the merged manifest." : ", so we do not count it as asked for. Confirm it is gone in the merged manifest."]);
      f.odd.forEach(function (x) {
        if (x.only) notes.push(["Line " + x.line + " removes ", C(p), " only for the library ", C(x.only), ". Another library can still add it. Check this in the merged manifest."]);
        else if (x.loose) notes.push(["Line " + x.line + " tries to remove ", C(p), ", but the text does not declare the ", C("tools"), " namespace. Check this."]);
        else notes.push(["Line " + x.line + " seems to be about ", C(p), ", but we could not read it as a normal permission line. Check this."]);
      });
      if (f.commented && !f.asked.length) notes.push(["A line for ", C(p), " is inside a comment. A comment asks for nothing, so we did not count it."]);
      if (ticked && !f.asked.length) notes.push(["You ticked ", C(p), ", but the text you pasted does not clearly ask for it. Check this."]);
    });
    if (file.removeAll) notes.push(["A line with ", C('tools:node="removeAll"'), " takes out every permission line of its kind that other manifests bring. Check the merged manifest for what is left."]);
    if (file.unnamed) notes.push(["One permission line has no name we can read. Check this."]);
    if (file.broken) notes.unshift(["The text is cut off or has a mistake in it, so a permission may be missing from what we read. Paste the whole file if you can."]);
    if (file.several) notes.unshift(["You pasted more than one manifest. We read them as one, so check each app by itself."]);

    // The target level is usually set in Gradle, so the person's answer is asked for too.
    var target = typed || file.target, split = !!(typed && file.target && typed !== file.target);
    var api = split ? "" : target;
    if (split) notes.push(["The manifest gives the target API level as ", C(file.targetText), ", and you chose something else. Check which one your release uses. ", L("merge", "Values in the Gradle file win"), "."]);
    else if (!typed && file.targetSeen && !file.target) notes.push(["The manifest gives the target API level as ", C(file.targetText), ", which we cannot read as a number."]);
    else if (!typed && file.target) notes.push(["We took the target API level, ", C(file.targetText.trim()), ", from the manifest. ", L("merge", "The Gradle file can override it"), ", so check it there."]);

    var fine = has[FINE], coarse = has[COARSE], back = has[BACK], asked = file.perms[FINE].asked;
    var button = pasted && asked.length > 0 && asked.every(function (x) { return x.button; });
    var capped = pasted && asked.length > 0 && asked.every(function (x) { return x.max; });
    var once = use.indexOf("once") >= 0, live = use.indexOf("live") >= 0, away = use.indexOf("away") >= 0, ads = use.indexOf("ads") >= 0 && !once && !live && !away;
    var unknown = use.indexOf("unsure") >= 0 || !use.length;
    var answers = [], late = (input.today || "") > "2027-01-27";

    // 1. The declaration
    var a = { id: "declaration", title: "The January 27 declaration", state: fine === "asked" ? "yes" : fine, text: [] };
    if (fine === "asked") {
      if (button || capped) a.state = "check";
      a.text.push([L("precise", "Google's page"), " says all apps requesting precise location, ", C(FINE), ", must complete a declaration in Play Console. The date is January 27, 2027."]);
      if (button) a.text.push(["Your line has ", C("onlyForLocationButton"), ". Google's page does not say that this excuses you from the declaration. Plan for it until Play Console shows you otherwise."]);
      if (capped) a.text.push(["Your line has ", C("maxSdkVersion"), " set to ", C(asked[0].max), ". Google's page does not mention ", C("maxSdkVersion"), ", so it does not say that this excuses you. It does say all apps requesting the permission. Plan for the declaration until Play Console shows you otherwise."]);
      if (capped) a.text.push(["If the permission is there to connect to nearby Bluetooth or Wi-Fi devices, Google's list has a use case for that. It covers apps that target Android 11 (API level 30) or lower."]);
      if (ads) a.text.push(["You said the app uses location only for ads or analytics. The page does not allow the permission for that alone."]);
    } else if (fine === "check") a.text.push(["We could not tell whether your app asks for precise location. If the merged manifest asks for ", C(FINE), ", ", L("precise", "the declaration applies"), "."]);
    else a.text.push([pasted ? "The text you pasted does not ask for precise location" : "You did not tick precise location", ". The declaration is for ", L("precise", "apps that request it"), ". ", unsure ? "A library can add the permission without your code asking, so look at the merged manifest before you rely on this." : "Confirm it against the build you upload, and look for the declaration in Play Console."]);
    if (late && fine !== "none") a.text.push(["January 27, 2027 has passed. Google's page says apps in scope that do not comply are subject to enforcement, so look at App content today."]);
    answers.push(a);

    // 2. The location button
    var b = { id: "button", title: "The location button rule", state: "check", text: [] };
    if (fine === "none" && api !== "36" && api !== "28") {
      b.state = "none";
      b.text.push([L("precise", "This rule"), " is about precise location in apps that target Android 17 (API level 37) or higher. We did not see a request for precise location here. If the merged manifest has one, check again with it."]);
    } else if (api === "28" || api === "36") {
      // A level read from an unmerged or broken manifest is only a hint: Gradle may set another.
      b.state = typed || !unsure ? "later" : "check";
      b.text.push([L("precise", "The rule"), " is for apps that target Android 17 (API level 37) or higher. ", typed ? "You gave a lower target level." : "The manifest gives a lower target level.", b.state === "check" ? " Confirm it in your Gradle file, which can override the manifest." : fine === "none" ? " It is only about apps that ask for precise location, which we did not see here." : " It will matter when you raise it."]);
      if (fine !== "none") b.text.push(["The declaration still asks every app with precise location why the button is not enough, so think about the button now."]);
    } else {
      if (split) b.text.push(["The two target levels do not match, so we cannot answer this one. The rule starts at API level 37."]);
      else if (!api) b.text.push(["We need your target API level for this one. Look for ", C("targetSdk"), " in your Gradle file, choose it in the form and check again. The rule starts at API level 37."]);
      if (once && !live) {
        if (api && fine === "asked") b.state = "yes";
        b.text.push(["You said the app needs location once, when the person does something. ", L("precise", "Google's page"), " says apps that target API level 37 or higher must use the location button for that."]);
      } else if (once && live) b.text.push(["You said both one-time and ongoing use. ", L("precise", "Google's page"), " says the button is mandatory where precise location is only needed for a moment. ", L("android", "Android's page"), " words it as apps whose only location features are one-time. Plan to use the button for the one-time parts, and explain the ongoing feature in the declaration."]);
      else if (live) b.text.push(["You said a feature needs location the whole time it is open. ", L("precise", "Google's page"), " keeps the normal permission for that, if the feature is core to the app and the button cannot serve it. You have to justify it in the declaration."]);
      else b.text.push(["It depends on how the app uses location. ", L("precise", "Google's page"), " requires the button for one-time uses, such as a search nearby, sharing a spot once, tagging a photo or filling in an address."]);
      if (button) b.text.push(["Your line already has the ", C("onlyForLocationButton"), " flag. Check that every feature that needs the exact spot goes through the button."]);
      else if (once && !live && fine !== "none") b.text.push(["If the button is the only way your app gets precise location, Google asks you to add ", C('android:usesPermissionFlags="onlyForLocationButton"'), " to the permission line."]);
    }
    answers.push(b);

    // 3. Background location
    var c = { id: "background", title: "Background location", state: "none", text: [] }, page = L("background", "Google's background location page");
    if (back === "asked" && api === "28") {
      c.state = "check";
      c.text.push(["You ask for ", C(BACK), ". For apps that target Android 9 (API level 28) or lower, ", page, " says Play Console asks whether you mean to use location in the background, and then for the details."]);
    } else if (back === "asked") {
      c.state = "yes";
      c.text.push(["You ask for ", C(BACK), ". ", page, " says apps that access location in the background must be approved through a declaration. This is separate from the January 27 one."]);
      c.text.push(["It asks about one feature only, and wants a short video, a message inside the app, and a privacy policy linked in the app and on the store listing."]);
    } else if (back === "check") { c.state = "check"; c.text.push(["We could not tell whether your app asks for ", C(BACK), ". If the merged manifest does, ", page, " says you need approval through a separate declaration."]); }
    else if (api === "28" && (fine !== "none" || coarse !== "none")) {
      c.state = "check";
      c.text.push(["Your app targets Android 9 (API level 28) or lower. For those apps, ", page, " says precise or approximate location is enough for Play Console to ask whether you use it in the background."]);
    } else c.text.push([pasted ? "The text you pasted does not ask for " : "You did not tick ", C(BACK), ". If the merged manifest does, ", page, " says you need approval through a separate declaration."]);
    if (back !== "asked" && away) {
      c.state = "check";
      c.text.push(["You said the app reads location while it is not on screen. ", L("android", "On Android 10 (API level 29) and higher"), " an app must declare ", C(BACK), " to ask for that."]);
    }
    if (file.service || (away && back !== "asked")) {
      if (c.state === "none") c.state = "check";
      c.text.push([file.service ? "Your manifest has a foreground service of the location type. " : "A foreground service is another way to do it. ", "Google reviews that use too, and if it amounts to background location, ", L("background", "the background rules apply"), "."]);
    }
    answers.push(c);

    return {
      how: "ok", pasted: pasted, unsure: unsure, source: pasted && (file.source || file.part), notes: notes, answers: answers, mentions: [],
      steps: steps(), drafts: drafts()
    };

    function steps() {
      var s = [];
      if (unsure || fine === "check" || back === "check") s.push(["Look at the merged manifest. In Android Studio, open ", C("AndroidManifest.xml"), " and click the Merged Manifest tab at the bottom. It shows what your libraries add. ", L("merge", "Click a line to see where it came from"), ". Paste that version here."]);
      if (!api) s.push(["Find ", C("targetSdk"), " in your Gradle file, choose it in the form and check again."]);
      if (fine !== "none") {
        if (ads) s.push(["Remove precise location, since ads and analytics alone are not an allowed reason. If a library asks for it, see ", L("merge", "how to take it out of the build"), "."]);
        else if (unknown) s.push(["Find out which feature or library uses precise location. If nothing needs it, take it out of the build with ", C('tools:node="remove"'), ". ", L("merge", "Android's page shows how"), "."]);
        s.push(["See if approximate location is enough. ", L("precise", "Google's examples"), " include city news, regional weather and the closest branches of a store."]);
        if (once) s.push([api === "37" ? "Move one-time features to the location button. At your target level the rule requires it." : "Try the location button for one-time features. The declaration asks why it is not enough."]);
        if (live) s.push(["Name the ongoing feature in your store listing. Google wants it to be the app's main purpose or a major feature the listing promotes."]);
        s.push(["If the build you ship still asks for precise location, complete the declaration on the App content page in Play Console. It is under Monitor and improve, then Policy and programs. Google's timeline says it becomes available in December 2026."]);
        s.push([late ? "If you need more time, see if the declaration still offers it. " : "If you need more time, request it there before January 27, 2027. ", L("more", "Open the declaration and click Request additional time"), "."]);
      }
      if (back !== "none" || away) s.push(["If you need background location, open App content, then Sensitive app permissions, then Location permissions, and ", L("background", "complete that form too"), ". If you do not, remove the permission and the code that uses it."]);
      s.push(["Do the same for every build you have on a track, test tracks included. ", L("declare", "Google counts active test releases"), "."]);
      if (fine === "none") s.push(["Look at App content in Play Console anyway. If the location declaration is not there, ", L("more", "Google says"), " you are either not in scope or have already completed it."]);
      return s;
    }

    function drafts() {
      var d = [];
      if (fine !== "none" && !ads) d.push(once && !live ? DRAFT_ONCE : DRAFT_LIVE);
      if (back !== "none" || away) d.push(DRAFT_BACK);
      return d;
    }
  }

  // DRAFT_LIVE is the same text as the guide's; test/location.test.mjs keeps them equal.
  var DRAFT_LIVE = { title: "Precise location, for a feature that runs the whole time it is open", text: "Feature that needs precise location: [feature], under [use case from Google's list].\nWhat it does for the person using it: [one sentence]. Our store listing describes it under [heading].\n\nWhy approximate location is not enough: [what goes wrong when the position is only roughly right].\nWhy the location button is not enough: [feature] needs the position [how often] for as long as [the ride / the run / the job] lasts, not once.\n\nWhen we ask: after the person taps [button], on [screen].\nWe do not use location only for advertising or analytics, and we do not sell it." };
  var DRAFT_ONCE = { title: "Precise location, for a one-time action", warn: "If you cannot fill in the line about the location button, use the button.", text: "Feature that needs precise location: [feature], under [use case from Google's list].\nWhat it does for the person using it: [one sentence]. Our store listing describes it under [heading].\n\nWhy approximate location is not enough: [what goes wrong when the position is only roughly right].\nWhy the location button is not enough: [what the feature needs that a single reading does not give].\n\nWhen we ask: after the person taps [button], on [screen].\nWe do not use location only for advertising or analytics, and we do not sell it." };
  var DRAFT_BACK = { title: "Background location, on its own form", warn: "Name one feature only. Google says a declaration with several is rejected.", text: "Main purpose of the app: [one sentence].\nThe one feature that needs location in the background: [feature].\nWhy it cannot work without it: [what fails when the app is closed].\nWhat the person gets from it: [benefit].\n\nVideo, 30 seconds or shorter: [link]. It shows the message in the app, the permission prompt and the feature working in the background.\n\nMessage in the app, before the permission prompt:\nThis app collects location data to enable [feature] even when the app is closed or not in use." };

  // ---- Showing the result ----

  var STATE = { yes: "Yes, by Google's page.", check: "Check this.", none: "Not found in what you gave us. Check your final build.", later: "Not at this target level." };
  var STOPPED = {
    empty: ["Paste a manifest or tick a permission first", ["Paste your merged manifest in the box. No manifest at hand? Tick the permissions your app asks for."]],
    huge: ["That is too long to be one manifest", ["The box takes up to 3 million characters. Paste only the merged manifest."]],
    binary: ["That is a compiled file, not text", ["The manifest inside an APK or bundle is not plain text. Open the project in Android Studio and copy the text from the ", L("merge", "Merged Manifest view"), ", or tick the boxes instead."]],
    text: ["That is not XML", ["We found no XML tags. Copy the whole file, from ", C("<manifest"), " to ", C("</manifest>"), ", or clear the box and tick the permissions instead."]],
    other: ["That is not an Android manifest", ["The text looks like some other XML or a web page. An Android manifest starts with ", C("<manifest"), ". Paste that one, or clear the box and tick the permissions instead."]]
  };

  function summary(r) {
    if (r.how !== "ok") return STOPPED[r.how][0] + ".";
    return r.answers.map(function (a) { return a.title + ": " + STATE[a.state]; }).join(" ");
  }

  function render(doc, box, r) {
    function el(tag, text, cls) { var e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
    function fill(e, parts) {
      parts.forEach(function (p) {
        if (typeof p === "string") { e.appendChild(doc.createTextNode(p)); return; }
        var x = el(p.link ? "a" : "code", p.link ? p.text : p.code);
        if (p.link) x.setAttribute("href", LINKS[p.link]);
        e.appendChild(x);
      });
      return e;
    }
    function list(tag, cls, items) { var u = el(tag, "", cls); items.forEach(function (i) { u.appendChild(fill(el("li"), i)); }); return u; }
    box.textContent = "";
    var h = el("h2", r.how === "ok" ? "What applies to your app" : STOPPED[r.how][0]);
    h.id = "result-title"; h.tabIndex = -1; box.appendChild(h);
    if (r.how !== "ok") {
      box.appendChild(fill(el("p"), STOPPED[r.how][1]));
      if (r.mentions.length) box.appendChild(fill(el("p", "", "notice"), ["The text does contain "].concat(r.mentions.reduce(function (o, m, i) { return o.concat(i ? [", ", C(m)] : [C(m)]); }, []), [". We could not tell whether your app asks for it. Check this."])));
    } else {
      if (r.source) box.appendChild(fill(el("p", "", "notice"), ["This looks like a manifest from your project or a library, or a part of one, and not the final merged one. Libraries may add permissions you do not see here. ", L("merge", "Use the Merged Manifest view"), " in Android Studio."]));
      else if (r.pasted) box.appendChild(fill(el("p", "", "notice"), ["We cannot tell for certain that this is the final merged manifest. If it is not, libraries may add permissions you do not see here."]));
      else box.appendChild(fill(el("p", "", "notice"), ["This goes by the boxes you ticked. Libraries may add permissions you do not know about, so check the merged manifest too."]));
      r.answers.forEach(function (a) {
        var s = el("div", "", "decoded"); s.id = "answer-" + a.id;
        s.appendChild(el("h3", a.title)); s.appendChild(el("p", STATE[a.state], "label"));
        a.text.forEach(function (t) { s.appendChild(fill(el("p"), t)); });
        box.appendChild(s);
      });
      if (r.notes.length) { box.appendChild(el("h3", "What we read")); box.appendChild(list("ul", "facts", r.notes)); }
      box.appendChild(el("h3", "What to do next, in order")); box.appendChild(list("ol", "steps", r.steps));
      if (r.drafts.length) {
        box.appendChild(el("h3", "Declaration text to fill in"));
        box.appendChild(el("p", "Replace every part in brackets. Keep only what is true of your app. Google decides, and no wording can promise approval."));
        r.drafts.forEach(function (d) { box.appendChild(el("p", d.title + "." + (d.warn ? " " + d.warn : ""))); box.appendChild(el("pre", d.text)); });
      }
      var g = el("a", "Read the guide to the January 27 change"); g.setAttribute("href", "../../guides/play-precise-location/");
      var p = el("p"); p.appendChild(g); p.appendChild(doc.createTextNode(".")); box.appendChild(p);
    }
    box.hidden = false;
    h.focus();
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { read: read, check: check, render: render, summary: summary, RULES: RULES, LINKS: LINKS, STATE: STATE, STOPPED: STOPPED, DRAFTS: { live: DRAFT_LIVE, once: DRAFT_ONCE, back: DRAFT_BACK } };
  if (root && root.document) {
    var doc = root.document, run = function () {
      var form = doc.getElementById("location-check"), box = doc.getElementById("result"), status = doc.getElementById("status"), area = doc.getElementById("manifest");
      if (!form) return;
      var ticked = function (name) { return Array.prototype.filter.call(form.elements, function (e) { return e.name === name && e.checked; }).map(function (e) { return e.value; }); };
      var clear = function (text) { box.textContent = ""; box.hidden = true; status.textContent = text; };
      form.hidden = false;
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var now = new Date(), two = function (n) { return (n < 10 ? "0" : "") + n; };
        var r = check({ manifest: area.value, boxes: ticked("asks"), target: doc.getElementById("target").value, use: ticked("use"), today: now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate()) });
        render(doc, box, r);
        status.textContent = summary(r);
      });
      // An old answer must not sit under new input.
      form.addEventListener("input", function () { if (!box.hidden) clear("You changed something. Check again to see the new answer."); });
      doc.getElementById("clear").addEventListener("click", function () { form.reset(); clear(""); area.focus(); });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run); else run();
  }
})(typeof window !== "undefined" ? window : null);
