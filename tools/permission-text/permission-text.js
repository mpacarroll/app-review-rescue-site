// Permission text check for Guideline 5.1.1(ii) (hq#2854). Runs in the page only:
// nothing typed here is sent or stored. The functions at the top hold the logic and
// are tested in tests/hq-2854-permission-text.test.js.
(function (root) {
  "use strict";

  var KEYS = typeof module === "object" && module.exports ? require("./keys.js") : root.PermissionKeys;

  var HELP = { name: "App Review Help", url: "https://developer.apple.com/help/app-review/guideline-reference/5-1-1-purpose-strings" };
  var ARTICLE = { name: "Apple's developer documentation", url: "https://developer.apple.com/documentation/uikit/requesting-access-to-protected-resources" };
  var HIG = { name: "Human Interface Guidelines", url: "https://developer.apple.com/design/human-interface-guidelines/privacy" };
  var ATT = { name: "User privacy and data use", url: "https://developer.apple.com/app-store/user-privacy-and-data-use/" };
  var RULE = { name: "Guideline 5.1.2(i)", url: "https://developer.apple.com/app-store/review/guidelines/#5.1.2" };

  // level "fix" is a clear problem. "look" is a doubt a person should settle.
  var FINDINGS = {
    empty: { level: "fix", title: "There is no text", text: "Say what the app does with this access.",
      quote: "The purpose string isn't blank and doesn't consist solely of whitespace characters.", src: ARTICLE },
    type: { level: "fix", title: "The value is not text", text: "This key needs a line of text here.",
      quote: "The purpose string has the proper type that the corresponding key requires, typically a string.", src: ARTICLE },
    placeholder: { level: "fix", title: "Placeholder text", text: "This looks like filler or a blank that was never filled in.",
      quote: "The purpose string provides a description that's accurate, meaningful, and specific about why the app needs to access the protected resource.", src: ARTICLE },
    template: { level: "fix", title: "Default template text", text: "This is the default line in an Expo package. It names the access and gives no reason.",
      quote: "Don't restate the name of the resource without explaining its use.", src: HELP },
    variable: { level: "fix", title: "Only the app's name", text: "This variable stands for a name, so the line gives no reason.",
      quote: "Explain specifically how your app will use the data.", src: HELP },
    setting: { level: "look", title: "Only a variable", text: "The real text is in a build setting, so we cannot read it. Check that text instead.",
      quote: "The purpose string provides a description that's accurate, meaningful, and specific about why the app needs to access the protected resource.", src: ARTICLE },
    restates: { level: "fix", title: "Only asks for access", text: "It names the permission but not what the app does with it.",
      quote: "A purpose string that only restates the name of the resource, or promises a general benefit without saying what your app actually does, doesn't meet the requirement.", src: HELP },
    vague: { level: "fix", title: "Only a general benefit", text: "Words like \"better experience\" or \"work properly\" fit any app. Name the feature.",
      quote: "A purpose string that only restates the name of the resource, or promises a general benefit without saying what your app actually does, doesn't meet the requirement.", src: HELP },
    code: { level: "fix", title: "Explains the code, not the use", text: "People see this line in the app and cannot tell what they are agreeing to. Name the feature that uses the access. If no feature does, look for a way to drop the code that asks.",
      quote: "Explain specifically how your app will use the data.", src: HELP },
    noPurpose: { level: "look", title: "What is it for?", text: "We could not find the part that says why the app does this.",
      quote: "Name the specific feature or outcome the data makes possible.", src: HELP },
    thin: { level: "look", title: "No example", text: "It names a use, but nothing particular to your app.",
      quote: "Give a concrete example of what your app does with the data.", src: HELP },
    tooLong: { level: "fix", title: "Over Apple's size limit", text: "This text is 4,000 bytes or more.",
      quote: "The purpose string is shorter than 4,000 bytes.", src: ARTICLE },
    long: { level: "look", title: "Long for a prompt", text: "It is over 250 characters. That number is ours, not Apple's. Try one sentence.",
      quote: "Aim for a brief, complete sentence that's straightforward, specific, and easy to understand.", src: HIG },
    copy: { level: "look", title: "Same text as another permission", text: "",
      quote: "Write a separate purpose string for every protected resource your app requests.", src: HELP },
    hidden: { level: "look", title: "Does not mention tracking or ads", text: "The line should tell people what tracking data is used for, such as ads or measuring them.",
      quote: "Use the purpose string to explain what this data will be used for to help the user understand what they're opting in to share.", src: ATT },
    reward: { level: "fix", title: "Reads like a reward or a condition", text: "Do not offer something for allowing tracking, or make the app depend on it.",
      quote: "Your app may not require users to enable system functionalities (such as push notifications, location services, tracking) in order to access functionality, content, use the app, or receive monetary or other compensation, including but not limited to gift cards and codes.", src: RULE }
  };

  function set(words) {
    var out = Object.create(null);
    words.split(" ").forEach(function (w) { out[w] = true; });
    return out;
  }

  // Words that carry no reason by themselves.
  var STOP = set("the this that these those it its is are was be been being will would can could may might must should shall has have had do does did not your you yours we us our ours they their them people person user users user's users' customer customers of to for from with within at by into onto and or but if when while so as then than there here all any some each every also only just very too please because during whenever lets let which who what how where why i i'm my mine a an in on no app's app apps application applications program software appname device devices phone iphone ipad mac");
  var ASK = set("need needs needed require requires required requiring want wants request requests requesting requested ask asks asking like access accesses accessing accessed permission permissions allow allows allowing allowed enable enables enabling enabled turn grant granting give gives permit use uses used using usage utilize utilizes necessary mandatory order connect get information info data services service hardware feature");
  var VAGUE = set("better best good great improve improves improved improving improvement enhance enhances enhanced enhancing optimal optimize optimise experience experiences function functions functioning functionality functionalities feature features work works working properly correctly correct proper run runs running operate operation smooth smoothly seamless seamlessly quality performance purpose purposes reason reasons various certain several other more many new different full fully core basic main important provide provides providing provided deliver delivers offer offers make makes making help helps helping support supports personalize personalized personalise personalised personalization customize customized customise customised tailored content things something etc service services product products overall everything life easier useful possible value trust");
  var GENERIC = set("take takes taking taken capture captures capturing photo photos picture pictures image images video videos audio sound sounds file files record records recording select selects choose pick upload uploads uploading show shows display displays view find finds save saves store stores send sends share shares sharing add adds read reads scan scans open update sync set import change changes controls installs receives follows checks captures");
  var DEVICE = set("camera microphone mic bluetooth gps sensor sensors");
  // Spelled the same in several languages, so they prove nothing about the language.
  var SHARED = set("a an in on no me so do app apps gps bluetooth camera photos photo contacts microphone service services data video audio information position location content important possible permission");
  // More words that show a short line is English.
  var ENGLISH = set("log sign login secure securely unlock friends friend nearby call calls voice message messages profile play connect pair track music weather map maps workout workouts scanning recording tracking");
  // Common short words of other languages, leaving out any that are also English words.
  var FOREIGN = set("de la el los las del para su sus tu tus una con que por al le les du votre vos pour et un une est sur dans avec nous der das und f\u00fcr zu zum zur ein eine einen auf mit ist ihre ihren ihr wir sie wird werden damit een het uw je naar voor op til till och att din ditt av er il lo gli di della dei tua tuo tuoi si se uma seu sua seus suas os um em n\u00e3o necesita acceso accedere utiliza zugriff acceder acc\u00e8s u\u017cywa aby oraz jest untuk anda dan yang uygulama i\u00e7in ve");

  function words(text) {
    return text.toLowerCase().replace(/\$[({][^)}]*[)}]/g, " appname ").replace(/[\u2018\u2019]/g, "'")
      .replace(/https?:\S+/g, " ").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}']*/gu) || [];
  }

  function isEnglish(text, key) {
    var letters = text.match(/\p{L}/gu) || [];
    if (letters.filter(function (c) { return !/\p{Script=Latin}/u.test(c); }).length > letters.length * 0.3) return false;
    var own = set(KEYS[key].words), english = 0, foreign = 0, unknown = 0;
    words(text).forEach(function (w) {
      if (FOREIGN[w]) foreign++;
      else if (SHARED[w] || w === "appname") return;
      else if (STOP[w] || ASK[w] || VAGUE[w] || GENERIC[w] || ENGLISH[w] || own[w]) english++;
      else unknown++;
    });
    if (foreign) return english > foreign;
    return english > 0 || !unknown;
  }

  function isName(text) {
    return text.split(/\s+/).every(function (w) { return /^[^a-z]|[A-Z]/.test(w) || /^(the|this|our|us|app|of|and)$/.test(w); });
  }

  // Drops the app's name, so "Acme needs your camera" does not count "Acme" as a reason.
  function dropName(text) {
    var ask = /^(please )?(allow|let|permit|enable|grant) (?!access|the use)(.{1,40}?) (to|access)\b/i.exec(text);
    if (ask && isName(ask[3])) return ask[2] + " " + ask[4] + text.slice(ask[0].length);
    var m = /^(.{1,40}?) (?=(would like|wants?|needs?|requires?|requests?|uses?|accesses|is requesting|must|asks)\b)/i.exec(text);
    if (!m) return text;
    var activity = m[1].split(/\s+/).some(function (w) { return /(ing|tion|tions|ment)$/i.test(w); });
    return isName(m[1]) && !activity ? text.slice(m[0].length) : text;
  }

  function leftover(text, key) {
    var own = set(KEYS[key].words), seen = Object.create(null);
    return words(dropName(text)).filter(function (w) {
      var plain = w.replace(/'s$/, "");
      if (seen[w] || STOP[w] || STOP[plain] || ASK[w] || VAGUE[w] || DEVICE[w] || own[plain]) return false;
      seen[w] = true;
      return true;
    });
  }

  // "Acme reads your step count" names the data and stops there.
  var READS = /^\S+( \S+){0,3} (needs?|requires?|reads?|uses?|collects?|accesses|gets?|stores?|gathers?|processes)\b/i;

  function saysPurpose(text) {
    // "Saves the collages you make" and "Scanning barcodes requires the camera" say why without "to".
    return /^(saves|adds|finds|shows|plays|matches|turns|keeps|lets|counts|measures|sends)\b|^\w+(ing|tion)\b.*\b(needs?|requires?|uses?)\b/i.test(text) ||
      /\b(so|when|whenever|while|if|because|during|for|by|into|lets?|helps?|allows you|enables you|makes)\b/i.test(text) ||
      /\bto (?!(access|use|your|the|my|this|our|you|a|an|siri|bluetooth)\b)[a-z]/i.test(text);
  }

  var FILLER = /^(todo|tbd|tba|fixme|wip|test(ing)?|asdf\w*|qwerty|x{2,}|n\/?a|none|null|undefined|string|text|foo|bar|foo ?bar|hello world|placeholder( text)?|(usage |purpose )?description|purpose string|reason( here)?|(your|some|sample|example|dummy|default) (text|reason|message|description|string|purpose)( goes)?( here)?|(insert|enter|add|put|write|type) (a |an |the |your )?(\w+ ){0,2}(text|reason|message|description|string|purpose)( here)?|(change|replace) (me|this)( text| string)?|coming soon|why)$/i;
  var BLANKS = /\{\{[^}]*\}\}|%(\d+\$)?@|\$\{|\b[Ll]orem ipsum\b|\[[A-Za-z][^\]]*\](?!\()|<[^<>]*\b(your|name|reason|feature|app)\b[^<>]*>|^\s*(TODO|FIXME|TBD)\b\s*[:\-]/;
  var EXPO = [/^access your (calendars|camera|contacts|location|microphone|photos|precise location|reminders)$/, /^add events to your calendars$/, /^detect your current motion activity$/, /^open the camera$/];

  function isPlaceholder(text, key) {
    var t = text.trim();
    var plain = t.replace(/^[\s"'.\-_:!?*]+|[\s"'.\-_:!?*]+$/g, "");
    if (!plain || FILLER.test(plain) || BLANKS.test(t)) return true;
    if (plain.toLowerCase() === key.toLowerCase()) return true;
    return /^(privacy\s*-\s*)?[\w ]{2,40} usage description$/i.test(plain);
  }

  // "Required by a third party library." "Not used by this app, but a library references it."
  var THEIR_CODE = /\bthird[- ]?party (?:\w+ )?(?:librar(?:y|ies)|sdks?|frameworks?|plugins?|packages?|code|dependenc(?:y|ies))\b|\b(?:an?|some|the|our) (?:\w+ )?(?:library|sdk|framework|plugin|package|dependency) (?:references|requires|needs|includes|asks|uses)\b|\b(?:is|are) not (?:actually |currently )?used (?:by|in) (?:this|the|our) app\b/i;

  function bytes(text) { return new TextEncoder().encode(text).length; }

  function trackingFindings(text) {
    var out = [];
    var t = text.toLowerCase();
    if (!/track|\bads?\b|advert|sponsor|\bmarket(ing|ers?)\b|campaign|attribut|identifier|measur|analytic|partners?\b|third.part|other (apps|companies|websites)/.test(t)) out.push("hidden");
    // "Allow tracking to keep the app free" gives our reason, not what the data is for.
    var rest = t.replace(/\b(?:allow|allowing|enable|enabling|accept|accepting|permit) (?:the |this |our )?(?:app |us )?(?:to )?track(?:ing)?\b/g, "");
    if (!out.length && /\bkeep\w* (?:the |this |our )?(?:app|game|service|\w+) free\b|\bsupport us\b/.test(t) && !/\bads?\b|advert|sponsor|\bmarket|campaign|attribut|measur|analytic|partner/.test(rest)) out.push("hidden");
    var prize = /\b(get|earn|receive|win|claim|collect|gives? you)\b[^.]{0,30}(\b(rewards?|coins?|gems?|gift cards?|bonus(es)?|prizes?|cash|credits)\b|[$]\d)/.test(t);
    var free = /\b(free|bonus|extra) (\w+ )?(coins?|gems?|credits?|points|lives|spins|tokens|trial|months?)\b/.test(t);
    var deal = /\b(discount|coupon|% off|premium)/.test(t) && /\b(allow|accept|agree|tap|turn on|enable|unlock)\b/.test(t);
    var trade = /\bin (exchange|return) for\b|\bunlock\b/.test(t);
    var gate = /\b(must|have to|required to|need to) (allow|accept|agree|enable|turn on)\b|\b(otherwise|or) (the |this |our )?(app|game) (will not|won't|cannot|can't)|\bto (continue|keep) using (the |this |our )?(app|game)|\brequired to (use|play|open)\b/.test(t);
    if (prize || free || deal || trade || gate) out.push("reward");
    return out;
  }

  // Returns { status, ids }. status is "fix", "look", "ok" or "language".
  function judge(key, value) {
    if (typeof value !== "string") return done(["type"]);
    var text = value.trim();
    if (!text) return done(["empty"]);
    var only = /^(\$\([\w:.\-]+\)|\$\{[\w:.\-]+\})[\s.]*$/.exec(text);
    if (only) return done([/PRODUCT|DISPLAY_NAME|TARGET_NAME|APP_NAME|EXECUTABLE/i.test(only[1]) ? "variable" : "setting"]);
    if (isPlaceholder(text, key)) return done(["placeholder"]);
    var ids = [];
    var tracking = KEYS[key].family === "tracking";
    if (bytes(value) >= 4000) ids.push("tooLong");
    else if (text.length > 250 && key !== "NSUserTrackingMarkdownUsageDescription") ids.push("long");
    if (!isEnglish(text, key)) return done(ids, true);

    var expo = /^allow \$\(product_name\) to (.*?)\.?$/i.exec(text);
    if (expo && EXPO.some(function (r) { return r.test(expo[1].toLowerCase()); })) return done(ids.concat("template"));
    if (THEIR_CODE.test(text)) return done(ids.concat("code"));
    var left = leftover(text, key);
    if (!left.length) {
      ids.push(words(dropName(text)).some(function (w) { return VAGUE[w]; }) ? "vague" : "restates");
    } else if (READS.test(text) && !saysPurpose(text) && left.length <= 4) {
      ids.push("noPurpose");
    } else if (!tracking && KEYS[key].family !== "faceid" && (left.length === 1 || left.every(function (w) { return GENERIC[w]; }))) {
      ids.push("thin");
    }
    if (tracking) ids = ids.concat(trackingFindings(text));
    return done(ids);
  }

  function done(ids, language) {
    var status = "ok";
    ids.forEach(function (id) {
      if (FINDINGS[id].level === "fix") status = "fix";
      else if (status === "ok") status = "look";
    });
    if (language && status === "ok") status = "language";
    return { status: status, ids: ids, language: !!language };
  }

  function normal(text) { return words(text).join(" "); }

  // entries: [{ key, part, value }]. part names one message inside a dictionary key.
  function check(entries) {
    var lines = [], unknown = [];
    entries.forEach(function (e) {
      if (!Object.prototype.hasOwnProperty.call(KEYS, e.key)) { unknown.push(e); return; }
      var r = judge(e.key, e.value);
      lines.push({ key: e.key, part: e.part || "", value: e.value, name: KEYS[e.key].name, status: r.status, ids: r.ids, language: r.language, sameAs: [] });
    });
    lines.forEach(function (a) {
      if (typeof a.value !== "string" || !normal(a.value)) return;
      lines.forEach(function (b) {
        if (typeof b.value !== "string" || KEYS[a.key].family === KEYS[b.key].family) return;
        if (normal(a.value) === normal(b.value) && a.sameAs.indexOf(b.name) < 0) a.sameAs.push(b.name);
      });
      if (a.sameAs.length) {
        a.ids.push("copy");
        if (a.status !== "fix") a.status = "look";
      }
    });
    return { lines: lines, unknown: unknown };
  }

  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  function summary(result) {
    function count(s) { return result.lines.filter(function (l) { return l.status === s; }).length; }
    var parts = [];
    if (count("fix")) parts.push(plural(count("fix"), "needs a rewrite", "need a rewrite"));
    if (count("look")) parts.push(plural(count("look"), "is worth another look", "are worth another look"));
    if (count("language")) parts.push(plural(count("language"), "was not judged for wording", "were not judged for wording"));
    if (count("ok")) parts.push("we found nothing to flag in " + count("ok"));
    if (result.unknown.length) parts.push(plural(result.unknown.length, "key was not checked", "keys were not checked"));
    return plural(result.lines.length + result.unknown.length, "line", "lines") + " read: " + parts.join(", ") + ".";
  }

  function pattern(key, feature) {
    var f = String(feature || "").trim().replace(/^to\s+/i, "").replace(/[.\s]+$/, "");
    return KEYS[key].use + " " + (f || "[what your feature does, with one example]") + ".";
  }

  // Everything below reads what was pasted. Each reader returns { entries, notes } or { error }.
  var ANY = /usagedescription/i;

  function add(out, key, value) {
    if (/^NSSensorKitUsageDetail$/.test(key)) {
      out.notes.push("NSSensorKitUsageDetail holds one message per sensor. This page does not read those.");
      return;
    }
    if (!ANY.test(key)) return;
    if (/UsageDescriptionDictionary$/.test(key) && value && typeof value === "object" && !Array.isArray(value)) {
      var parts = Object.keys(value);
      if (!parts.length) out.entries.push({ key: key, value: "" });
      parts.forEach(function (p) { out.entries.push({ key: key, part: p, value: value[p] }); });
      return;
    }
    out.entries.push({ key: key, value: value });
  }

  function valueOf(el) {
    if (el.nodeName === "string") return el.textContent;
    if (el.nodeName !== "dict") return null;
    var out = Object.create(null);
    pairs(el, function (k, v) { out[k] = v; });
    return out;
  }

  function pairs(dict, each) {
    var key = null;
    Array.prototype.forEach.call(dict.children, function (el) {
      if (el.nodeName === "key") {
        if (key !== null) each(key, null);
        key = el.textContent.trim();
      } else if (key !== null) {
        each(key, valueOf(el));
        key = null;
      }
    });
    if (key !== null) each(key, null);
  }

  function readXml(text, Parser) {
    // A real Info.plist defines no entities. Refusing them means none are ever expanded.
    if (/<!ENTITY/i.test(text) || /<!DOCTYPE[^>]*\[/i.test(text)) return { error: "This file defines its own XML entities. An Info.plist does not need them, so we did not read it." };
    var body = text.replace(/<\?xml[^>]*\?>/i, "").replace(/<!DOCTYPE[^>]*>/i, "").trim();
    if (!/<plist[\s>]/.test(body)) {
      if (!/^(<!--[\s\S]*?-->\s*)*<dict[\s>]/.test(body)) body = "<dict>" + body + "</dict>";
      body = "<plist>" + body + "</plist>";
    }
    var doc = new Parser().parseFromString(body, "text/xml");
    if (doc.getElementsByTagName("parsererror").length) return { error: "The XML does not read as complete. Look for a missing closing tag, or a bare & that should be &amp;." };
    var dict = Array.prototype.find.call(doc.documentElement.children, function (el) { return el.nodeName === "dict"; });
    if (doc.documentElement.nodeName !== "plist" || !dict) return { error: "This is XML, but not a property list. Paste the whole Info.plist, starting at the plist tag." };
    var out = { entries: [], notes: [] };
    pairs(dict, function (k, v) { add(out, k, v); });
    return out;
  }

  function readJson(data) {
    var out = { entries: [], notes: [] };
    if (!data || typeof data !== "object") return out;
    var top = data.expo && typeof data.expo === "object" ? data.expo : data;
    var block = (top.ios && top.ios.infoPlist) || top.infoPlist || top;
    if (block && typeof block === "object") Object.keys(block).forEach(function (k) { add(out, k, block[k]); });
    var texts = [];
    (Array.isArray(top.plugins) ? top.plugins : []).forEach(function (p) {
      if (!Array.isArray(p) || !p[1] || typeof p[1] !== "object") return;
      Object.keys(p[1]).forEach(function (k) { if (/permission$/i.test(k) && typeof p[1][k] === "string") texts.push(p[0] + " " + k); });
    });
    if (texts.length) out.notes.push("Your plugins also set permission text, which we did not read: " + texts.join(", ") + ". Paste the Info.plist from your build, or type those lines.");
    return out;
  }

  function unquote(s) {
    return s.slice(1, -1).replace(/\\(["'`\\])/g, "$1").replace(/\\n/g, "\n");
  }

  function readLines(text) {
    var found = [];
    var name = "([A-Za-z]\\w*?UsageDescription\\w*)[\"']?(?:\\[[^\\]\\n]*\\])?\\s*[:=]\\s*";
    var body = text.replace(/\/\*[\s\S]*?\*\/|^[ \t]*(\/\/|#).*$/gm, function (m) { return m.replace(/[^\n]/g, " "); });
    body = body.replace(new RegExp(name + "(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`)", "gi"), function (m, key, value, at) {
      found.push({ at: at, key: key, value: unquote(value) });
      return m.replace(/[^\n]/g, " ");
    });
    var line = new RegExp("^[ \\t]*[\"']?" + name.replace("\\s*[:=]\\s*", "[ \\t]*[:=][ \\t]*") + "(.*)$", "gim"), m;
    while ((m = line.exec(body))) {
      var value = m[2].trim().replace(/[;,]$/, "").trim();
      if (!/^[{[]\s*$/.test(value)) found.push({ at: m.index, key: m[1], value: value });
    }
    found.sort(function (a, b) { return a.at - b.at; });
    var out = { entries: [], notes: [] };
    found.forEach(function (f) { add(out, f.key.replace(/^INFOPLIST_KEY_/, ""), f.value); });
    return out;
  }

  function read(input, Parser) {
    var text = String(input == null ? "" : input).replace(/^\uFEFF/, "").trim();
    if (!text) return { error: "Paste your Info.plist or infoPlist block first." };
    if (/^bplist\d/.test(text) || text.indexOf("\u0000") >= 0) return { error: "This is a binary property list, which this page cannot read. On a Mac, run plutil -convert xml1 -o - Info.plist in Terminal and paste what it prints." };
    if (text.length > 1000000) return { error: "That is over one million characters. Paste only the permission lines." };
    var out, data;
    if (text[0] === "<") {
      out = readXml(text, Parser);
    } else {
      try { data = JSON.parse(text); } catch (e) {
        try { data = JSON.parse("{" + text.replace(/,\s*$/, "") + "}"); } catch (e2) { data = undefined; }
      }
      out = data === undefined ? readLines(text) : readJson(data);
    }
    if (out.error) return out;
    if (!out.entries.length) {
      return { error: ["We found no permission lines, which have keys ending in UsageDescription. Xcode can keep them in the target's build settings instead of the Info.plist file. You can also type them."].concat(out.notes).join(" ") };
    }
    if (out.entries.length > 200) return { error: "That is over 200 permission lines. Paste one app at a time." };
    return out;
  }

  // Both examples are made up.
  var EXAMPLES = {
    plist: '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n' +
      "  <key>CFBundleName</key>\n  <string>Sample Trails</string>\n" +
      "  <key>NSCameraUsageDescription</key>\n  <string>Sample Trails needs access to your camera.</string>\n" +
      "  <key>NSLocationWhenInUseUsageDescription</key>\n  <string>The app uses your location to show where you are on the trail map and how far it is to the next marker.</string>\n" +
      "  <key>NSPhotoLibraryUsageDescription</key>\n  <string>The app uses your photos to provide a better experience.</string>\n" +
      "  <key>NSUserTrackingUsageDescription</key>\n  <string>Allow tracking to get 50 free coins.</string>\n" +
      "</dict>\n</plist>",
    expo: JSON.stringify({ expo: { name: "Sample Recipes", ios: { infoPlist: {
      NSCameraUsageDescription: "Allow $(PRODUCT_NAME) to access your camera",
      NSMicrophoneUsageDescription: "TODO: write this",
      NSContactsUsageDescription: "The app uses your contacts to show which friends already share recipes with you.",
      NSRemindersFullAccessUsageDescription: "The app adds missing ingredients to your shopping list, for example two onions.",
      NSPhotoLibraryUsageDescription: "The app uses your photos."
    } } } }, null, 2)
  };

  var api = { KEYS: KEYS, FINDINGS: FINDINGS, EXAMPLES: EXAMPLES, judge: judge, check: check, summary: summary, pattern: pattern, read: read, isEnglish: isEnglish };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  var doc = root.document;
  function $(id) { return doc.getElementById(id); }

  // Every pasted word reaches the page through textContent, so it is never read as HTML.
  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  var LABEL = { fix: "Rewrite", look: "Look again", ok: "Nothing flagged", language: "Not judged" };
  var count = 0;

  function card(line) {
    var li = el("li", "pt-card");
    var id = "pt-l" + (++count);
    var head = el("div", "pt-head");
    head.append(el("h3", "", line.name + (line.part ? ", " + line.part : "")), el("span", "pt-status pt-" + line.status, LABEL[line.status]));
    li.append(head);
    var key = el("p", "small");
    key.append(el("code", "", line.key));
    li.append(key);
    if (KEYS[line.key].meaning) li.append(el("p", "small", "Apple: \"" + KEYS[line.key].meaning + "\""));
    var text = typeof line.value === "string" ? line.value : "";
    if (text.trim()) li.append(el("pre", "", text.length > 700 ? text.slice(0, 700) + " (cut here, " + text.length + " characters in all)" : text));

    line.ids.forEach(function (f) {
      var item = FINDINGS[f];
      var box = el("div", "pt-finding");
      var p = el("p");
      p.append(el("strong", "", item.title + ". "), f === "copy" ? "It matches the text for " + line.sameAs.join(", ") + "." : item.text);
      var q = el("p", "small", "Apple: \"" + item.quote + "\" ");
      var a = el("a", "", item.src.name);
      a.href = item.src.url;
      q.append(a);
      box.append(p, q);
      li.append(box);
    });
    if (line.language) li.append(el("p", "", "This does not read as English to us, and we judge wording in English only. Ask a fluent reader if it says what the app does and gives an example."));
    if (line.status === "ok") li.append(el("p", "small", "We found nothing to flag in the words. Check that they are true for your app."));
    if (line.status === "fix" || line.status === "look") li.append(rewrite(line.key, id));
    return li;
  }

  function rewrite(key, id) {
    var box = el("div", "pt-rewrite");
    var label = el("label", "", "What does your app do with it?");
    label.htmlFor = id;
    label.append(el("span", "hint", "Start with a verb. Say only what is true."));
    var input = el("input");
    input.type = "text"; input.id = id; input.maxLength = 300; input.autocomplete = "off";
    var out = el("p", "pt-out", pattern(key, ""));
    out.id = id + "-out";
    var note = el("p", "small pt-note");
    note.setAttribute("role", "status");
    var button = el("button", "button-quiet", "Copy this line");
    button.type = "button";
    button.disabled = true;
    button.setAttribute("aria-describedby", out.id);
    var timer = 0;
    input.addEventListener("input", function () {
      out.textContent = pattern(key, input.value);
      button.disabled = !input.value.trim();
      root.clearTimeout(timer);
      timer = root.setTimeout(function () {
        if (!input.value.trim()) { note.textContent = ""; return; }
        var r = judge(key, out.textContent);
        note.textContent = r.ids.length ? FINDINGS[r.ids[0]].title + ". " + FINDINGS[r.ids[0]].text
          : r.language ? "We judge wording in English only." : "Nothing flagged in this version. Is it true for your app?";
      }, 500);
    });
    button.addEventListener("click", function () {
      var ok = root.navigator.clipboard && root.isSecureContext ? root.navigator.clipboard.writeText(out.textContent) : Promise.reject(new Error("no clipboard"));
      ok.then(function () { note.textContent = "Copied."; }, function () {
        root.getSelection().selectAllChildren(out);
        note.textContent = "Your browser blocked copying. The line is selected, so copy it from here.";
      });
    });
    box.append(label, input, out, button, note);
    return box;
  }

  function start() {
    var form = $("pt-form"), error = $("pt-error"), results = $("pt-results"), box = $("pt-paste"), rows = $("pt-rows");
    var rowCount = 0;

    function mode() { return form.elements["pt-mode"].value; }
    function showMode() {
      $("pt-by-paste").hidden = mode() !== "paste";
      $("pt-by-line").hidden = mode() !== "lines";
    }
    function stale() {
      setError("");
      $("pt-stale").hidden = results.hidden;
    }
    function setError(text) {
      error.textContent = text;
      if (text && mode() === "paste") box.setAttribute("aria-invalid", "true");
      else box.removeAttribute("aria-invalid");
    }

    function addRow() {
      var n = ++rowCount;
      var row = el("fieldset", "pt-row");
      row.append(el("legend", "", "Line " + n));
      var kl = el("label", "", "Permission"), k = el("select");
      k.id = "pt-k" + n; kl.htmlFor = k.id;
      Object.keys(KEYS).forEach(function (key) {
        if (/Dictionary$/.test(key)) return;
        var o = el("option", "", KEYS[key].name);
        o.value = key;
        k.append(o);
      });
      k.selectedIndex = (n - 1) % k.options.length;
      var tl = el("label", "", "Text people see"), t = el("input");
      t.type = "text"; t.id = "pt-t" + n; tl.htmlFor = t.id; t.autocomplete = "off";
      var remove = el("button", "button-quiet", "Remove line " + n);
      remove.type = "button";
      remove.hidden = !rows.children.length;
      remove.addEventListener("click", function () {
        row.remove();
        stale();
        $("pt-add").focus();
      });
      row.append(kl, k, tl, t, remove);
      rows.append(row);
      return k;
    }

    function run() {
      var out;
      if (mode() === "paste") {
        out = read(box.value, root.DOMParser);
      } else {
        out = { notes: [], entries: Array.prototype.map.call(rows.children, function (row) {
          return { key: row.querySelector("select").value, value: row.querySelector("input").value };
        }) };
      }
      if (out.error) {
        results.hidden = true;
        $("pt-stale").hidden = true;
        setError(out.error);
        box.focus();
        return;
      }
      setError("");
      $("pt-stale").hidden = true;
      var result = check(out.entries);
      $("pt-summary").textContent = summary(result);
      var list = $("pt-list");
      list.textContent = "";
      var order = { fix: 0, look: 1, language: 2, ok: 3 };
      result.lines.map(function (l, i) { return [l, i]; })
        .sort(function (a, b) { return order[a[0].status] - order[b[0].status] || a[1] - b[1]; })
        .forEach(function (x) { list.append(card(x[0])); });
      var unknown = $("pt-unknown");
      unknown.textContent = "";
      result.unknown.forEach(function (u) {
        var li = el("li");
        li.append(el("code", "", u.key));
        if (typeof u.value === "string") li.append(" ", el("span", "", u.value.slice(0, 300)));
        unknown.append(li);
      });
      $("pt-unknown-box").hidden = !result.unknown.length;
      $("pt-notes").textContent = out.notes.join(" ");
      results.hidden = false;
      $("pt-results-title").focus();
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); run(); });
    form.addEventListener("change", function (e) { if (e.target.name === "pt-mode") showMode(); });
    form.addEventListener("input", stale);
    doc.querySelectorAll("button[data-example]").forEach(function (b) {
      b.addEventListener("click", function () {
        form.elements["pt-mode"].value = "paste";
        showMode();
        box.value = EXAMPLES[b.dataset.example];
        run();
      });
    });
    $("pt-add").addEventListener("click", function () { addRow().focus(); stale(); });
    addRow();
    showMode();
    form.hidden = false;
  }

  start();
})(typeof window === "undefined" ? globalThis : window);
