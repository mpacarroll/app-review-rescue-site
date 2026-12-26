// Checkout flag for App Review Rescue (hq#1457, hq#2532). Off in production.
// test: config says "test", or the host is a Cloudflare Pages preview. Opens only a
//       Stripe test-mode link.
// live: only when config says "live". Opens only a live link, on every host, and
//       never falls back to the test link.
(function (root) {
  "use strict";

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

  function apply(doc, result) {
    var box = doc.querySelector("[data-checkout]");
    if (!box) return;
    var on = result.state === "test" || result.state === "live";
    box.querySelector("[data-checkout-off]").hidden = on;
    box.querySelector("[data-checkout-on]").hidden = !on;
    box.querySelector("[data-checkout-test]").hidden = result.state !== "test";
    if (on) box.querySelector("[data-buy]").setAttribute("href", result.href);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { decide: decide, apply: apply };
  }
  if (root && root.document) {
    var run = function () { apply(root.document, decide(root.ARR_CONFIG, root.location.hostname)); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", run);
    else run();
  }
})(typeof window !== "undefined" ? window : null);
