// App Store listing text check (hq#2925). Word patterns only, all in the browser.
// This file has no page access, so tests can load it in Node. page.js draws the results.
// Apple's limits and quotes were read on developer.apple.com on December 28, 2026.
(function (root) {
  "use strict";

  var MAX_READ = 20000; // Longer text is counted in full, but only this much is read for words.

  var FIELDS = [
    { id: "name", label: "App name", limit: 30, unit: "characters", source: "appInfo", quote: "The name must be at least two characters and no more than 30 characters." },
    { id: "subtitle", label: "Subtitle", limit: 30, unit: "characters", source: "appInfo", quote: "This can\u2019t be longer than 30 characters." },
    { id: "promo", label: "Promotional text", limit: 170, unit: "characters", source: "version", quote: "This property can\u2019t be longer than 170 characters." },
    { id: "keywords", label: "Keywords", limit: 100, unit: "bytes", source: "version", quote: "You can provide up to 100 bytes of content." },
    { id: "description", label: "Description", limit: 4000, unit: "characters", source: "version", quote: "Limited to 4000 characters." },
    { id: "whatsnew", label: "What's New", limit: 4000, unit: "characters", source: "version", quote: "Limited to 4000 characters." }
  ];
  var LABEL = {}, ORDER = {};
  FIELDS.forEach(function (f, i) { LABEL[f.id] = f.label; ORDER[f.id] = i; });

  var SOURCES = {
    names: ["App Review Guidelines, 2.3.7", "https://developer.apple.com/app-store/review/guidelines/#accurate-metadata"],
    platforms: ["App Review Guidelines, 2.3.10", "https://developer.apple.com/app-store/review/guidelines/#accurate-metadata"],
    beta: ["App Review Guidelines, 2.2", "https://developer.apple.com/app-store/review/guidelines/#beta-testing"],
    complete: ["App Review Guidelines, 2.1(a)", "https://developer.apple.com/app-store/review/guidelines/#app-completeness"],
    version: ["App Store Connect Help, platform version information", "https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information"],
    appInfo: ["App Store Connect Help, app information", "https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information"],
    product: ["Creating your product page", "https://developer.apple.com/app-store/product-page/"],
    search: ["App Store search", "https://developer.apple.com/app-store/search/"],
    marketing: ["App Store marketing guidelines", "https://developer.apple.com/app-store/marketing/guidelines/"]
  };

  var CATEGORIES = ["Books", "Business", "Developer Tools", "Education", "Entertainment", "Finance", "Food & Drink", "Games", "Graphics & Design", "Health & Fitness", "Lifestyle", "Magazines & Newspapers", "Medical", "Music", "Navigation", "News", "Photo & Video", "Productivity", "Reference", "Shopping", "Social Networking", "Sports", "Travel", "Utilities", "Weather"];

  // ---- Counting ----
  var segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;

  // What a person sees as one character: an accent, a family emoji or a Chinese character is one.
  function graphemes(text) {
    return segmenter ? Array.from(segmenter.segment(text), function (s) { return s.segment; }) : Array.from(text);
  }
  function byteLength(text) { return new TextEncoder().encode(text).length; }
  function count(text) { return { characters: graphemes(text).length, bytes: byteLength(text), units: text.length }; }

  // Where the text goes past the limit, as a position in the string.
  function cutAt(text, limit, size) {
    var used = 0, at = 0, parts = graphemes(text);
    for (var i = 0; i < parts.length; i++) {
      used += size(parts[i]);
      if (used > limit) return at;
      at += parts[i].length;
    }
    return at;
  }

  // ---- Reading ----
  // One character in, one character out, so positions still match the visitor's text.
  function plain(text) {
    return text.slice(0, MAX_READ).replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, "\"").replace(/[\u00a0\u202f\t]/g, " ").replace(/[\u2010\u2011]/g, "-");
  }

  function find(text, re, keep) {
    var hits = [], m;
    var g = new RegExp(re.source, re.flags.indexOf("g") > -1 ? re.flags : re.flags + "g");
    while ((m = g.exec(text))) {
      if (!m[0]) { g.lastIndex++; continue; }
      if (!keep || keep(text.slice(Math.max(0, m.index - 60), m.index), text.slice(m.index + m[0].length, m.index + m[0].length + 60), m[0])) {
        hits.push({ start: m.index, end: m.index + m[0].length });
      }
    }
    return hits;
  }

  // Looks at most 300 characters each way, so a wall of text stays quick.
  function sentence(text, at) {
    var start = at, end = at;
    while (start > 0 && at - start < 300 && !/[\n!?]/.test(text[start - 1]) && !/[.] /.test(text.slice(start - 1, start + 1))) start--;
    while (end < text.length && end - at < 300 && !/[\n!?]/.test(text[end]) && !/[.](?: |$)/.test(text.slice(end, end + 2))) end++;
    return text.slice(start, end);
  }

  // ---- Other platforms ----
  var STORES = /\bgoogle play\b(?! (?:music|books|movies))|\bplay\.google\.com\b|\bf-droid\b|\baptoide\b|\bharmony ?os\b|\bwear ?os\b|\bamazon app ?store\b|\bapp ?gallery\b|\baltstore\b|\bwindows phone\b|\bwindows mobile\b|\bapks?\b/i;
  var ANDROID_SURE = /\bandroid[ -](?:phones?|devices?|tablets?|users?|versions?|apps?|auto|tv|wear|os|studio|watch(?:es)?|market|\d+)\b|\b(?:ios|iphones?|ipads?|apple)(?: devices| users)?\s*(?:and|&|\/|,|or|\+)\s*android\b|\bandroid\s*(?:and|&|\/|,|or|\+)\s*(?:ios|iphones?|ipads?|apple|the web|web|windows)\b|\b(?:for|on|to|via) android\b(?=\s*(?:$|[.,;:)!?\n]|and\b|or\b|too\b|as well|soon|now\b|with\b))/i;
  var ROBOTS = /\b(?:robots?|robotic|androids|cyborgs?|humanoids?|sci-?fi|science fiction|mechs?|droids?)\b/i;
  var SHOP_PLAY = /\b(?:pretend|cashier|shopkeeper|supermarket|toys?|toddlers?|grocery)\b/i;

  // ---- Prices ----
  var AMOUNT = /[$\u20ac\u00a3\u00a5\u20b9]\s?\d[\d.,]*\d|[$\u20ac\u00a3\u00a5\u20b9]\s?\d|\b\d+(?:[.,]\d\d?)?\s?(?:\u20ac|usd\b|eur\b|gbp\b|dollars?\b|euros?\b)|\b\d{1,3}\s?% (?:off|discount)\b|\bhalf[- ]price\b|\bon sale\b|\b(?:flash|holiday|launch|black friday) sale\b|\blimited[- ]time (?:offer|price)\b|\blifetime deal\b/i;
  var FREE_BEFORE = /(?:-|\b(?:gluten|dairy|nut|sugar|egg|wheat|lactose|soy|meat|smoke|alcohol|drug|stress|pain|debt|duty|toll|tax|cruelty|hands|ads?|caffeine|grain|allergen|allergy|carb|fat|salt|oil|plastic|waste|screen|phone|distraction|clutter|anxiety|worry|fear|risk|germ|spam|rent|car|chemical|fragrance|mess|noise|guilt|hassle|nicotine|cage|set|break|feel|roam|born|be) )$/i;
  var FREE_AFTER = /^(?:-(?:range|form|style|flow|hand|roam|to)|\s+(?:yourself|your|my|the|up|time|hands?|throws?|kicks?|weights?|diving|dives?|divers?|fall|range|will|flow|form|style|spirit|world|roam|running|radicals?|speech|verse|agents?|climb|climbing|solo|jazz|birds?|swim|swimming|library|parking|wi-?fi|concerts?|events?|museums?|things)\b)/i;
  var PAID_WORDS = /\b(?:subscri\w+|premium|pro|plus|upgrade|unlock\w*|in-app|trial|billed|one-time|lifetime|membership)\b/i;

  // ---- Claims ----
  var PRODUCT = "(?:apps?|games?|tools?|tracker|planner|editor|scanner|calculator|calendar|browser|keyboard|player|reader|translator|vpn|timer|manager|organizer|maker|assistant|coach|diary|journal|log|notebook|software)";
  var BEST_BEFORE = /(?:\b(?:personal|your|my|our|their|his|her|season|at|do|did|find|finds|finding|see|pick|choose|know|discover|track|for|of|catch|save|share|keep|get|which|when|beat)(?: the| its)? )$/i;
  var BEST_AFTER = /^[ -](?:before|by|friends?|man|times?|scores?|days?|of|practices?|buds?|sellers?|laps?|shots?|moments?|self|foot|hours?|western|efforts?|dad|mom|results?|lifts?|sets?)\b/i;
  var CLAIMS = [
    new RegExp("\\bbest(?: [\\w'-]+){0,3} " + PRODUCT + "\\b", "i"),
    /\bbest(?: [\w'-]+){0,4} (?:on|in) the app store\b/i,
new RegExp("(?:#|\\bno\\. ?|\\bnumber )(?:1|one)(?: [\\w'-]+){0,4} " + PRODUCT + "\\b", "i"),
    /\b(?:rated|voted) (?:the )?(?:#|no\. ?|number )(?:1|one)\b(?!\d)|(?:^|[.!?\n])\s*#1 (?:for|in|on)\b/i,
    /\btop[- ]rated\b/i,
    new RegExp("\\b(?:world|nation|america|europe|planet)'s (?:best|first|only|most|leading|fastest|smartest|easiest|#1)(?: [\\w'-]+){0,4} " + PRODUCT + "\\b", "i"),
    new RegExp("\\bmost (?:popular|advanced|accurate|trusted|powerful|downloaded|loved)(?: [\\w'-]+){0,3} " + PRODUCT + "\\b", "i"),
    /\bguaranteed (?:results|to|success|weight loss)\b|\b(?:results|success) guaranteed\b|\b100% (?:accurate|accuracy|guaranteed|effective)\b/i
  ];

  // ---- Unfinished text ----
  var LEFTOVER = [
    /\blorem ipsum\b[^\n]*/i,
    /\{\{[^{}\n]{0,60}\}\}|\$\{[^{}\n]{1,60}\}/,
    /[\[<](?:your|insert|add|enter|app name|app description|company|description|subtitle|keywords?|link|url|website|email|version|date|tbd|todo|xx+|feature \d)\b[^\]>\n]{0,60}[\]>]/i,
    /\b(?:insert|enter|add) (?:your )?(?:text|description|title|name|copy) here\b|\b(?:your|description|text|title) (?:text |description )?goes here\b|\byour (?:app name|text|description) here\b/i,
    /\bTODO\b(?= ?:)|(?:^|\n)TODO\b(?! lists?)|\bTBD\b|\bFIXME\b|\bXXXX+\b/,
    /\bplaceholder text\b/i,
    /\btest test\b|\btest (?:description|app description|subtitle|keywords?)\b|\bthis is (?:just )?a test(?=\s*(?:$|[.!\n]))|\basdf\w*\b/i,
    /\b(?:https?:\/\/)?(?:[\w-]{1,63}\.){0,3}example\.(?:com|org|net)\b\S*|\bhttps?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.|10\.0\.|staging[.-]|dev\.|test\.)\S*/i
  ];
  var WHOLE_LEFTOVER = /^\s*(?:test(?:ing)?\s?\d*|test app|my app|app name|title|subtitle|description|keywords?|promotional text|what's new|tbd|todo|tba|n\/a|foo(?: ?bar)?|x{3,}|\.{2,})\s*$/i;

  // ---- Beta ----
  var BETA = [
    /\b(?:public|open|closed|early|private) (?:beta|alpha)\b/i,
    /\b(?:beta|alpha)[ -](?:version|release|build|software|phase|stage|app)\b/i,
    /\b(?:in|still|currently|this is a) beta\b(?! (?:decay|waves?|carotene|cells?|blockers?|amyloid|state|testers?|readers?))/i,
    /\bearly access\b(?! to\b)/i,
    /\bpre-?release (?:version|build)\b/i,
    /\b(?:demo|trial) (?:version|build)\b(?! of (?:your|a|the) (?:song|track))/i,
    /\btestflight\b/i
  ];
  var BETA_OVER = /\b(?:no longer|out of|left|after|since)\b/i;
  var BETA_LETTERS = /\b(?:alpha|gamma|delta|greek|climb\w*|boulder\w*|crag\w*)\b/i;

  // ---- Names of others ----
  // Only names that are not also everyday words. Words such as signal, notion, slack or calm are left out on purpose.
  var BRANDS = /\b(?:instagram|tiktok|facebook|whatsapp|youtube|snapchat|spotify|netflix|twitter|pinterest|linkedin|reddit|duolingo|chatgpt|openai|capcut|canva|photoshop|lightroom|evernote|trello|strava|myfitnesspal|fitbit|roblox|minecraft|fortnite|pok[e\u00e9]mon|candy crush|angry birds|clash of clans|airbnb|doordash|venmo|paypal|cash app|shazam|soundcloud|google maps|google translate|google(?! play)|gmail|waze|quickbooks|wordle|scrabble|tetris|disney|nintendo|playstation|xbox|dropbox|microsoft|grammarly|quizlet|goodreads|snapseed|vsco|facetune|picsart|samsung|huawei)\b/i;

  // ---- Keywords ----
  var FILLER = /^(?:the|to|and|a|an|of|for|with|or|in|on)$/i;
  var GENERIC = /^(?:apps?|games?|application)$/i;
  var NO_SPACES = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/;
  var SAME = { news: 1, series: 1, species: 1, lens: 1, gas: 1, bus: 1, yes: 1, maths: 1, chess: 1 };

  function singular(word) {
    if (word.length < 4 || SAME[word] || /(?:ss|us|is)$/.test(word)) return word;
    if (/[^aeiou]ies$/.test(word) && word.length > 4) return word.slice(0, -3) + "y";
    if (/(?:ch|sh|x|ss|zz)es$/.test(word)) return word.slice(0, -2);
    return /s$/.test(word) ? word.slice(0, -1) : word;
  }

  function words(text, offset) {
    var out = [], m, re = /[\p{L}\p{N}\p{M}]+(?:'[\p{L}]+)?/gu;
    while ((m = re.exec(text))) out.push({ text: m[0].normalize("NFC").toLowerCase(), start: offset + m.index, end: offset + m.index + m[0].length });
    return out;
  }

  function terms(text) {
    var out = [], at = 0;
    text.split(/[,\uff0c\u3001;\n]/).forEach(function (part) {
      var lead = part.length - part.trimStart().length, body = part.trim();
      if (body) out.push({ text: body, start: at + lead, end: at + lead + body.length });
      at += part.length + 1;
    });
    return out;
  }

  // ---- The check ----
  function check(input, category) {
    var raw = {}, text = {}, all = "", findings = [];
    FIELDS.forEach(function (f) {
      raw[f.id] = String(input[f.id] == null ? "" : input[f.id]).replace(/\r\n?/g, "\n");
      text[f.id] = plain(raw[f.id]);
      all += text[f.id] + "\n";
    });
    var counts = {};
    FIELDS.forEach(function (f) { counts[f.id] = count(raw[f.id]); });

    function add(id, level, by, title, why, quote, source, hits) {
      if (!hits.length) return;
      hits.sort(function (a, b) { return ORDER[a.field] - ORDER[b.field] || a.start - b.start || b.end - a.end; });
      var last = null;
      hits = hits.filter(function (h) {
        if (last && last.field === h.field && h.start < last.end) return false;
        last = h;
        return true;
      });
      hits.forEach(function (h) { h.text = raw[h.field].slice(h.start, h.end); });
      findings.push({ id: id, level: level, by: by, title: title, why: why, quote: quote, source: source, hits: hits });
    }
    function scan(fields, patterns, keep) {
      var out = [];
      fields.forEach(function (field) {
        [].concat(patterns).forEach(function (re) {
          find(text[field], re, keep).forEach(function (h) {
            // Leave out the spaces and marks a pattern needed for context.
            var lead = text[field].slice(h.start, h.end).search(/[^\s.!?]/);
            out.push({ field: field, start: h.start + Math.max(lead, 0), end: h.end });
          });
        });
      });
      return out;
    }

    // Limits
    FIELDS.forEach(function (f) {
      var c = counts[f.id], over = c[f.unit] - f.limit;
      if (over > 0) {
        var size = f.unit === "bytes" ? byteLength : function () { return 1; };
        var why = "It has " + c[f.unit].toLocaleString("en-US") + " " + f.unit + ", " + over.toLocaleString("en-US") + " over the limit of " + f.limit.toLocaleString("en-US") + ". The part past the limit is marked.";
        if (f.id === "keywords" && c.characters <= f.limit) why += " It has only " + c.characters + " characters. Apple's field reference says 100 bytes, and two other Apple pages say 100 characters. Accented letters take 2 bytes each and Chinese characters take 3. We count bytes, the stricter one. App Store Connect has the last word.";
        add("limit", "rule", "Apple", f.label + " is too long", why, f.quote, f.source, [{ field: f.id, start: cutAt(raw[f.id], f.limit, size), end: raw[f.id].length }]);
      } else if (f.unit === "characters" && c.units > f.limit) {
        add("limit", "advice", "us", f.label + " may be too long", "It is within the limit when an emoji or an accented letter counts as one character, as we count here. Some systems count one emoji as 2 or more, and that way this text has " + c.units.toLocaleString("en-US") + ". Apple does not say on the page we read which way it counts, so check the field in App Store Connect.", f.quote, f.source, [{ field: f.id, start: 0, end: raw[f.id].length }]);
      }
    });
    if (raw.name.trim() && counts.name.characters < 2) add("limit", "rule", "Apple", "App name is too short", "Apple asks for at least two characters.", FIELDS[0].quote, "appInfo", [{ field: "name", start: 0, end: raw.name.length }]);

    // Other platforms
    var everywhere = FIELDS.map(function (f) { return f.id; });
    var platform = scan(everywhere, [STORES, ANDROID_SURE]);
    if (!ROBOTS.test(all)) platform = platform.concat(scan(everywhere, /\bandroid\b/i));
    platform = platform.concat(scan(everywhere, /\bplay store\b/i, function (before, after, hit) {
      return /P\w+ S/.test(hit) || !SHOP_PLAY.test(all);
    }));
    platform = platform.concat(scan(everywhere, /\bGalaxy Store\b/));
    // Mark the one word, not the words around it that showed what it means.
    platform.forEach(function (h) {
      var at = text[h.field].slice(h.start, h.end).search(/\bandroid\b/i);
      if (at > -1) { h.start += at; h.end = h.start + 7; }
    });
    add("platform", "rule", "Apple", "Another mobile platform or store is named",
      "Take it out, even when it is true. The one exception Apple gives is interactive functionality it has approved.",
      "don\u2019t include names, icons, or imagery of other mobile platforms or alternative app marketplaces in your app or metadata, unless there is specific, approved interactive functionality.", "platforms", platform);

    // Prices
    add("price", "rule", "Apple", "A price or an offer in the name, subtitle or keywords",
      "Prices belong in the price field. The App Store shows them on the page.",
      "Metadata such as app names, subtitles, screenshots, and previews should not include prices, terms, or descriptions that are not specific to the metadata type.", "names",
      scan(["name", "subtitle", "keywords"], AMOUNT));
    add("price", "rule", "Apple", "\"Free\" in the name, subtitle or keywords",
      "Apple's rule says prices and does not name this word. We read it as pricing, and so may a reviewer. If it means something else here, such as free time, skip this one.",
      "don\u2019t try to pack any of your metadata with trademarked terms, popular app names, pricing information, or other irrelevant phrases just to game the system.", "names",
      scan(["name", "subtitle", "keywords"], /\bfree\b/i, function (before, after) { return !FREE_BEFORE.test(before) && !FREE_AFTER.test(after); }));
    add("descprice", "advice", "Apple", "A set price in the description",
      "The price differs by country, so this line can be wrong for some readers. This is Apple's advice for descriptions, not a rule. Saying that something costs extra is still needed.",
      "Also avoid including specific prices in your app description.", "product",
      scan(["description"], /[$\u20ac\u00a3]\s?\d[\d.,]*\d|[$\u20ac\u00a3]\s?\d/).filter(function (h) { return PAID_WORDS.test(sentence(text.description, h.start)); }));

    // Unfinished text
    var leftover = scan(everywhere, LEFTOVER);
    everywhere.forEach(function (field) { if (WHOLE_LEFTOVER.test(text[field])) leftover.push({ field: field, start: 0, end: raw[field].trimEnd().length }); });
    add("placeholder", "rule", "Apple", "Text that looks unfinished", "It reads like a stand-in for words or a link that never got written. Replace it or delete it.",
      "placeholder text, empty websites, and other temporary content should be scrubbed before submission.", "complete", leftover);

    // Beta wording
    var beta = scan(everywhere, BETA).filter(function (h) { return !BETA_OVER.test(sentence(text[h.field], h.start)); });
    if (!BETA_LETTERS.test(text.name + " " + text.subtitle)) beta = beta.concat(scan(["name", "subtitle"], /[[(]\s*(?:beta|alpha|demo)\s*[\])]|\b(?:beta|demo)(?=\s*$)/i));
    add("beta", "rule", "Apple", "Wording that says the app is a test or a trial version", "Apple's rule is about the app itself. If yours is finished, these words can still make it sound as if it is not. A free trial of a paid plan is a different thing and is fine.",
      "Demos, betas, and trial versions of your app don\u2019t belong on the App Store", "beta", beta);

    // Claims
    function notMine(before, after, hit) { return !/^best\b/i.test(hit) || !BEST_BEFORE.test(before); }
    var claimWhy = "Nobody can check it, so say what the app does instead.";
    var headline = scan(["name", "subtitle"], CLAIMS, notMine).concat(scan(["name", "subtitle"], /\bbest\b|^\s*#1\b/i, function (before, after) { return !BEST_BEFORE.test(before) && !BEST_AFTER.test(after); }));
    add("claim", "rule", "Apple", "A claim in the subtitle that cannot be checked", claimWhy,
      "App subtitles are a great way to provide additional context for your app; they must follow our standard metadata rules and should not include inappropriate content, reference other apps, or make unverifiable product claims.", "names",
      headline.filter(function (h) { return h.field === "subtitle"; }));
    add("claim", "advice", "us", "A claim worth a second look", "Apple's line about claims that cannot be checked names subtitles. Elsewhere this is our advice: say what the app does, or say who gave the award and when.", "", "",
      headline.filter(function (h) { return h.field === "name"; }).concat(scan(["promo", "keywords", "description", "whatsnew"], CLAIMS, notMine)));

    // Links and HTML
    add("html", "rule", "Apple", "HTML in the description", "The tags would show up as text. Use line breaks and plain words.", "The description should be in plain text, with line breaks as needed. HTML format isn't supported.", "version",
      scan(["description"], /<\/?(?:b|i|u|p|br|hr|strong|em|ul|ol|li|a|h[1-6]|div|span|font|img|center)\b[^<>]{0,200}>|&(?:amp|nbsp|lt|gt|quot|#\d{2,5});/i));
    add("link", "advice", "us", "A web address where it takes up space", "App Store Connect has its own fields for your support page and your website. Use this space for words about the app.", "", "",
      scan(["name", "promo"], /\b(?:https?:\/\/|www\.)\S+/i).concat(scan(["subtitle", "keywords"], /\b(?:https?:\/\/|www\.)[^\s,]+|\b[\w-]{1,63}\.(?:com|net|org|io|app|dev)\b[^\s,]*/i)));

    // Names of other apps, companies and Apple products
    add("othername", "rule", "Apple", "Another app or company is named in the keywords", "If the name is yours, or you have permission in writing, keep it and say so in your notes for App Review.", "Names of other apps or companies aren't allowed.", "version", scan(["keywords"], BRANDS));
    add("othername", "rule", "Apple", "Another app or company is named in the name or subtitle", "If your app works with that service, say so in the description instead. If the name is yours, or you have permission in writing, skip this one.",
      "they must follow our standard metadata rules and should not include inappropriate content, reference other apps, or make unverifiable product claims.", "names", scan(["name", "subtitle"], BRANDS));
    add("applename", "rule", "Apple", "\"Apple Vision Pro\" in the app name", "Move it to the description.", "The phrase \u201cApple Vision Pro\u201d can\u2019t be included in your app name, but it can be included in your app description.", "marketing", scan(["name"], /\bapple vision pro\b/i));
    add("applename", "advice", "Apple", "The app name starts with an Apple product", "Put your own name first, as in \"Example Planner for iPad\". This line is from Apple's marketing guidelines.", "Don\u2019t say iPhone app name.", "marketing", scan(["name"], /^\s*(?:iphone|ipad|apple watch|apple tv)\b/i));
    add("applename", "advice", "us", "An Apple product or service in the keywords", "Every app in the store runs on an Apple device, so this word says little about yours. Naming the device in your description, as in \"for iPhone and iPad\", is fine. Keep the keyword only if it describes a feature.", "", "", scan(["keywords"], /\b(?:iphone|ipad|ios|itunes|app store)\b/i));

    keywordTips();

    function keywordTips() {
      var k = text.keywords, list = terms(k);
      if (!list.length) return;
      function hit(w) { return { field: "keywords", start: w.start, end: w.end }; }

      add("short", "rule", "Apple", "A keyword of one or two characters", "Apple asks for more than two. We skip Chinese, Japanese and Thai here, where two characters are often a whole word.", "One or more keywords (each greater than two characters) describing your app.", "version",
        list.filter(function (t) { return graphemes(t.text).length < 3 && !NO_SPACES.test(t.text); }).map(hit));

      var used = {}, seen = {}, repeats = [], twice = [], plurals = [];
      words(text.name + "\n" + text.subtitle, 0).forEach(function (w) { if (!FILLER.test(w.text) && w.text.length > 1) used[singular(w.text)] = true; });
      var title = (text.name + "\n" + text.subtitle).toLowerCase();
      list.forEach(function (t) {
        if (NO_SPACES.test(t.text)) {
          if (Array.from(t.text).length > 1 && title.indexOf(t.text.toLowerCase()) > -1) repeats.push(hit(t));
          else if (seen["=" + t.text]) twice.push(hit(t));
          seen["=" + t.text] = t.text;
          return;
        }
        words(t.text, t.start).forEach(function (w) {
          if (FILLER.test(w.text) || GENERIC.test(w.text) || w.text.length < 2) return;
          // The "free" in "nut-free, dairy free" is part of another word, not a repeat.
          if (w.text === "free" && w.start > t.start) return;
          var base = singular(w.text);
          if (used[base]) repeats.push(hit(w));
          else if (seen["=" + base]) (seen["=" + base] === w.text ? twice : plurals).push(hit(w));
          else seen["=" + base] = w.text;
        });
      });
      add("waste", "advice", "Apple", "Words already in your name or subtitle", "Search already reads your name, and Apple's search page says the same about the subtitle. Drop these to make room for other words.", "Your app is searchable by app name and company name, so you shouldn't duplicate these values in the keyword list.", "version", repeats);
      add("waste", "advice", "Apple", "Singular and plural of the same word", "Keep one of the two.", "Plurals of words you\u2019ve already included, such as \u201cclimbs\u201d and \u201cclimb,\u201d as these are considered duplicates.", "search", plurals);
      add("waste", "advice", "Apple", "The same word twice", "Once is enough.", "Duplicate words", "product", twice);

      if (category) {
        var cat = {};
        words(category, 0).forEach(function (w) { cat[singular(w.text)] = true; });
        add("waste", "advice", "Apple", "Your category's name", "The category already counts in search.", "Names of categories or the word \u201capp\u201d", "product",
          list.filter(function (t) { return words(t.text, 0).every(function (w) { return cat[singular(w.text)]; }); }).map(hit));
      }

      var spaces = find(k, /[,\uff0c\u3001;] +(?=\S)| +(?=[,\uff0c\u3001;])/).map(function (h) { return { field: "keywords", start: h.start, end: h.end, label: "space in \"" + (/[^,\s]*$/.exec(k.slice(Math.max(0, h.start - 40), h.start))[0] + k.slice(h.start, h.end) + /^[^,\s]*/.exec(k.slice(h.end, h.end + 40))[0]).trim() + "\"" }; });
      add("waste", "advice", "Apple", "Spaces next to the commas", (spaces.length === 1 ? "Each space counts" : "Each of these " + spaces.length + " spaces counts") + " toward the limit. Spaces inside a phrase, such as real estate, are fine.", "with terms separated by commas and no spaces.", "search", spaces);

      var weak = [];
      list.forEach(function (t) {
        if (GENERIC.test(t.text) || FILLER.test(t.text)) { weak.push(hit(t)); return; }
        var m = /(\s)apps?$/i.exec(t.text);
        if (m) weak.push({ field: "keywords", start: t.start + m.index + 1, end: t.end });
        m = /^the\s/i.exec(t.text);
        if (m) weak.push({ field: "keywords", start: t.start, end: t.start + 3 });
      });
      add("waste", "advice", "Apple", "Words that add little", "Apple says to avoid terms such as app and game, and filler words such as the and to.", "Generic terms that are too broad for your app or category, such as \u201capp\u201d or \u201cgame.\u201d", "search", weak);

      add("waste", "advice", "Apple", "Special characters", "Apple says to avoid characters such as # and @ here. The exception is your own brand.", "unless they\u2019re part of your brand identity.", "product", scan(["keywords"], /[#@](?=\w)|[!*\u2122\u00ae]/));

      if (list.length === 1 && list[0].text.split(/\s+/).length > 3) add("waste", "advice", "Apple", "No commas between the keywords", "Put a comma between separate keywords. Without one, this may be read as a single long phrase.", "Keywords are limited to 100 characters total, with terms separated by commas and no spaces.", "search", [hit(list[0])]);
      add("waste", "advice", "us", "Separators that are not plain commas", "Apple says to separate keywords with commas and does not mention other marks. A plain comma is the safe choice, and it takes 1 byte.", "", "", scan(["keywords"], /[\uff0c\u3001;]|\n(?=\S)/));
    }

    var order = { rule: 0, advice: 1 };
    findings.sort(function (a, b) { return order[a.level] - order[b.level]; });
    findings.forEach(function (f, i) { f.number = i + 1; });

    var links = [];
    ["description", "whatsnew"].forEach(function (field) {
      find(text[field], /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+/i).forEach(function (h) {
        links.push(raw[field].slice(h.start, h.end).replace(/[.,;:)]+$/, ""));
      });
    });
    return {
      empty: !all.trim(),
      cut: FIELDS.some(function (f) { return raw[f.id].length > MAX_READ; }),
      filled: FIELDS.filter(function (f) { return raw[f.id].trim(); }).map(function (f) { return f.id; }),
      counts: counts, findings: findings, links: links, text: raw
    };
  }

  // One field's text cut into plain and marked pieces, for the marked copy.
  function pieces(raw, field, findings) {
    var opens = {}, closes = {}, edges = [0, raw.length], on = [], out = [], any = false;
    findings.forEach(function (f) {
      f.hits.forEach(function (h) {
        if (h.field !== field || h.end <= h.start) return;
        any = true;
        (opens[h.start] = opens[h.start] || []).push(f.number);
        (closes[h.end] = closes[h.end] || []).push(f.number);
        edges.push(h.start, h.end);
      });
    });
    if (!any) return [];
    edges = Array.from(new Set(edges)).sort(function (a, b) { return a - b; });
    for (var i = 0; i < edges.length - 1; i++) {
      var ending = closes[edges[i]] || [];
      on = on.filter(function (n) { return ending.indexOf(n) < 0; }).concat(opens[edges[i]] || []);
      out.push({ text: raw.slice(edges[i], edges[i + 1]), numbers: on.slice().sort(function (a, b) { return a - b; }) });
    }
    return out;
  }

  var api = { FIELDS: FIELDS, LABEL: LABEL, SOURCES: SOURCES, CATEGORIES: CATEGORIES, count: count, check: check, pieces: pieces, singular: singular };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.listingCheck = api;
})(typeof window !== "undefined" ? window : globalThis);
