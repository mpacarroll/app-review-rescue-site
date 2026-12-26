// Rejection library flag (hq#1675). Off in production: each library page shows
// only its notice until ARR_CONFIG.library is "on" or the host is a Cloudflare
// Pages preview. Makes no request.
(function (root) {
  "use strict";

  function decide(config, hostname) {
    if ((config || {}).library === "on") return "on";
    // A preview is <branch-or-deployment>.<project>.pages.dev. The bare
    // <project>.pages.dev host is the Pages production host and stays off.
    return /^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/.test(hostname || "") ? "on" : "off";
  }

  function apply(doc, state) {
    doc.querySelectorAll("[data-library-off]").forEach(function (x) { x.hidden = state === "on"; });
    doc.querySelectorAll("[data-library-on]").forEach(function (x) { x.hidden = state !== "on"; });
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { decide: decide, apply: apply };
  if (root && root.document) {
    var run = function () { apply(root.document, decide(root.ARR_CONFIG, root.location.hostname)); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", run);
    else run();
  }
})(typeof window !== "undefined" ? window : null);
