// The rejection quiz (hq#2781). The ten cards and their answers are plain HTML in
// index.html, so the page reads fine without this file. This turns them into a game,
// one card at a time. Makes no request and stores nothing.
(function (root) {
  "use strict";

  var PAGE = "https://mpacarroll.github.io/app-review-rescue-site/quiz/";
  var RIGHT = "\u25A0"; // black square, a text symbol
  var WRONG = "\u25A1"; // white square, a text symbol

  function count(results) {
    return results.filter(Boolean).length;
  }

  // One square per app, in order. It shows right or wrong, never the answer.
  function row(results) {
    return results.map(function (ok) { return ok ? RIGHT : WRONG; }).join(" ");
  }

  function resultText(results) {
    return "Would App Review reject it? I got " + count(results) + " of " + results.length + ".\n" + row(results);
  }

  function shareText(results) {
    return resultText(results) + "\n" + PAGE;
  }

  function scoreLine(right, total) {
    if (right === total) return "A clean sweep. Real reviewers may still disagree with both of us.";
    if (right >= total * 0.7) return "Good eye. You would be a fair and slightly feared reviewer.";
    if (right >= total * 0.4) return "About what a coin would get. In your defense, some of these were picked to fool you.";
    return "Reverse every answer and you did very well.";
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { PAGE: PAGE, count: count, row: row, resultText: resultText, shareText: shareText, scoreLine: scoreLine };
  }
  if (!root || !root.document) return;

  var doc = root.document;
  var cards, results, at;
  var $ = function (id) { return doc.getElementById(id); };

  // This file loads in the head, so the class is set before the cards are painted.
  doc.documentElement.classList.add("quiz-js");

  function make(tag, className, text) {
    var el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function choice(text, answer, card) {
    var b = make("button", "", text);
    b.type = "button";
    b.addEventListener("click", function () { pick(card, answer); });
    return b;
  }

  // Swaps a card's "Show the answer" for two buttons and a verdict that stays hidden.
  function prepare(card, i) {
    var details = card.querySelector("details");
    var why = card.querySelector(".quiz-why");
    var verdict = card.querySelector(".quiz-verdict");
    var name = card.querySelector(".quiz-name");
    var ask = make("div", "quiz-asking");
    var question = make("p", "quiz-ask", "Your call?");
    var choices = make("div", "quiz-choices");
    question.id = "quiz-ask-" + i;
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-labelledby", question.id);
    choices.appendChild(choice("Likely rejected", "reject", card));
    choices.appendChild(choice("Likely fine", "fine", card));
    ask.appendChild(question);
    ask.appendChild(choices);
    card.appendChild(ask);

    name.tabIndex = -1;
    verdict.tabIndex = -1;
    verdict.insertBefore(make("span", "quiz-mark"), verdict.firstChild);
    verdict.insertBefore(doc.createTextNode(" "), verdict.lastChild);
    var next = make("button", "", i + 1 < cards.length ? "Next app" : "See your score");
    next.type = "button";
    next.addEventListener("click", function () { deal(i + 1); });
    why.appendChild(next);
    card.appendChild(why);
    card.removeChild(details);
  }

  function drawBar() {
    var pips = $("quiz-pips");
    var done = at >= cards.length;
    $("quiz-count").textContent = "App " + Math.min(at + 1, cards.length) + " of " + cards.length + ". Score " + count(results) + ".";
    $("quiz-bar").hidden = done;
    pips.textContent = "";
    cards.forEach(function (card, i) {
      var state = i < results.length ? (results[i] ? " quiz-pip-right" : " quiz-pip-wrong") : i === at ? " quiz-pip-now" : "";
      pips.appendChild(make("span", "quiz-pip" + state));
    });
  }

  function pick(card, answer) {
    if (results.length > at) return;
    var ok = card.getAttribute("data-answer") === answer;
    results.push(ok);
    card.querySelector(".quiz-asking").hidden = true;
    card.querySelector(".quiz-mark").textContent = ok ? "You got it." : "Not this time.";
    card.querySelector(".quiz-why").hidden = false;
    drawBar();
    card.querySelector(".quiz-verdict").focus({ preventScroll: true });
    card.querySelector(".quiz-why").scrollIntoView({ block: "nearest" });
  }

  function deal(i, first) {
    at = i;
    cards.forEach(function (card, n) {
      card.hidden = n !== i;
      card.querySelector(".quiz-asking").hidden = false;
      card.querySelector(".quiz-why").hidden = true;
    });
    $("quiz-end").hidden = i < cards.length;
    drawBar();
    if (i >= cards.length) finish();
    if (first) return;
    var target = i < cards.length ? cards[i].querySelector(".quiz-name") : $("quiz-score");
    target.focus({ preventScroll: true });
    $("quiz").scrollIntoView();
  }

  function finish() {
    var right = count(results);
    var list = $("quiz-missed-list");
    $("quiz-result").hidden = false;
    $("quiz-score").textContent = right + " of " + cards.length;
    $("quiz-line").textContent = scoreLine(right, cards.length);
    $("quiz-missed").hidden = right === cards.length;
    list.textContent = "";
    cards.forEach(function (card, i) {
      if (results[i]) return;
      var item = make("li");
      var rule = card.querySelector(".quiz-why .small a").cloneNode(true);
      var guide = card.querySelector(".quiz-guide a");
      item.appendChild(make("strong", "", card.querySelector(".quiz-name").textContent));
      item.appendChild(doc.createTextNode(": " + card.querySelector(".quiz-stamp").textContent.toLowerCase() + ". "));
      item.appendChild(rule);
      if (guide) {
        item.appendChild(doc.createTextNode(", or our page: "));
        item.appendChild(guide.cloneNode(true));
      }
      list.appendChild(item);
    });
    $("quiz-share-text").value = shareText(results);
    $("quiz-status").textContent = "";
  }

  // Older browsers, and pages without clipboard permission, select the text instead.
  function selectText() {
    var box = $("quiz-share-text");
    box.focus();
    box.select();
    var copied = false;
    try { copied = doc.execCommand("copy"); } catch (e) { copied = false; }
    if (copied) $("quiz-copy").focus();
    $("quiz-status").textContent = copied ? "Copied." : "Your browser blocked the copy. The text is selected, so copy it from there.";
  }

  function copy() {
    var clip = root.navigator.clipboard;
    $("quiz-status").textContent = "";
    if (!clip || !clip.writeText) return selectText();
    clip.writeText($("quiz-share-text").value).then(function () {
      $("quiz-status").textContent = "Copied.";
    }, selectText);
  }

  function share() {
    $("quiz-status").textContent = "";
    root.navigator.share({ text: resultText(results), url: PAGE }).catch(function (e) {
      if (e && e.name === "AbortError") return;
      $("quiz-status").textContent = "Sharing did not work here. Use Copy result instead.";
    });
  }

  function start(first) {
    results = [];
    deal(0, first);
  }

  function run() {
    cards = Array.prototype.slice.call(doc.querySelectorAll(".quiz-card"));
    cards.forEach(prepare);
    $("quiz-copy").addEventListener("click", copy);
    $("quiz-again").addEventListener("click", function () { start(false); });
    if (typeof root.navigator.share === "function") {
      $("quiz-share").hidden = false;
      $("quiz-share").addEventListener("click", share);
    }
    start(true);
    $("quiz").classList.add("quiz-ready");
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run);
  else run();
})(typeof window !== "undefined" ? window : null);
