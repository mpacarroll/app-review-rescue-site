// Checkout flag for App Review Rescue (hq#1457, hq#2532). Off in production.
// test: config says "test", or the host is a Cloudflare Pages preview. Opens only a
//       Stripe test-mode link.
// live: only when config says "live". Opens only a live link, on every host, and
//       never falls back to the test link.
// The opened link also names the page the box is on (hq#2779), as Stripe's
// client_reference_id. It comes from the page path only: never the referrer, the
// query string, cookies or storage. decide() returns the plain link, so the links
// written into the pages stay plain and work without this script.
(function (root) {
  "use strict";

  var SITE = "app-review-rescue-site";
  // Stripe takes letters, numbers, dashes and underscores, up to 200 characters.
  var PAGE_NAME = /^[A-Za-z0-9_-]{1,200}$/;

  var TEST_LINK = /^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/;
  // A test link has an underscore after "test", so it can never match this one.
  var LIVE_LINK = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/;

  function decide(config, hostname) {
    var cfg = config || {};
    if (cfg.checkout === "live") {
      var live = typeof cfg.livePaymentLink === "string" ? cfg.livePaymentLink : "";
      if (!LIVE_LINK.test(live)) return { state: "off", reason: "no live link" };
      return { state: "live", href: live };
    }
    // A preview is <branch-or-deployment>.<project>.pages.dev. The bare
    // <project>.pages.dev host is the Pages production host and stays off.
    var preview = /^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/.test(hostname || "");
    var wanted = cfg.checkout === "test" || preview;
    var link = typeof cfg.testPaymentLink === "string" ? cfg.testPaymentLink : "";
    if (!wanted) return { state: "off" };
    if (!TEST_LINK.test(link)) return { state: "off", reason: "no test link" };
    return { state: "test", href: link };
  }

  // "/app-review-rescue-site/guides/example/" is "guides-example" and the root is
  // "home". A path Stripe would not accept gives "", and the buy link stays plain.
  function pageName(pathname) {
    if (typeof pathname !== "string" || pathname.charAt(0) !== "/") return "";
    var parts = pathname.split("/").filter(Boolean);
    if (parts[0] === SITE) parts.shift();
    if (parts[parts.length - 1] === "index.html") parts.pop();
    var name = parts.length ? parts.join("-") : "home";
    return PAGE_NAME.test(name) ? name : "";
  }

  // href is always one decide() has already checked.
  function withPage(href, pathname) {
    var name = pageName(pathname);
    if (!name) return href;
    return href + (href.indexOf("?") === -1 ? "?" : "&") + "client_reference_id=" + name;
  }

  // Every buy box on the page follows the one decision. A box may leave out a part.
  function apply(doc, result, pathname) {
    var on = result.state === "test" || result.state === "live";
    var show = function (box, name, visible) {
      var el = box.querySelector("[" + name + "]");
      if (el) el.hidden = !visible;
    };
    Array.prototype.forEach.call(doc.querySelectorAll("[data-checkout]"), function (box) {
      show(box, "data-checkout-off", !on);
      show(box, "data-checkout-on", on);
      show(box, "data-checkout-test", result.state === "test");
      var buy = box.querySelector("[data-buy]");
      if (on && buy) buy.setAttribute("href", withPage(result.href, pathname));
    });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { decide: decide, apply: apply, pageName: pageName };
  }
  if (root && root.document) {
    var run = function () { apply(root.document, decide(root.ARR_CONFIG, root.location.hostname), root.location.pathname); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", run);
    else run();
  }
})(typeof window !== "undefined" ? window : null);
