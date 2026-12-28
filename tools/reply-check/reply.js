// App Review reply checker (hq#2838). Word patterns only, all in the browser.
// check() is pure and has no page access, so tests can load this file in Node.
(function (root) {
  "use strict";

  var LIMIT = 4000; // Shown on the reply box in Apple's help page, read December 28, 2026.
  var LONG_WORDS = 350; // Our own line, about a two minute read.
  var MAX_READ = 20000;

  var EXAMPLES = {
    weak: {
      kind: "fixed",
      text: "Hello,\n\nYour reviewer clearly did not even open the app. It works fine on our side. Other apps already do the same thing, and version 1.2 was approved last month with this screen.\n\nWe fixed the issue. We will add the missing export button in the next update.\n\nYou can log in with test@example.com, password: Sourdough22\n\nWe are a small team and this launch is very important to our business. Please approve the app as soon as possible.\n\n[Your name]"
    },
    good: {
      kind: "fixed",
      text: "Hello,\n\nThis is about Guideline 2.1 and your message on Example Bread Timer, version 1.3 (build 48).\n\nThe crash on the Export screen came from a recipe with no photo. We fixed it in build 48 and tested it on iPhone 15 with iOS 26.1 and iPad Air with iPadOS 26.1.\n\nTo see it:\n1. Sign in with the demo account. The details are in App Review Information.\n2. Tap Recipes, then Rye Loaf.\n3. Tap Export. The file opens in the share sheet.\n\nA screen recording is attached.\n\nThank you,\nThe Example Bread Timer team"
    }
  };

  // One character in, one character out, so positions still match the visitor's text.
  function plain(text) {
    return text.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, "\"").replace(/[\u00a0\u202f]/g, " ");
  }

  function blank(match) { return match.replace(/[^\n]/g, " "); }

  // Words inside quotes, and lines pasted from Apple's message, are not the visitor's own.
  function own(text) {
    return text.replace(/^[ \t]*>.*$/gm, blank).replace(/"[^"\n]{1,300}"/g, blank);
  }

  function sentenceAt(text, at) {
    var start = at;
    while (start > 0 && !/[\n!?]/.test(text[start - 1]) && !(text[start - 1] === "." && /\s/.test(text[start] || " "))) start--;
    var end = at;
    while (end < text.length && !/[\n!?]/.test(text[end]) && !(text[end] === "." && /\s/.test(text[end + 1] || " "))) end++;
    return text.slice(start, end);
  }

  function find(text, patterns, skip) {
    var hits = [];
    patterns.forEach(function (re) {
      var g = new RegExp(re.source, re.flags.indexOf("g") > -1 ? re.flags : re.flags + "g");
      var m;
      while ((m = g.exec(text))) {
        if (!m[0]) { g.lastIndex++; continue; }
        var lead = m[0].search(/[^\s.,;:!?(]/);
        var start = m.index + Math.max(lead, 0);
        var end = m.index + m[0].replace(/\s+$/, "").length;
        if (end > start && !(skip && skip.test(sentenceAt(text, start)))) hits.push({ start: start, end: end });
      }
    });
    hits.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    return hits.filter(function (h, i) { return !hits.slice(0, i).some(function (p) { return h.start < p.end; }); });
  }

  // ---- Language ----
  var ENGLISH = "the and to is in of we you your it our for this that with on was are have not please a an be from now if any can or i my app has at when what there here";
  var OTHER = "de la le les des est et vous nous une pour dans votre que el los las una por con para su es en y se nuestra hemos der die das und ist nicht wir sie ein eine mit auf haben ihre bitte il di che per non abbiamo o os uma nao voc\u00ea em do da het een van niet wij hebben ve bir bu i\u00e7in och att det som inte na nie jest si\u0119";
  function bag(words) { var o = Object.create(null); words.split(" ").forEach(function (w) { o[w] = true; }); return o; }
  var ENGLISH_SET = bag(ENGLISH), OTHER_SET = bag(OTHER);

  function readable(text) {
    var letters = text.match(/\p{L}/gu) || [];
    var latin = text.match(/\p{Script=Latin}/gu) || [];
    if (letters.length > 3 && latin.length < letters.length * 0.6) return "other";
    var words = text.toLowerCase().match(/[\p{L}']+/gu) || [];
    if (words.length < 5) return "short";
    var en = 0, other = 0;
    words.forEach(function (w) { if (ENGLISH_SET[w]) en++; if (OTHER_SET[w]) other++; });
    if (other > en && other / words.length > 0.12) return "other";
    if (en / words.length < 0.08 && words.length > 11) return "other";
    return "english";
  }

  // ---- Words that get in the way ----
  var FLAGS = [
    {
      id: "blame",
      title: "This may read as blaming the reviewer",
      advice: "Try saying what the app does and where to see it. If they missed something, point to the exact screen.",
      patterns: [
        /\b(?:your|the) (?:reviewers?|review team|team)(?: \w+)? (?:clearly|obviously|failed to|did not even|didn't even|did not bother|didn't bother|never (?:even|bothered|opened|tested|read|tried)|is wrong|are wrong|was wrong|made a mistake|is incompetent|are incompetent|has no idea|have no idea)\b(?: (?:did not|didn't|never)(?: even)?)?/i,
        /\byou(?: people| guys)? (?:clearly|obviously|did not even|didn't even|did not bother|didn't bother|failed to|are wrong|are mistaken|made a mistake|never (?:even|bothered|tested|opened|read))\b/i,
        /\b(?:your|the) reviewers? must (?:not have|have missed|have ignored)\b/i,
        /\bdid you even\b/i, /\byour (?:mistake|error|fault|incompetence)\b(?! message)/i,
        /\b(?:this|that|it|your (?:decision|rejection|review)|the (?:decision|rejection)) (?:is|was|seems) (?:totally |completely |very |so |just |simply |really |absolutely |clearly )?(?:unfair|ridiculous|absurd|unacceptable|nonsense|a joke|outrageous|insane|a waste of (?:our |my )?time)\b/i,
        /\b(?:unfair|ridiculous|absurd|unacceptable|baseless|arbitrary) (?:rejection|decision|treatment|review)\b/i,
        /\b(?:wasted?|wasting) (?:of )?(?:our|my) time\b/i, /\bunfairly (?:rejected|treated)\b/i,
        /\b(?:incompetent|stupid|idiotic|idiots?|lazy (?:reviewers?|review))\b/i
      ]
    },
    {
      id: "sarcasm",
      title: "This may read as sarcasm or shouting",
      advice: "Try the plain version of the same point. Tone is easy to misread in a short message.",
      patterns: [
        /\bthanks for nothing\b/i, /\bgood luck (?:finding|with that|running)\b/i, /\bcongratulations on\b/i, /\boh,? (?:really|great|wow)\b/i,
        /(?:^|[.!?]\s+)(?:wow|bravo|great job|nice work|slow clap)\b[,.!]*/im, /\bwith all due respect\b/i, /\bas (?:we|i)(?:'ve| have)? (?:already )?(?:told|explained|said)(?: to)?(?: you)? (?:many|several|multiple|a hundred|a thousand|countless) times\b/i,
        /\bfor the (?:hundredth|thousandth|millionth|last|tenth) time\b/i, /\b(?:lol|smh|facepalm)\b/i, /[!?]{2,}/, /\b(?:[A-Z][A-Z']+[ ,]+){4,}[A-Z][A-Z']+(?=[^\n]*[.!?])/, /\u{1F644}|\u{1F926}|\u{1F621}|\u{1F620}|\u{1F92C}/u
      ]
    },
    {
      id: "plead",
      title: "This asks for sympathy or approval, not a check",
      advice: "Consider cutting it. A reviewer can act on a change, a screen or a step. Apple's own example of an incomplete appeal is one that says the app is important to the business.",
      patterns: [
        /\b(?:we|i)(?:'re| are| am|'m)? (?:beg(?:ging)?|desperate|pleading)\b/i, /\bplease,? please\b/i,
        /\bplease (?:just |kindly )?(?:approve|accept|pass) (?:our|my|the|this|it)\b/i, /\bkindly (?:approve|accept) (?:our|my|the|this|it)\b/i,
        /\b(?:very |so |extremely |really )?important (?:to|for) (?:our|my) (?:business|company|family|startup|career)\b/i,
        /\b(?:our|my) (?:livelihood|family|families|income|savings?|future|jobs?) (?:depends?|is at stake|are at stake)\b/i,
        /\b(?:we|i)(?:'re| are| am|'m) (?:just |only )?a (?:small|tiny|solo|one-person|one person|poor) (?:team|company|developer|startup|studio|business)\b/i,
        /\b(?:losing|lost|lose) (?:money|customers|revenue|sales)\b/i, /\b(?:have|has|had) mercy\b/i,
        /\b(?:worked|working|spent) (?:so hard|day and night|months|years) on (?:this|it)\b/i,
        /\bgive us (?:a|one more|another) chance\b/i,
        /\b(?:we|i|(?:our|my) (?:company|business|studio|startup|team))\b(?: \w+){0,4} bankrupt(?:cy)?\b/i
      ],
      skip: /\b(?:app|feature|screen|report|chart|alert) (?:shows?|warns?|tells?|helps?)\b/i
    },
    {
      id: "threat",
      title: "This may read as a threat",
      advice: "We suggest cutting it. Apple's guidelines ask developers to treat people with respect in App Store Connect replies. To dispute the decision, use Apple's separate appeal form.",
      patterns: [
        /\b(?:we|i)(?:'ll| will| may| might| can| could|'re| are| am|'m)?(?: \w+){0,3} (?:legal action|sue (?:you|apple)|a lawsuit)\b/i,
        /\b(?:our|my) (?:lawyers?|attorneys?|legal team) (?:will|is going|are going|may|would|has been|have been|is ready)\b/i, /\bhear from (?:our|my) (?:lawyers?|attorneys?|legal team)\b/i, /\bcontact(?:ing|ed)? (?:our|my) (?:lawyers?|attorneys?)\b/i,
        /\b(?:go|going|talk|talking|speak|contact|contacting|tell) (?:to )?the (?:press|media|newspapers?|regulators?|ftc|european commission)\b/i,
        /\b(?:post|posting|write|tweet|publish|share)(?:ing)? (?:about )?(?:this|your (?:rejection|decision|behavior)|what happened) (?:on|to|all over) (?:twitter|x|social media|reddit|linkedin|hacker news|youtube|our blog|my blog)\b/i,
        /\bantitrust\b/i, /\b(?:forced|obliged|compelled) to (?:\w+ )?legal action\b/i, /\bsee you in court\b/i, /\breport you (?:to|for)\b/i, /\bor else\b(?=\s*(?:[.!]|we\b|i\b|$))/im, /\byou(?:'ll| will) (?:regret|be sorry)\b/i, /\bthis is your (?:last|final) (?:chance|warning)\b/i
      ]
    },
    {
      id: "promise",
      title: "This promises something for later",
      advice: "A reviewer can only check the build they have. Try saying what is already different in it, or leave this out.",
      patterns: [
        /\b(?:we|i)(?:'ll| will|'re going to| are going to|'m going to| am going to| plan to| intend to| promise(?: to)?| hope to) (?:also |then |soon |definitely |certainly |try to |be )?(?:fix|fixing|remove|removing|add|adding|change|changing|update|updating|improve|improving|implement|implementing|correct|correcting|release|releasing|address|addressing|resolve|resolving|redesign|redesigning|rewrite|replace|replacing|build|building|look into|work on|make sure|submit|do better)\b/i,
        /\b(?:in|with|for|by) (?:the|our|an?|one of our) (?:next|upcoming|future|later|following) (?:version|update|release|build|submission)s?\b/i,
        /\b(?:will be|to be) (?:fixed|added|removed|corrected|implemented|resolved|addressed)\b/i,
        /\bcoming soon\b/i, /\b(?:we|i)(?:'re| are| am|'m) (?:currently |still )?working on (?:it|this|that|a fix|an update)\b/i
      ],
      skip: /\bif\b|\blet (?:us|me) know\b|\bno longer\b|\bremoved\b|\btap\b/i
    },
    {
      id: "others",
      title: "This compares your app with other apps",
      advice: "Try explaining how your own app meets the guideline. Apple says App Review can't discuss other developers' apps with you.",
      patterns: [
        /(?:^|[.!?,;:]\s*|\b(?:but|and|because|since|why|many|most|several|some|all|hundreds of|thousands of|plenty of|lots of|so many|as|when|while|do|are|yet) )(?:the )?(?:other|similar|competing|competitor|our competitors'?) ?(?:apps?|developers?)?(?: (?:on|in) the (?:app )?store)? (?:already |also |still |all |just |currently )*(?:do(?! not)|does(?! not)|have|has|use|uses|are (?:allowed|doing|using|live|approved)|get|got|offer|offers|show|shows|work|works|include|were approved|did(?! not))\b/im,
        /\b(?:others|everyone else|everybody else|our competitors|competitors|many apps|most apps|all apps|lots of apps|plenty of apps|(?:hundreds|thousands|dozens) of (?:other )?apps) (?:already |also |still |all |just |on the (?:app )?store |in the (?:app )?store )*(?:do(?! not)|does(?! not)|have|has|use|are (?:allowed|doing|using|live|approved)|get|got|offer|show|work|include|were approved|did(?! not))\b/i,
        /\bevery other (?:[\w-]+ ){0,3}apps?\b/i,
        /\bwhy (?:is|are|was|were) [\w' ]{1,40} (?:allowed|approved|still (?:on|in|live))\b/i,
        /\b(?:apps like|just like|same as) [A-Z]\w+(?: [A-Z]\w+)? (?:do(?! not)|does(?! not)|has|have|is allowed|are allowed|is approved)\b/,
        /\bthere are (?:many|hundreds of|thousands of|plenty of|lots of|dozens of|so many) (?:other |similar )*apps\b/i
      ],
      skip: /\bunlike\b/i
    },
    {
      id: "before",
      title: "This leans on an earlier approval",
      advice: "Try explaining why the current build meets the guideline. An earlier version is not something the reviewer can test here.",
      patterns: [
        /\b(?:version|build|update|release|versions|builds|updates|releases|app|it|this|they|which|\d+(?:\.\d+)+) (?:was|were|has been|have been|had been|has already been|was already|were already|got) (?:already )?(?:approved|accepted)\b/i,
        /\byou(?:'ve| have)? (?:already |previously )?(?:approved|accepted) (?:it|this|the same|our|my|the (?:app|last|previous|earlier))\b/i,
        /\b(?:approved|passed review) (?:many|several|multiple|\d+|two|three|four|five|ten|dozens of) times\b/i,
        /\b(?:in|on) the (?:app )?store (?:since (?:\w+ )?(?:19|20)\d\d|for (?:over |more than |almost )?(?:\d+|two|three|four|five|six|ten|many|several) years)\b/i,
        /\b(?:previously|already) approved (?:version|build|app|update|by)\b/i,
        /\b(?:never|not) (?:been )?(?:had )?(?:a )?(?:problem|problems|issue|issues|rejected) before\b/i
      ],
      skip: /\bdemo(?:nstration)? mode\b|\bentitlements?\b|\baccounts?\b|\blicens|\bpermit\b|\bregulat|\buntil\b|\bafter it\b|\bcategory\b/i
    },
    {
      id: "route",
      title: "This asks for something the reply box is not for",
      advice: "Apple says not to use this reply for an appeal or an expedited review. Each has its own form, linked further down this page.",
      patterns: [
        /\b(?:we|i)(?:'d| would)? (?:like to |want to |wish to |need to |hereby )?appeal\b(?! to (?:users|people|kids|customers|a|an|all|many))/i,
        /\b(?:this is|consider this|treat this as|as|file|filing|submit|submitting) an? (?:formal |official )?appeal\b/i, /\bappeal (?:this|the|your) (?:rejection|decision|removal)\b/i,
        /\bplease (?:review|check) (?:(?:this|it|(?:our|my|the) (?:app|update|build)) )?(?:quickly|fast|urgently|asap|as soon as possible)\b/i,
        /\bescalate (?:this|it|our case|my case)? ?to the (?:app )?review board\b/i,
        /\b(?:expedite|expedited|fast[- ]?track|speed up|prioriti[sz]e) (?:the |this |our |my |app )*review\b/i
      ],
      skip: /\b(?:already|filed|submitted) an appeal\b/i
    }
  ];

  // "Instagram does it too." Unsure means no flag: sign-in providers, parts of the
  // visitor's own app and names used more than once are left alone. A name we do
  // not know needs "too" or "as well".
  var NAMED = /\b([A-Z][\w.]*(?: [A-Z][\w.]*)?(?:(?:, | and | or )[A-Z][\w.]*)*) (?:(?:already|all|both) )?(?:(?:does|do) (?:it|this|that|so|the (?:exact )?same)(?: thing)?(?: too| as well)?|(?:has|have) (?:it|this|that|one|the (?:exact )?same)(?: \w+){0,2}(?: too| as well)|(?:is|are) doing (?:exactly )?(?:it|this|that|so|the (?:exact )?same)(?: thing)?(?: too| as well)?|also (?:does|do|has|have) (?:it|this|that|one|the (?:exact )?same))\b/g;
  var KNOWN = /\b(?:Instagram|TikTok|WhatsApp|YouTube|Spotify|Netflix|Uber|Lyft|Snapchat|Airbnb|Duolingo|Reddit|Twitter|Telegram|Discord|Pinterest|Strava|Notion|Temu|Tinder|Bumble|Roblox|LinkedIn|Canva|Slack|Headspace|MyFitnessPal|ChatGPT)\b/;
  var NOT_AN_APP = /\b(?:Google|Apple|Microsoft|Amazon|Android|Our|My|Your|The|This|That|It|They|We|You|He|She|These|Those|Each|Every|Nothing|Everything|Everyone|Users?|People|Version|Build|Update|Settings|Home|Profile|Account|Search|Premium|Pro|Upgrade|Store|Library|Menu|Help|About|Map|Guideline|Step|Tapping|Button|Widget|iPad|iPhone|Mac|Safari|Siri|Face|Touch)\b/;
  var OWN_PART = /\b(?:our|my|screens?|tabs?|buttons?|widgets?|pages?|menu|section|mode|version|build|(?:sign|log)(?:ging|ing)?[ -]?in)\b/i;

  function namedApps(text) {
    var hits = [], m;
    NAMED.lastIndex = 0;
    while ((m = NAMED.exec(text))) {
      var lead = /^(?:But|And|Even|Also|Because|Since|While|Yet|So) /.exec(m[1]);
      var skip = lead ? lead[0].length : 0;
      var name = m[1].slice(skip);
      if (!KNOWN.test(name)) {
        if (!/ (?:too|as well)$/.test(m[0]) || NOT_AN_APP.test(name) || OWN_PART.test(sentenceAt(text, m.index)) || text.split(name).length > 2) continue;
        if (name === "Facebook" && SIGNIN_WORDS.test(text)) continue;
      }
      hits.push({ start: m.index + skip, end: m.index + m[0].length });
    }
    return hits;
  }
  var SIGNIN_WORDS = /\b(?:sign|log)(?:ging|ing)?[ -]?in\b/i;

  var PLACEHOLDERS = [
    /\[\[[^\]\n]{0,120}\]\]/, /\{\{[^}\n]{0,120}\}\}/,
    /\[(?:insert|your (?:app|name|company|team|email|version|build|reply|text|answer|url)|fill in|app name|name|version|build|number|date|device|url|link|email|describe|what|todo|tbd|tk|x+|\.{2,}|\u2026|_+)(?: [^\]\n]{0,60}|number)?\](?!\()/i,
    /\[(?=[^\]\n]*[A-Z]{3})[A-Z][A-Z0-9 _-]{3,40}\](?!\()/,
    /<(?:insert|your|app name|name|version|build|number|date|device|url|link)(?: [^>\n]{0,40})?>/i,
    /\bX{3,}\b/, /\b[xX]\.[xXyY](?:\.[xXzZ])?\b/, /\bTBD\b/, /\bTODO:/, /_{3,}/, /\blorem ipsum\b/i, /\b(?:version|build) (?:X|#|N|NN)\b(?!\w)/
  ];

  var PASSWORD = [
    /\b(?:password|passcode|passwd|pwd|pw|pass) ?(?:[:=]|is\b(?! (?:in|on|the|not|no|listed|required|needed|shown|now|correct|also|already|there|still|under|reset|hidden|sent|optional|a|an|never|always|entered|saved|provided|included|wrong|invalid|empty|too|at|stored|changed|only|longer|case)\b)) ?(?!in\b|see\b|provided\b|listed\b|the\b|on\b|under\b|as\b|same\b|n\/a\b|none\b|not\b|\[|\(|_|x{3})[^\s,;]{3,}/i,
    // "The password for the demo account is Abc12345." and "Demo account: reviewer1 / Abc12345".
    /\b(?:password|passcode|passwd|pwd) (?:for|to|of)(?: [\w'-]+){1,5} is ?:? ?(?!\d+-)(?=[^\s,;]*\d)(?=[^\s,;]*[a-z])[^\s,;]{5,}/i,
    /\b(?:demo|test|review|reviewer|sample) (?:account|login|user|credentials)(?: details)? ?(?:[:=-]|is) ?[\w.+-]+ ?[\/|] ?(?=[^\s,;]*\d)(?=[^\s,;]*[a-z])[^\s,;]{5,}/i,
    /\b[\w.+-]+@[\w-]+\.[\w.]+ ?(?:\/|\|) ?(?!https?:)[^\s,;]{4,}/
  ];

  // ---- What a reviewer can act on ----
  var TITLES = "(?:safety|performance|business|design|legal|app completeness|accurate metadata|spam|minimum functionality|copycats|login services|privacy|in-app purchase|subscriptions|data use)";
  var GUIDELINE = [
    /\bguidelines? (?:no\.? ?|number ?|# ?)?[1-5](?:\.\d{1,2}){0,2}(?: ?\([a-z]{1,4}\)){0,2}/i,
    /\b[1-5]\.\d{1,2}(?:\.\d{1,2})? ?\([a-z]{1,4}\)/i,
    new RegExp("\\b[1-5]\\.\\d{1,2}(?:\\.\\d{1,2})?(?: ?[-:\\u2013\\u2014]| )+" + TITLES + "\\b", "i"),
    /\b(?:under|regarding|per|about|re:?) [1-5]\.\d{1,2}(?:\.\d{1,2})?\b/i,
    /\b[1-5]\.\d{1,2}(?:\.\d{1,2})? (?:rejection|notice|issue|guideline|violation|crash|feedback|message|problem)\b/i
  ];
  var VERSION = [
    /(?:\bversion|\bv|\bver\.?|\bbuild)(?: number| no\.?)?[ :#]{0,3}\(?\d[\w.]*/i, /\b(?:app|application|update|release|(?:fixed|sorted|resolved|live|size|new) in|as of) \d+\.\d+(?:\.\d+)?/i, /\b\d+\.\d+(?:\.\d+)? \(\d+\)/
  ];
  var OS_NAME = /\b(?:ios|ipados|macos|watchos|tvos|visionos) ?$/i;
  var DEVICE = [/\b(?:iphone|ipad|macbook|mac (?:mini|studio|pro)|imac|apple watch|apple tv|vision pro|ipod touch|mac)\b(?: (?:air|pro|mini|plus|max|se|ultra|series|\d{1,2}(?:e|th)?|\([^)\n]{1,30}\)))*/i];
  var SYSTEM = [/\b(?:ios|ipados|macos|watchos|tvos|visionos)(?: version)? ?(?:\d{1,2}(?:\.\d+)*|sequoia|tahoe|sonoma|ventura)/i];
  var PAST = "(?:fixed|removed|added|changed|updated|replaced|corrected|rewrote|rewritten|renamed|redesigned|moved|disabled|enabled|turned (?:on|off)|deleted|resolved|implemented|combined|created|made|switched|restored|stopped|limited|rebuilt|included|separated|simplified|expanded|revised|clarified|reduced|merged|introduced|migrated|uploaded|repaired|hid|hidden|cleared|adjusted|set up|dropped|cut|swapped|took out|put|reworded|patched|refactored|renewed|wrote|reset|extended|swapped|paused|raised|lowered)";
  var CHANGE = [
    new RegExp("\\b(?:we|i)(?:'ve| have)?(?: now| also| since| already| then| just| both)* " + PAST + "\\b(?! (?:the app(?= *(?:[.,\\n]|$))|a mistake\\b|sure\\b|it clear\\b))", "i"),
    new RegExp("\\b(?:has|have|was|were|is|are)(?: now| also| since| already)* (?:been )?(?:now )?" + PAST + "\\b", "i"),
    new RegExp("^[ \\t]*(?:[-*\\u2022]|\\d+[.)]) *" + PAST + "\\b", "im"),
    new RegExp("\\s\\d[.)] " + PAST + "\\b", "i"),
    /\bcan now \w+/i, /\b(?:is|are) (?:now )?(?:gone|live|back|sorted)\b/i, /\bsorted in\b/i, /\bas of (?:version|build|v?\d)/i,
    // The build or version as the subject: "Build 45 of version 2.3.1 fixes it."
    /\b(?:build|version|update|release|submission|binary|v\d[\w.]*|\d+(?:\.\d+)+)\b(?:[^.!?\n]|\.(?=\d)){0,40}? (?:fixes|adds|removes|corrects|replaces|contains|includes|drops|swaps|changes|updates|resolves|moves|restores|disables|introduces|brings|has (?:a|the|no|new)|(?:is|with) no more)\b/i,
    // Present tense, common in second-language English: "I write new text", "We renew the certificate".
    /\b(?:we|i) (?:fix|remove|add|change|renew|write|replace|update|correct|delete|move|put|make) (?!sure\b)\w/i,
    /(?:^|[.!?\n]\s*)now,? (?:the|all|it|this|every|you|users?|people|there)\b/i,
    /\b(?:is|are|works?|opens?|shows?|loads?)\b[^.!?\n]{0,40} now(?=[.,;!\n]|$)/i,
    /\b(?:now|no longer) (?:\w+ly )?(?!on\b|in\b|we\b|the\b|and\b|if\b|i\b|you\b|please\b|is\b|be\b|have\b|under\b)(?:[a-z]+s|open|show|work|load|ask|appear|match|say|use|require|include|crash|collect|describe|has|link|explain|offer|let)\b/i,
    /\b(?:the )?new (?:build|version|screenshots?|description|subtitle|release) (?:\w+ )?(?:shows?|has|adds?|removes?|fixes|includes?|asks?|opens?|uses?|says|describes?)\b/i
  ];
  var VAGUE = /^(?:[ \t]*(?:[-*\u2022]|\d+[.)])?[ \t]*)(?:(?:hello|hi|dear app review|thank you|thanks)[,.]? )?(?:(?:we|i)(?:'ve| have)?(?: now| also| already| just)* |(?:all|the|this|these|your)? ?(?:issues?|problems?|bugs?|everything) (?:has|have|is|are|was|were)(?: now| all| been| already)* )?(?:fixed|resolved|corrected|addressed|updated|changed|solved)(?: (?:all|the|this|that|it|these|those|your|every|everything|of|issues?|problems?|bugs?|concerns?|app|mentioned|reported|above|you|in|new|build|version|latest|now|as|requested|and|some|several|other|a|few|things|per|guidelines?|accordingly|properly|completely|fully|successfully|[\d.()]+))*[ \t]*$/i;
  var STEP = [
    /\b(?:push|pick|pull down|start) (?:the|a|an|any|your|to)\b/i, /\b[Hh]it (?:the )?[A-Z"]/, /\bto (?:verify|confirm|check)[,:]/i, /\b(?:go|walk) through \w/i, /\buse (?:guest|demo|the)\b/i, /(?:^|[.\n]\s*)(?:book|play|record|search|type|enter|turn on|add) (?:the|a|an|any|your)\b/i,
    /\b(?:tap|click|press|select|choose|scroll|swipe|navigate|long-press|double-tap|toggle)(?: (?:on|to|down|up|the|any|a|your))* [\w"'+]/i,
    /\b(?:go to|open|launch|visit) (?:the|your|any|a|an|it)\b/i,
    /\b(?:[Gg]o to|[Oo]pen|[Ll]aunch|[Vv]isit) (?:[A-Z"]|https?:)/,
    /\b[A-Z][\w ]{1,30} ?(?:>|\u2192|->|\u203a|\u00bb) ?[A-Z".\u2026]/
  ];
  var LISTING = /\b(?:app store connect|subtitle|(?:app|app's) (?:name|icon|description)|the description|keywords?|(?:app store |new |updated |the )screenshots?|app previews?|promotional text|release notes|support url|support page|privacy policy|product page|metadata|store listing|https?:\/\/\S+|age rating|privacy (?:label|details|answers))\b/i;
  var PLACE = /\b(?:in|on|under|at|from|inside|of|to|into|opens?) (?:the |our |your |its |a )?(?:[\w'-]+ ){0,4}(?:screens?|tab|settings|menu|page|toolbar|sidebar|sheet|section|dialog|onboarding|paywall|profile|button|view|list|window)\b/i;
  var CLAIMS = [
    /\b(?:works?|working|runs?|loads?|opens?) (?:fine|well|correctly|properly|perfectly|normally|as (?:expected|intended|designed)|for us|(?:on|for) our (?:side|end|devices?))\b/i,
    /\b(?:crash(?:es|ed|ing)?|freez(?:e|es|ing)|froze|hangs?|blank screen)\b/i,
    /\b(?:could not|couldn't|cannot|can't|can not|were unable to|are unable to|unable to|did not|didn't) (?:reproduce|recreate|replicate)\b/i,
    /\b(?:we|i)(?:'ve| have)?(?: also| then| now| fully| thoroughly| carefully)* (?:re)?tested\b/i, /\band (?:re)?tested\b/i
  ];
  var CLAIM_SKIP = /\b(?:no|not a|without a) crash\b|\bcrash (?:reports?|reporting|data|logs?|course|pad|test)\b|\b(?:page|url|link|website|site|server|users?|surveys?|car|ab) \w*\s?(?:works?|tested|crash)|\bfreeze (?:the|your|a|an|my) (?:streak|card|account|frame|dough|food|meal|subscription|membership|plan|credit)|\bstreak freeze/i;
  var SIGNIN = [/\b(?:sign|log)(?:ging|ing)?[ -]?in(?:to)?\b(?= (?:with|using|as|to|first|before)\b| ?[,.;\n]| and | then )/i, /\b(?:logging|signing) in\b/i];
  var SIGNIN_SKIP = /\b(?:during|the|a|at|after|our|your) (?:sign|log)[ -]?in|\b(?:users?|people|customers|members|they)\b[^.\n]{0,20}\b(?:sign|log)[ -]?in|\b(?:without|no|not|never|don't|optional|anyone|browse|no longer)\b[^.\n]{0,40}\b(?:sign|log)(?:ging|ing)?[ -]?in|\b(?:sign|log)[ -]?in (?:with|using) (?:an? |their |your )?(?:apple|google|facebook|amazon|email|passkey|face id|touch id)|\b(?:sign|log)[ -]?in is (?:not|no longer|optional)|\bnew account\b|\bcreate an account\b/i;
  var DEMO = /\b(?:demo|test|review|reviewer|sample|provided|supplied)(?:er)?(?:'s)? (?:\w+ )?(?:accounts?|logins?|credentials|users?|mode|details|sign-in)\b|\b(?:account|credentials|login|username|password)s? (?:details )?(?:is|are|in|we)\b[^.\n]{0,60}\b(?:app review|notes|provided|app store connect)\b/i;
  var DEMO_WHERE = /\b(?:app review information|review information|sign-?in information|sign-?in required|review notes|notes for review|notes field|in the notes|app store connect|attached|demo(?:nstration)? mode)\b/i;
  var QUESTION_START = /^(?:[\s\-*\u2022>]|\d+[.)])*(?:(?:so|and|but|also|or|then|if so|if not|hello|hi|thanks|thank you|please|first|second|finally)[,:]? )*(?:what|which|where|when|why|who|whose|how|can|could|would|will|is|are|am|do|does|did|should|shall|may|has|have|was|were|isn't|aren't|don't|please|let us know|tell us)\b/i;

  function questions(text) {
    var hits = [], re = /\?(?=["')\]]*(?:\s|$))/g, m;
    while ((m = re.exec(text))) {
      var end = m.index;
      var start = end;
      while (start > 0 && !/[\n!?]/.test(text[start - 1]) && !(text[start - 1] === "." && /\s/.test(text[start] || " "))) start--;
      var piece = text.slice(start, end);
      var body = piece.search(/\S/);
      if (body < 0) continue;
      if (QUESTION_START.test(piece) || /[,:] (?:could|can|would|is|are|do|does|did|should|which|what|where|will) /i.test(piece)) hits.push({ start: start + body, end: end + 1 });
    }
    return hits;
  }

  // "Please tell us which screen you mean." asks without a question mark.
  var REQUEST = [/\b(?:please|kindly|could you|can you) (?:\w+ )?(?:tell|let|clarify|confirm|explain|send|share|point|advise|specify|show)\b[^.?!\n]{0,200}/i, /\brequest a (?:phone )?call\b/i];
  var COURTESY = /\bif (?:anything|you|there|something|more|any)\b|\bquestions\b|\banything else\b|\bcontact\b/i;

  function checkClaims(text) {
    return find(text, CLAIMS, CLAIM_SKIP);
  }

  function check(input, kind) {
    var raw = String(input == null ? "" : input);
    kind = kind === "ask" || kind === "explain" ? kind : "fixed";
    var length = raw.length;
    var result = { state: "checked", kind: kind, length: length, over: Math.max(0, length - LIMIT), words: (raw.match(/\S+/g) || []).length, findings: [], found: [], cut: length > MAX_READ };
    if (!raw.trim()) { result.state = "empty"; return result; }
    var text = plain(raw.slice(0, MAX_READ));
    var state = readable(text.replace(/https?:\/\/\S+/g, blank));
    if (state !== "english") { result.state = state; return result; }
    var mine = own(text);

    function add(id, title, advice, hits) {
      result.findings.push({
        id: id, title: title, advice: advice,
        hits: (hits || []).map(function (h) { return { start: h.start, end: h.end, text: raw.slice(h.start, h.end) }; })
      });
    }
    function got(label, hits, whole) {
      var words = hits.length ? (whole ? sentenceAt(text, hits[0].start) : text.slice(hits[0].start, hits[0].end)).replace(/\s+/g, " ").trim() : "";
      if (words) result.found.push({ label: label, text: words.length > 120 ? words.slice(0, 117) + "..." : words });
      return hits.length > 0;
    }

    function longest(hits) {
      return hits.map(function (h) { return text.slice(h.start, h.end); }).sort(function (a, b) { return b.length - a.length; })[0];
    }

    // Problems with the words that are there.
    var gaps = find(text, PLACEHOLDERS);
    if (gaps.length) add("placeholder", gaps.length === 1 ? "A blank still needs filling in" : "Some blanks still need filling in", "Fill it in, or delete the line if it does not apply.", gaps);
    var secrets = find(text, PASSWORD);
    if (secrets.length) add("password", "This looks like a password", "Consider moving it. App Store Connect has username and password fields under App Review Information. Then write here that the demo account is there.", secrets);
    FLAGS.forEach(function (flag) {
      var hits = find(mine, flag.patterns, flag.skip);
      if (flag.id === "others") {
        hits = hits.concat(namedApps(mine).filter(function (n) { return !hits.some(function (h) { return n.start < h.end && h.start < n.end; }); }));
        hits.sort(function (a, b) { return a.start - b.start; });
      }
      if (hits.length) add(flag.id, flag.title, flag.advice, hits);
    });

    // Facts a reviewer needs.
    var guideline = find(text, GUIDELINE);
    var version = find(text, VERSION).filter(function (h) { return !OS_NAME.test(text.slice(Math.max(0, h.start - 10), h.start)); });
    // The version in "1.2 was approved" is an old one, not the one under review.
    var older = result.findings.filter(function (f) { return f.id === "before"; }).reduce(function (all, f) { return all.concat(f.hits); }, []);
    version = version.filter(function (h) { return !older.some(function (o) { return h.start < o.end && o.start < h.end; }); });
    var device = find(text, DEVICE), system = find(text, SYSTEM);
    var asked = questions(mine);
    var requests = find(mine, REQUEST, COURTESY).filter(function (r) { return !asked.some(function (q) { return r.start < q.end && q.start < r.end; }); });
    var claims = checkClaims(mine);
    var changes = find(mine, CHANGE).filter(function (h) { return !VAGUE.test(sentenceAt(mine, h.start)) && !/\bno (?:\w+ )?changes?\b/i.test(sentenceAt(mine, h.start)); });
    var vague = find(mine, CHANGE.concat([/\b(?:fixed|resolved|addressed)\b/i])).filter(function (h) { return VAGUE.test(sentenceAt(mine, h.start)); });
    var steps = find(text, STEP, /\b(?:did not|didn't|never|failed to|must not have)\b/i);
    var place = PLACE.exec(text), listing = LISTING.exec(text);

    if (!got("Guideline", guideline)) add("guideline", "No guideline number found", "Consider opening with the number from Apple's message, such as Guideline 2.1. If it names more than one, answer each under its own number.");
    if (kind === "fixed") {
      if (!got("What changed", changes, true)) {
        // "2.1 crash. Null photo. Fixed in 3.0.2." names the fault, so it is not vague.
        if (vague.length && claims.length && steps.length) got("What changed", vague, true);
        else if (vague.length) add("vague", "This says it is fixed, but not what changed", "Try naming the screen and what it does now.", vague);
        else add("change", "We did not spot what changed", "There are many ways to say it, so skip this if it is there. If not, consider one line on what is different in this build. If nothing changed, choose one of the other kinds of reply above.");
      }
    }
    if (!got("Version or build", version) && kind !== "ask") add("version", "No version or build number found", "Consider adding both, such as version 1.3 (build 48), so it is clear which one you mean.");
    if (kind !== "ask") {
      if (steps.length) got("How to see it", steps, true);
      else if (listing) result.found.push({ label: "Where to see it", text: listing[0] });
      else if (place) add("steps", "A place is named, but no steps", "Consider listing the taps from the first screen, one per line.", [{ start: place.index, end: place.index + place[0].length }]);
      else add("where", "We did not spot where to see it", "Skip this if it is there. If not, consider listing the taps from the first screen, one per line. For a listing change, name the field.");
    }
    if (device.length || system.length) result.found.push({ label: "Tested on", text: [longest(device), longest(system)].filter(Boolean).join(", ") });
    if (claims.length && (!device.length || !system.length)) {
      add("device", !device.length && !system.length ? "No device or system version found" : !device.length ? "No device found" : "No system version found",
        "You mention testing, a crash or something working. Consider naming the device and system you checked it on, such as iPhone 15 with iOS 26.1.", claims);
    }
    var simulated = find(mine, [/\b(?:tested|works?|ran|run|checked|reproduced?)\b[^.\n]{0,40}\b(?:in|on|with|using) the (?:xcode |ios |iphone )?simulator\b/i]);
    if (simulated.length) add("simulator", "This mentions the simulator", "Consider testing on a real device and naming it. Guideline 2.1 asks for on-device testing before you submit.", simulated);
    var signin = find(mine, SIGNIN, SIGNIN_SKIP);
    var demo = DEMO.exec(text);
    if (demo) result.found.push({ label: "Demo account", text: demo[0].replace(/\s+/g, " ") });
    if (!secrets.length) {
      if (signin.length && !demo) add("demo", "A sign-in is mentioned, but no demo account", "Consider saying which account to use and where its details are. Keep the password in App Review Information, not here.", signin);
      else if (demo && signin.length && !DEMO_WHERE.test(text)) add("demo-where", "It does not say where the demo account details are", "Consider adding that they are in App Review Information, once you have checked that they are.", [{ start: demo.index, end: demo.index + demo[0].length }]);
    }
    if (asked.length > 1) add("questions", asked.length + " questions in one reply", "Consider keeping the one whose answer you need first. One clear question is easier to answer.", asked);
    if (kind === "ask") {
      if (asked.length) got("Your question", asked);
      else if (requests.length) got("Your question", requests, true);
      else add("question", "No question found", "Consider ending with one clear question, such as which screen or step the reviewer means.");
    }
    var broad = find(mine, [/\bwhat (?:exactly )?(?:is wrong|is the (?:problem|issue)|do you want|else do you want|are we supposed to do)\b[^?\n]{0,60}\?/i, /\bwhy (?:was|is|did|do|are|were) (?:you |my |our |the )?(?:app|update|build|it|reject)[^?\n]{0,40}\?/i]);
    if (broad.length) add("broad", "This question is broad", "Apple suggests asking about the exact feature, guideline or step you need explained.", broad);
    if (result.over) add("over", "Over the reply limit", "Apple's help page shows a limit of 4000 characters. This is " + length + ", so it needs to lose " + result.over + ".");
    else if (result.words > LONG_WORDS) add("long", "This is a long reply", "It is " + result.words + " words. Consider cutting background and keeping the change, the place and the steps.");

    result.findings.forEach(function (f, i) { f.number = i + 1; });
    return result;
  }

  // Splits the text into plain and marked pieces. A stretch of text is marked once.
  function pieces(raw, findings) {
    var hits = [];
    findings.forEach(function (f) { f.hits.forEach(function (h) { hits.push({ start: h.start, end: h.end, number: f.number }); }); });
    hits.sort(function (a, b) { return a.start - b.start || a.number - b.number; });
    var out = [], at = 0;
    hits.forEach(function (h) {
      if (h.start < at) {
        var prev = out[out.length - 1];
        if (prev && prev.numbers && prev.numbers.indexOf(h.number) < 0) prev.numbers.push(h.number);
        if (h.end > at && prev && prev.numbers) { prev.text += raw.slice(at, h.end); at = h.end; }
        return;
      }
      if (h.start > at) out.push({ text: raw.slice(at, h.start) });
      out.push({ text: raw.slice(h.start, h.end), numbers: [h.number] });
      at = h.end;
    });
    if (at < raw.length) out.push({ text: raw.slice(at) });
    return out;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { check: check, pieces: pieces, readable: readable, EXAMPLES: EXAMPLES, LIMIT: LIMIT };
  }

  // ---- Page ----
  if (!root || !root.document) return;
  var doc = root.document;
  function id(name) { return doc.getElementById(name); }
  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  var checked = false, timer = null;

  function kindNow() {
    var on = doc.querySelector('input[name="kind"]:checked');
    return on ? on.value : "fixed";
  }

  function count() {
    var n = id("rc-text").value.length;
    id("rc-count").textContent = n.toLocaleString("en-US") + " of 4,000 characters" + (n > LIMIT ? ". That is " + (n - LIMIT).toLocaleString("en-US") + " too many." : "");
    id("rc-count").classList.toggle("rc-over", n > LIMIT);
  }

  function selectWords(hit) {
    var box = id("rc-text");
    box.focus();
    box.setSelectionRange(hit.start, hit.end);
    // Scroll the box itself so the words are in view.
    var line = box.value.slice(0, hit.start).length / Math.max(box.value.length, 1);
    box.scrollTop = Math.max(0, line * box.scrollHeight - box.clientHeight / 2);
    box.scrollIntoView({ block: "center" });
  }

  function say(text) { if (id("rc-status").textContent !== text) id("rc-status").textContent = text; }

  var NOTES = {
    other: ["This check only reads English", "Your text looks like another language, so we did not check it. If you also write the reply in English, paste that part alone."],
    short: ["Too short to check", "Paste the whole reply. A few words are not enough to read."]
  };

  function render() {
    var raw = id("rc-text").value;
    var r = check(raw, kindNow());
    count();
    id("rc-example-on").hidden = raw !== EXAMPLES.weak.text && raw !== EXAMPLES.good.text;
    if (!checked) return;
    if (r.state === "empty") { hide(); return; }
    id("rc-result").hidden = false;
    var note = NOTES[r.state];
    id("rc-body").hidden = !!note;
    var n = r.findings.length;
    var heading = note ? note[0] : n === 0 ? "Nothing to suggest" : n === 1 ? "1 suggestion" : n + " suggestions";
    id("rc-heading").textContent = heading;
    id("rc-summary").textContent = note ? note[1] + (r.over ? " It is also over the 4,000 character limit." : "") : n === 0 ? "These simple checks found nothing to change. Read it once more yourself." : "These are word checks, so some may not fit. Skip any that do not.";
    say(heading + ".");
    if (note) return;

    var list = id("rc-findings");
    list.textContent = "";
    r.findings.forEach(function (f) {
      var li = el("li", "rc-finding");
      li.appendChild(el("h3", "", f.number + ". " + f.title));
      if (f.hits.length) {
        var words = el("ul", "rc-words");
        words.setAttribute("aria-label", "Words this is about");
        f.hits.slice(0, 6).forEach(function (h) {
          var item = el("li");
          var button = el("button", "rc-jump");
          button.type = "button";
          button.appendChild(el("span", "hp", "Go to: "));
          button.appendChild(el("span", "", h.text.replace(/\s+/g, " ").trim()));
          button.addEventListener("click", function () { selectWords(h); });
          item.appendChild(button);
          words.appendChild(item);
        });
        if (f.hits.length > 6) words.appendChild(el("li", "small", "and " + (f.hits.length - 6) + " more, marked below"));
        li.appendChild(words);
      }
      li.appendChild(el("p", "", f.advice));
      list.appendChild(li);
    });

    var marked = r.findings.some(function (f) { return f.hits.length; });
    id("rc-marked-box").hidden = !marked;
    var view = id("rc-marked");
    view.textContent = "";
    if (marked) pieces(raw, r.findings).forEach(function (p) {
      if (!p.numbers) { view.appendChild(doc.createTextNode(p.text)); return; }
      var mark = el("mark", "", p.text);
      mark.appendChild(el("sup", "", p.numbers.join(",")));
      view.appendChild(mark);
    });

    id("rc-found-box").hidden = !r.found.length;
    var found = id("rc-found");
    found.textContent = "";
    r.found.forEach(function (f) {
      var li = el("li");
      li.appendChild(el("strong", "", f.label + ": "));
      li.appendChild(doc.createTextNode(f.text));
      found.appendChild(li);
    });
    id("rc-cut").hidden = !r.cut;
  }

  function hide() {
    checked = false;
    id("rc-result").hidden = true;
    say("");
  }

  function mayReplace(question) {
    var now = id("rc-text").value;
    return !now.trim() || now === EXAMPLES.weak.text || now === EXAMPLES.good.text || root.confirm(question);
  }

  function run(focus) {
    if (!id("rc-text").value.trim()) {
      hide();
      id("rc-error").textContent = "Paste your reply first.";
      id("rc-text").setAttribute("aria-invalid", "true");
      id("rc-text").focus();
      return;
    }
    checked = true;
    clearError();
    render();
    if (focus) { id("rc-heading").focus(); id("rc-result").scrollIntoView({ block: "start" }); }
  }

  function clearError() {
    id("rc-error").textContent = "";
    id("rc-text").removeAttribute("aria-invalid");
  }

  function load(name) {
    if (!mayReplace("Replace your reply with the made-up example?")) return;
    id("rc-text").value = EXAMPLES[name].text;
    id("kind-" + EXAMPLES[name].kind).checked = true;
    run(true);
  }

  function start() {
    id("rc-form").addEventListener("submit", function (event) { event.preventDefault(); run(true); });
    id("rc-text").addEventListener("input", function () {
      count();
      clearError();
      root.clearTimeout(timer);
      timer = root.setTimeout(render, 400);
    });
    id("rc-form").addEventListener("change", render);
    id("rc-weak").addEventListener("click", function () { load("weak"); });
    id("rc-good").addEventListener("click", function () { load("good"); });
    id("rc-clear").addEventListener("click", function () {
      if (!mayReplace("Clear your reply?")) return;
      id("rc-text").value = "";
      hide();
      clearError();
      render();
      id("rc-text").focus();
    });
    // Runs again on pageshow because some browsers put the text back on return.
    root.addEventListener("pageshow", render);
    id("rc-app").hidden = false;
    render();
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})(typeof window !== "undefined" ? window : null);
