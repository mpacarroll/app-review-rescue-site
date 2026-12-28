// The listing text check page (hq#2925). The rules are in check.js.
// Nothing typed here is sent or stored, and all of it is shown as plain text.
(function (root) {
  "use strict";
  var doc = root.document, C = root.listingCheck;
  var LEVELS = [
    ["rule", "Apple's rule", "Apple says this on its own pages."],
    ["advice", "Advice", "Nothing here is a rule. Each one says whether it comes from Apple or from us."]
  ];
  var EXAMPLES = {
    faults: {
      category: "Productivity", name: "Zapnote - Free Notes", subtitle: "The best notes app", promo: "Now on iPhone and Android.",
      keywords: "notes, memo, memos, app, evernote, journal", description: "Zapnote opens straight to a blank page, so you can write before you forget.\n\nThis is a beta version. Search works, and folders are next.\n\n[Your feature list here]", whatsnew: "Folders now have colors."
    },
    clean: {
      category: "Productivity", name: "Zapnote", subtitle: "Write it before you forget", promo: "Folders now have colors, and search finds words inside them.",
      keywords: "memo,journal,ideas,list,draft,folder,diary,scribble", description: "Zapnote opens straight to a blank page.\n\nType, close it, and find it later by any word. Folders are there if you want them.\n\nNo account is needed. An optional subscription adds shared folders.", whatsnew: "Folders can now have a color. Search looks inside folders too."
    }
  };
  var checked = false, timer = null, example = "";

  function id(name) { return doc.getElementById("lc-" + name); }
  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function number(n) { return n.toLocaleString("en-US"); }

  function values() {
    var out = {};
    C.FIELDS.forEach(function (f) { out[f.id] = id(f.id).value; });
    return out;
  }
  function same(a, b) { return C.FIELDS.every(function (f) { return a[f.id] === b[f.id]; }); }

  function showCount(f) {
    var c = C.count(id(f.id).value), used = c[f.unit], node = id(f.id + "-count");
    var text = number(used) + " of " + number(f.limit) + " " + f.unit;
    if (f.unit === "bytes" && c.characters !== c.bytes) text += ", " + number(c.characters) + (c.characters === 1 ? " character" : " characters");
    if (used > f.limit) text += ". That is " + number(used - f.limit) + " too many.";
    node.textContent = text;
    node.classList.toggle("lc-over", used > f.limit);
  }

  function select(hit) {
    var box = id(hit.field);
    box.focus();
    box.setSelectionRange(hit.start, hit.end);
    if (box.scrollHeight > box.clientHeight) box.scrollTop = Math.max(0, hit.start / Math.max(box.value.length, 1) * box.scrollHeight - box.clientHeight / 2);
    box.scrollIntoView({ block: "center" });
  }

  function drawFinding(f) {
    var li = el("li", "lc-finding");
    li.appendChild(el("h4", "", f.number + ". " + f.title));
    var list = el("ul", "lc-words");
    list.setAttribute("aria-label", "Words this is about");
    f.hits.slice(0, 8).forEach(function (h) {
      var item = el("li"), button = el("button", "lc-jump");
      var words = (h.label || h.text).replace(/\s+/g, " ");
      button.type = "button";
      button.appendChild(el("span", "hp", "Go to "));
      button.appendChild(el("span", "lc-where", C.LABEL[h.field] + ": "));
      button.appendChild(el("span", "", !words.trim() ? "a space" : words.length > 80 ? words.slice(0, 80).trim() + " ..." : words.trim()));
      button.addEventListener("click", function () { select(h); });
      item.appendChild(button);
      list.appendChild(item);
    });
    if (f.hits.length > 8) list.appendChild(el("li", "small", "and " + number(f.hits.length - 8) + " more, marked below"));
    li.appendChild(list);
    li.appendChild(el("p", "", f.why));
    if (f.quote) {
      var source = C.SOURCES[f.source], q = el("p", "small lc-quote", "Apple: \u201c" + f.quote.replace(/\u201c/g, "\u2018").replace(/\u201d/g, "\u2019") + "\u201d ");
      var link = el("a", "", source[0]);
      link.href = source[1];
      q.appendChild(link);
      li.appendChild(q);
    }
    if (f.level === "advice") li.appendChild(el("p", "small lc-by", f.by === "Apple" ? "Apple's advice, not a rule." : "Our advice, not Apple's."));
    return li;
  }

  function drawMarked(r) {
    var box = id("marked");
    box.textContent = "";
    C.FIELDS.forEach(function (f) {
      var parts = C.pieces(r.text[f.id], f.id, r.findings);
      if (!parts.length) return;
      box.appendChild(el("h4", "", f.label));
      var p = el("p", "lc-marked");
      parts.forEach(function (part) {
        if (!part.numbers.length) { p.appendChild(doc.createTextNode(part.text)); return; }
        var mark = el("mark", "", part.text);
        mark.appendChild(el("sup", "", part.numbers.join(",")));
        p.appendChild(mark);
      });
      box.appendChild(p);
    });
    id("marked-box").hidden = !box.firstChild;
  }

  function render() {
    var now = values();
    C.FIELDS.forEach(showCount);
    id("example-on").hidden = !example || !same(now, EXAMPLES[example]);
    if (!checked) return;
    var r = C.check(now, id("category").value);
    if (r.empty) { hide(); return; }
    id("result").hidden = false;
    var rules = r.findings.filter(function (f) { return f.level === "rule"; }).length, n = r.findings.length;
    var heading = !n ? "Nothing to change on this list" : n + (n === 1 ? " thing" : " things") + " to look at";
    id("heading").textContent = heading;
    id("summary").textContent = !n ? "These word checks found nothing. That is not approval, and App Review reads much more than this." :
      number(rules) + (rules === 1 ? " is about" : " are about") + " Apple's rules and " + number(n - rules) + (n - rules === 1 ? " is" : " are") + " advice. These are word checks, so some may not fit your app. Skip any that do not.";
    var body = id("findings");
    body.textContent = "";
    LEVELS.forEach(function (level) {
      var some = r.findings.filter(function (f) { return f.level === level[0]; });
      if (!some.length) return;
      body.appendChild(el("h3", "", level[1]));
      body.appendChild(el("p", "small", level[2]));
      var list = el("ol", "lc-list");
      some.forEach(function (f) { list.appendChild(drawFinding(f)); });
      body.appendChild(list);
    });
    drawMarked(r);
    id("links-box").hidden = !r.links.length;
    var links = id("links");
    links.textContent = "";
    r.links.slice(0, 20).forEach(function (l) { links.appendChild(el("li", "", l)); });
    var blank = C.FIELDS.filter(function (f) { return r.filled.indexOf(f.id) < 0; }).map(function (f) { return f.label; });
    id("blank").textContent = blank.length ? "Left empty, so not checked: " + blank.join(", ") + "." : "";
    id("cut").hidden = !r.cut;
    if (id("status").textContent !== heading + ".") id("status").textContent = heading + ".";
  }

  function hide() {
    checked = false;
    id("result").hidden = true;
    id("status").textContent = "";
  }

  function clearError() {
    id("error").textContent = "";
    id("name").removeAttribute("aria-invalid");
  }

  function run() {
    var now = values();
    if (!C.FIELDS.some(function (f) { return now[f.id].trim(); })) {
      hide();
      id("error").textContent = "Fill in at least one field first.";
      id("name").setAttribute("aria-invalid", "true");
      id("name").focus();
      return;
    }
    clearError();
    checked = true;
    render();
    id("heading").focus();
    id("result").scrollIntoView({ block: "start" });
  }

  function mayReplace(question) {
    var now = values();
    return C.FIELDS.every(function (f) { return !now[f.id].trim(); }) || (example && same(now, EXAMPLES[example])) || root.confirm(question);
  }

  function load(name) {
    if (!mayReplace("Replace your text with the made-up example?")) return;
    example = name;
    C.FIELDS.forEach(function (f) { id(f.id).value = EXAMPLES[name][f.id]; });
    id("category").value = EXAMPLES[name].category;
    run();
  }

  function start() {
    C.CATEGORIES.forEach(function (c) { var o = el("option", "", c); o.value = c; id("category").appendChild(o); });
    id("form").addEventListener("submit", function (event) { event.preventDefault(); run(); });
    id("form").addEventListener("input", function () {
      clearError();
      C.FIELDS.forEach(showCount);
      root.clearTimeout(timer);
      timer = root.setTimeout(render, 300);
    });
    id("faults").addEventListener("click", function () { load("faults"); });
    id("clean").addEventListener("click", function () { load("clean"); });
    id("clear").addEventListener("click", function () {
      if (!mayReplace("Clear every field?")) return;
      id("form").reset();
      example = "";
      hide();
      clearError();
      render();
      id("name").focus();
    });
    // Runs again on pageshow because some browsers put the text back on return.
    root.addEventListener("pageshow", render);
    id("app").hidden = false;
    render();
  }

  start();
})(window);
