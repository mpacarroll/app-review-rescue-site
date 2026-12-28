// Matches an image against the sizes in sizes.js and says what to change (hq#2826).
// No page code here, so the tests can run it alone.
(function (root) {
  "use strict";

  var R = typeof module !== "undefined" && module.exports ? require("./sizes.js") : root.ARR_SHOT_SIZES;

  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function px(w, h) { return w + " x " + h; }

  function appleSets(w, h) {
    return R.APPLE.filter(function (set) {
      return set.sizes.some(function (s) { return s[0] === w && s[1] === h; });
    });
  }

  function isShape(w, h, ratio) { return w * ratio[1] === h * ratio[0]; }
  var WEAR_SIDE = R.PLAY.filter(function (s) { return s.id === "wear"; })[0].shapes[0].width[0];

  function inside(n, range) { return n >= range[0] && n <= range[1]; }

  function playFits(slot, w, h) {
    if (slot.shapes) {
      return slot.shapes.some(function (s) {
        return isShape(w, h, s.ratio) && inside(w, s.width);
      });
    }
    return inside(w, slot.side) && inside(h, slot.side) && Math.max(w, h) <= slot.maxRatio * Math.min(w, h);
  }
  function playSlots(w, h) {
    return R.PLAY.filter(function (slot) { return playFits(slot, w, h); });
  }

  // Would resizing alone, with rounding of up to a pixel, land on this size?
  function sameShape(w, h, tw, th) {
    return Math.abs((h * tw) / w - th) <= 1 || Math.abs((w * th) / h - tw) <= 1;
  }

  // The closest App Store size: one that resizing alone reaches, or else the closest
  // in shape and then in pixels.
  function nearestApple(w, h) {
    var best = null;
    R.APPLE.forEach(function (set) {
      set.sizes.forEach(function (s) {
        var same = sameShape(w, h, s[0], s[1]);
        var shape = Math.abs(Math.log((w / h) / (s[0] / s[1])));
        var size = Math.abs(Math.log((w * h) / (s[0] * s[1])));
        var score = (same ? 0 : 100 + 4 * shape) + 0.5 * size;
        if (!best || score < best.score) best = { score: score, same: same, width: s[0], height: s[1], set: set };
      });
    });
    return best;
  }

  function appleAdvice(w, h) {
    var n = nearestApple(w, h);
    var to = px(n.width, n.height);
    var out = { width: n.width, height: n.height, set: n.set.name, scaleOnly: n.same };
    // A size in an older set is accepted but does not meet Apple's requirement.
    var aim = n.set.need ? "" : n.set.family === "iPad" ? [2064, 2752] : n.set.family === "iPhone" ? [1206, 2622] : "";
    var more = !aim ? "" : " That set is not one Apple requires. For the required " + n.set.family + " set, make one at " +
      (w > h ? px(aim[1], aim[0]) : px(aim[0], aim[1])) + ".";
    var scale = Math.max(n.width / w, n.height / h);
    if (n.same) {
      out.text = "The shape is right. Resize it to exactly " + to + "." +
        (scale > 1.05 ? " That makes it larger, which can look soft. A new capture at full size is better." : "") + more;
      return out;
    }
    var overW = Math.round(w * scale) - n.width, overH = Math.round(h * scale) - n.height;
    var lost = overW > overH ? overW / (w * scale) : overH / (h * scale);
    var side = overW > overH ? num(overW) + " px of width" : num(overH) + " px of height";
    out.text = "Resizing alone will not fix it, because the shape is different. Scaled to fill " + to +
      ", it would lose " + side + ". " +
      (lost > 0.12 ? "Capture it again on that device." : "Crop it, add background, or capture it again on that device.") + more;
    return out;
  }

  function playAdvice(w, h) {
    var phone = R.PLAY[0], long = Math.max(w, h), short = Math.min(w, h);
    if (long > phone.maxRatio * short) {
      var limit = Math.floor(phone.maxRatio * short + 1e-9);
      var trim = short >= phone.side[0] && limit <= phone.side[1];
      return { scaleOnly: false, text: "Resizing alone will not fix it. The long side is " + (long / short).toFixed(2) +
        " times the short side, and the phone limit is " + phone.maxRatio + ". " +
        (trim ? "Crop the long side to " + num(limit) + " px or less, or add background to the short side."
          : "Capture it again on a phone.") };
    }
    if (long > phone.side[1]) {
      var s = phone.side[1] / long;
      return { scaleOnly: true, text: "The shape is right. Resize it to " + px(Math.round(w * s), Math.round(h * s)) +
        ", so that neither side is over " + num(phone.side[1]) + " px." };
    }
    return { scaleOnly: true, text: "The shape is allowed, but a side is under " + phone.side[0] +
      " px. Making it larger will look soft. Capture it again at full size." };
  }

  function extension(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name || "");
    return m ? m[1].toLowerCase() : "";
  }

  // file: { name, bytes }. image: from readImage. transparent: true, false, or null
  // when the pixels were not looked at.
  function checkFile(file, image, transparent) {
    var out = { name: file.name, image: image, apple: null, play: null, notes: [] };
    if (!image.ok || image.damaged) {
      out.problem = image.problem || "The file is damaged or cut off. Export or download it again.";
      return out;
    }
    var w = image.width, h = image.height;
    var a = { sets: appleSets(w, h), fixes: [] };
    var p = { slots: playSlots(w, h), fixes: [], notes: [] };

    if (image.alpha) {
      var fix = transparent === true ? "It has see-through pixels. Put it on a solid background and save it as JPEG, or as PNG with no alpha."
        : transparent === false ? "It has an alpha channel, though no pixel uses it. Save it again as JPEG, or as PNG with no alpha. It will look the same."
          : "It has an alpha channel. Save it again as JPEG, or as PNG with no alpha.";
      a.fixes.push(fix);
      p.fixes.push(fix);
    }
    if (file.bytes > R.PLAY_MAX_BYTES) {
      p.fixes.push("It is " + (file.bytes / 1048576).toFixed(1) + " MB and Google's limit is 8 MB. Save it as JPEG, or as a smaller PNG.");
    }
    if (image.format === "PNG" && !image.alpha && !image.rgb24) {
      p.notes.push("Google asks for a 24-bit PNG. This one is " + image.bits + "-bit " + image.color + ". Saving it as a 24-bit PNG or a JPEG is safer.");
    }
    p.slots.forEach(function (slot) {
      if (slot.safeSide && Math.min(w, h) < slot.safeSide) {
        p.notes.push("For Foldable, Google's two pages give different lowest sizes. " + slot.safeSide + " px or more on each side meets both.");
      }
      if (slot.id === "foldable" && isShape(w, h, [3, 4])) {
        p.notes.push("For Foldable, Google's help page takes 3:4 from games, or as an extra. Its developer guide does not list that shape, so any other app still needs a 4:3 one.");
      }
    });
    if (w === h && w < WEAR_SIDE) {
      p.notes.push("It is too small for Wear OS, which asks for at least " + px(WEAR_SIDE, WEAR_SIDE) + ".");
    }
    if (!a.sets.length) a.advice = appleAdvice(w, h);
    if (!p.slots.length) p.advice = playAdvice(w, h);
    out.apple = a;
    out.play = p;
    [a, p].forEach(function (s) {
      var fits = (s.sets || s.slots).length > 0;
      s.state = !fits ? "no" : s.fixes.length ? "fix" : "ok";
    });

    var ext = extension(file.name);
    var wants = image.format === "PNG" ? ["png"] : ["jpg", "jpeg"];
    if (wants.indexOf(ext) < 0) {
      out.notes.push("The file is a " + image.format + " inside but its name " + (ext ? "ends in ." + ext : "has no ending") +
        ". Rename it to end in ." + wants[0] + ".");
    }
    if (image.orientation > 1) {
      out.notes.push("It carries a rotation tag, so some apps show it turned. The size here is the stored one. Open it, save it upright and check it again.");
    }
    if (image.fourChannels) {
      out.notes.push("It has four color channels, which usually means print colors (CMYK). Save it as RGB.");
    }
    if ((w === 1024 && h === 1024) || (w === 512 && h === 512)) {
      out.notes.push("This is the size of an app icon. Icons go in a different place from screenshots.");
    }
    if (w === 1024 && h === 500) {
      out.notes.push("This is the size of Google Play's feature graphic, which goes in its own place in the listing.");
    }
    return out;
  }

  function appleSummary(results) {
    var seen = results.filter(function (r) { return r.apple; });
    function count(id, state) {
      return seen.filter(function (r) {
        return r.apple.state === state && r.apple.sets.some(function (s) { return s.id === id; });
      }).length;
    }
    function meets(need) {
      return seen.filter(function (r) {
        return r.apple.state === "ok" && r.apple.sets.some(function (s) { return s.need === need; });
      }).length;
    }
    var rows = R.APPLE.map(function (set) {
      return { id: set.id, name: set.name, ready: count(set.id, "ok"), fix: count(set.id, "fix"), max: R.APPLE_MAX };
    }).filter(function (row) { return row.ready + row.fix > 0; });
    var needs = [];
    var medium = meets("iphone-medium"), large = meets("iphone-large");
    if (medium && large) needs.push({ state: "ok", text: "iPhone: you have the medium Dynamic Island set and a large set." });
    else if (medium) needs.push({ state: "warn", text: "iPhone: you have the set in Apple's list of required sizes. A note lower on the same page also asks for a large set, so add one large iPhone screenshot to be safe." });
    else if (large) needs.push({ state: "warn", text: "iPhone: you have a large set, but Apple's list of required sizes names the medium Dynamic Island set. Add one at 1206 x 2622 or 1179 x 2556 to be safe." });
    else needs.push({ state: "missing", text: "iPhone: missing. Apple's list of required sizes names the medium Dynamic Island set, 1206 x 2622 or 1179 x 2556." });
    needs.push(meets("ipad")
      ? { state: "ok", text: "iPad: you have the 13-inch set." }
      : { state: "missing", text: "iPad: missing if your app runs on iPad. Add one at 2064 x 2752 or 2048 x 2732." });
    var others = [["mac", "Mac"], ["watch", "Apple Watch"], ["tv", "Apple TV"], ["vision", "Apple Vision Pro"]];
    var absent = [];
    others.forEach(function (o) {
      if (meets(o[0])) needs.push({ state: "ok", text: o[1] + ": you have at least one." });
      else absent.push(o[1]);
    });
    if (absent.length) needs.push({ state: "info", text: "Also required if your app runs there, and not in your files: " + absent.join(", ") + "." });
    rows.forEach(function (row) {
      if (row.ready > row.max) needs.push({ state: "warn", text: row.name + ": " + row.ready + " files. Apple takes up to " + row.max + " for each device size." });
    });
    var watch = {};
    seen.forEach(function (r) {
      if (r.apple.state === "ok" && r.apple.sets.some(function (s) { return s.id === "watch"; })) watch[px(r.image.width, r.image.height)] = 1;
    });
    if (seen.length && !rows.some(function (row) { return row.id === "duo"; })) needs.push({ state: "info", text: "iPhone Duo: Apple asks for this set from April 2027, for apps using the iOS 27.1 SDK or later. None of your files fit it." });
    if (Object.keys(watch).length > 1) needs.push({ state: "warn", text: "Apple Watch: your files use " + Object.keys(watch).join(" and ") + ". Apple asks for one watch size across all languages." });
    return { rows: rows, needs: needs };
  }

  function playSummary(results) {
    var seen = results.filter(function (r) { return r.play; });
    function pick(id, state) {
      return seen.filter(function (r) {
        return r.play.state === state && r.play.slots.some(function (s) { return s.id === id; });
      });
    }
    var rows = R.PLAY.map(function (slot) {
      return { id: slot.id, name: slot.name, ready: pick(slot.id, "ok").length, fix: pick(slot.id, "fix").length, max: slot.max };
    }).filter(function (row) { return row.ready + row.fix > 0; });
    var needs = [];
    var phones = pick("phone", "ok"), phone = phones.length;
    // A size cannot show that it is a phone: iPad and Mac files fit the same limits. The
    // foldable shapes are asked for as well as the 2 phone ones, so they are named.
    var foldable = phones.filter(function (r) { return r.play.slots.some(function (s) { return s.id === "foldable"; }); }).length;
    needs.push(phone >= 2
      ? { state: "warn", text: "Phone: " + phone + " files fit the phone limits, and Google asks for at least 2. Check that they show the phone layout." +
        (phone - foldable < 2 ? " " + (foldable === phone ? "All" : foldable) + " of them " + (foldable === 1 ? "has" : "have") + " a foldable shape, and Google asks for foldable screenshots as well as the 2 phone ones." : "") }
      : { state: "missing", text: "Phone: " + (phone ? "1 file fits" : "none fit") + ", and Google asks for at least 2." });
    var shapes = [[1, 1], [4, 3], [10, 16]];
    var fold = pick("foldable", "ok");
    function have(s) {
      return fold.some(function (r) { return isShape(r.image.width, r.image.height, s); });
    }
    var left = shapes.filter(function (s) { return !have(s); });
    var gone = left.map(function (s) { return s.join(":"); });
    // Google's help page lets a game turn the last two shapes on their side. The square one has no substitute.
    var enoughForGame = left.length > 0 && have([1, 1]) && left.every(function (s) { return have([s[1], s[0]]); });
    needs.push(!gone.length
      ? { state: "ok", text: "Foldable: you have the 1:1, 4:3 and 10:16 shapes. Google requires foldable screenshots from April 2027." }
      : enoughForGame
      ? { state: "warn", text: "Foldable: enough for a game, by Google's help page. Any other app still needs " + gone.join(", ") + ". Required from April 2027." }
      : { state: "info", text: "Foldable: required from April 2027. Still to make: " + gone.join(", ") + "." });
    rows.forEach(function (row) {
      if (row.max && row.ready > row.max) needs.push({ state: "warn", text: row.name + ": " + row.ready + " files. Google takes up to " + row.max + " for each device type." });
    });
    return { rows: rows, needs: needs };
  }

  var api = {
    checkFile: checkFile, appleSets: appleSets, playSlots: playSlots, nearestApple: nearestApple,
    appleAdvice: appleAdvice, playAdvice: playAdvice, appleSummary: appleSummary, playSummary: playSummary
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ARR_SHOT_CHECK = api;
})(typeof window !== "undefined" ? window : null);
