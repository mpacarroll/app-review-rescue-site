// The screenshot checker page (hq#2826). Files are read in the browser and go nowhere.
(function () {
  "use strict";

  var MAX_READ = 100 * 1024 * 1024;   // larger files are not opened
  var MAX_PIXELS = 60 * 1000 * 1000;  // larger pictures are not decoded
  var readImage = window.ARR_READ_IMAGE.readImage;
  var check = window.ARR_SHOT_CHECK;

  var form = document.getElementById("shots");
  var input = document.getElementById("files");
  var zone = document.getElementById("drop");
  var status = document.getElementById("status");
  var output = document.getElementById("output");
  var summary = document.getElementById("summary");
  var list = document.getElementById("file-list");
  var clear = document.getElementById("clear");

  var results = [];
  var queue = [];
  var busy = false;
  var round = 0;
  var done = 0;

  function el(tag, cls, words) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (words) e.textContent = words;
    return e;
  }

  // Draws the picture in strips and looks for any pixel that is not solid.
  function seeThrough(bitmap) {
    var c = document.createElement("canvas");
    var strip = 512;
    c.width = bitmap.width;
    c.height = Math.min(strip, bitmap.height);
    var g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    for (var y = 0; y < bitmap.height; y += strip) {
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(bitmap, 0, -y);
      var rows = Math.min(strip, bitmap.height - y);
      var d = g.getImageData(0, 0, c.width, rows).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] !== 255) return true;
    }
    return false;
  }

  function thumbnail(bitmap) {
    var scale = Math.min(72 / bitmap.width, 96 / bitmap.height);
    var c = document.createElement("canvas");
    c.className = "shot-thumb";
    c.width = Math.max(1, Math.round(bitmap.width * scale * 2));
    c.height = Math.max(1, Math.round(bitmap.height * scale * 2));
    c.setAttribute("aria-hidden", "true");
    var g = c.getContext("2d");
    if (!g) return null;
    g.imageSmoothingQuality = "high";
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    return c;
  }

  function readFile(file) {
    if (file.size > MAX_READ) {
      return Promise.resolve({ name: file.name, notes: [], problem: "The file is over 100 MB, so it was not opened." });
    }
    return file.arrayBuffer().then(function (buffer) {
      var image = readImage(new Uint8Array(buffer));
      var info = { name: file.name, bytes: file.size };
      if (!image.ok || image.damaged) return check.checkFile(info, image, null);
      if (image.width * image.height > MAX_PIXELS || !window.createImageBitmap) return check.checkFile(info, image, null);
      var type = image.format === "PNG" ? "image/png" : "image/jpeg";
      return createImageBitmap(new Blob([buffer], { type: type })).then(function (bitmap) {
        var see = null, thumb = null;
        try {
          if (image.alpha) see = seeThrough(bitmap);
          thumb = thumbnail(bitmap);
        } catch (e) { /* the byte checks still stand */ }
        bitmap.close();
        var result = check.checkFile(info, image, see);
        result.thumb = thumb;
        return result;
      }, function () {
        image.damaged = true;
        image.problem = "The size header reads " + image.width + " x " + image.height + ", but this browser cannot open the picture. Export it again.";
        return check.checkFile(info, image, null);
      });
    }, function () {
      return { name: file.name, notes: [], problem: "It could not be read. If this is a folder, open it and choose the files inside." };
    });
  }

  var WORD = { ok: "Size and format fit", fix: "Right size, needs a fix", no: "Does not fit" };

  function storeBlock(name, store, fits, shared) {
    var box = el("div", "shot-store");
    var head = el("p", "shot-verdict");
    head.appendChild(el("strong", "", name + ": "));
    head.appendChild(el("span", "shot-state shot-" + store.state, WORD[store.state]));
    box.appendChild(head);
    if (fits.length) box.appendChild(el("p", "", "Goes in: " + fits.map(function (f) { return f.name; }).join("; ") + "."));
    if (store.advice) {
      if (store.advice.width) {
        box.appendChild(el("p", "", "Nearest accepted size: " + store.advice.width + " x " + store.advice.height + " (" + store.advice.set + ")."));
      }
      box.appendChild(el("p", "", store.advice.text));
    }
    store.fixes.concat(store.notes || []).filter(function (t) { return shared.indexOf(t) < 0; }).forEach(function (t) { box.appendChild(el("p", "", t)); });
    return box;
  }

  function card(result) {
    var li = el("li", "shot");
    var top = el("div", "shot-top");
    if (result.thumb) top.appendChild(result.thumb);
    var words = el("div", "shot-words");
    words.appendChild(el("h3", "shot-name", result.name));
    var im = result.image;
    if (im && im.ok) {
      words.appendChild(el("p", "small", im.width + " x " + im.height + " px, " + im.format + ", " + im.color +
        (im.trns ? ", with a transparency list" : "") + (im.format === "PNG" ? ", " + im.bits + "-bit" : "")));
    }
    top.appendChild(words);
    var remove = el("button", "button-quiet shot-remove", "Remove");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + result.name);
    remove.addEventListener("click", function () {
      var at = results.indexOf(result);
      results.splice(at, 1);
      li.parentNode.removeChild(li);
      drawSummary();
      say();
      var next = list.querySelectorAll(".shot-remove")[Math.min(at, results.length - 1)];
      (next || input).focus();
    });
    top.appendChild(remove);
    li.appendChild(top);
    if (result.problem) {
      var bad = el("p");
      bad.appendChild(el("strong", "", "Cannot use this file. "));
      bad.appendChild(document.createTextNode(result.problem));
      li.appendChild(bad);
    } else {
      // A fix that both stores ask for is shown once, under the two of them.
      var shared = result.apple.fixes.filter(function (t) { return result.play.fixes.indexOf(t) >= 0; });
      var both = el("div", "shot-stores");
      both.appendChild(storeBlock("App Store", result.apple, result.apple.sets, shared));
      both.appendChild(storeBlock("Google Play", result.play, result.play.slots, shared));
      li.appendChild(both);
      shared.forEach(function (t) { li.appendChild(el("p", "", "To fix for both stores: " + t)); });
    }
    result.notes.forEach(function (t) { li.appendChild(el("p", "", t)); });
    return li;
  }

  var LABEL = { ok: "Have it", warn: "Check", missing: "Missing", info: "Note" };

  function summaryBlock(title, data, overlap) {
    var box = el("section", "shot-summary");
    box.appendChild(el("h3", "", title));
    var needs = el("ul", "shot-needs");
    data.needs.forEach(function (n) {
      var li = el("li");
      li.appendChild(el("strong", "shot-label shot-" + n.state, LABEL[n.state]));
      li.appendChild(el("span", "", " " + n.text));
      needs.appendChild(li);
    });
    box.appendChild(needs);
    if (!data.rows.length) {
      box.appendChild(el("p", "", "None of your files fit a screenshot size here."));
      return box;
    }
    box.appendChild(el("p", "shot-count", "Files that fit each set"));
    var rows = el("ul", "shot-rows");
    data.rows.forEach(function (r) {
      var words = r.name + ": " + r.ready + " ready" + (r.fix ? ", " + r.fix + " to fix" : "") + (r.max ? " (limit " + r.max + ")" : "");
      rows.appendChild(el("li", "", words));
    });
    box.appendChild(rows);
    if (overlap) box.appendChild(el("p", "small", overlap));
    return box;
  }

  function drawSummary() {
    output.hidden = !results.length;
    clear.hidden = !results.length;
    summary.textContent = "";
    if (!results.length) return;
    summary.appendChild(summaryBlock("App Store", check.appleSummary(results), ""));
    summary.appendChild(summaryBlock("Google Play", check.playSummary(results),
      "One file can fit several sets, so a file can be counted more than once."));
  }

  function say() {
    if (!results.length) { status.textContent = "No files. Choose some to start."; return; }
    var clean = results.filter(function (r) { return !r.problem && (r.apple.state === "ok" || r.play.state === "ok"); }).length;
    status.textContent = "Checked " + results.length + (results.length === 1 ? " file. " : " files. ") +
      clean + (clean === 1 ? " is" : " are") + " ready for at least one store.";
  }

  // One file at a time, so a large batch does not fill the memory.
  function work() {
    if (busy) return;
    var file = queue.shift();
    if (!file) { drawSummary(); say(); done = 0; return; }
    busy = true;
    var mine = round;
    status.textContent = "Reading file " + (done + 1) + " of " + (done + 1 + queue.length) + ".";
    readFile(file).catch(function () {
      return { name: file.name, notes: [], problem: "Something went wrong while reading it. Try it again by itself." };
    }).then(function (result) {
      busy = false;
      if (mine === round) {
        done++;
        results.push(result);
        list.appendChild(card(result));
      }
      work();
    });
  }

  function add(files) {
    if (!files || !files.length) return;
    queue = queue.concat(Array.prototype.slice.call(files));
    work();
  }

  input.addEventListener("change", function () {
    add(input.files);
    input.value = "";   // so the same file can be chosen again after a fix
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); });

  // A drop anywhere counts, so a near miss does not open the picture instead.
  function hasFiles(e) {
    return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0;
  }
  document.addEventListener("dragover", function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    zone.classList.add("over");
  });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) zone.classList.remove("over"); });
  document.addEventListener("drop", function (e) {
    zone.classList.remove("over");
    if (!hasFiles(e)) return;
    e.preventDefault();
    add(e.dataTransfer.files);
  });

  clear.addEventListener("click", function () {
    round++;
    queue = [];
    results = [];
    done = 0;
    list.textContent = "";
    drawSummary();
    say();
    input.focus();
  });

  form.hidden = false;
})();
