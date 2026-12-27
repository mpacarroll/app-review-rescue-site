// Intake form for App Review Rescue (hq#1457). Sends the answers to /api/intake on
// this site only. When the endpoint is off, says so and keeps the answers on the page.
(function (root) {
  "use strict";

  var SESSION = /^cs_(test|live)_[A-Za-z0-9]+$/;

  function collect(form) {
    var get = function (n) { var el = form.elements[n]; return el ? String(el.value || "").trim() : ""; };
    var store = form.querySelector('input[name="store"]:checked');
    return {
      appName: get("appName"),
      store: store ? store.value : "",
      rejection: get("rejection"),
      appSummary: get("appSummary"),
      triedSoFar: get("triedSoFar"),
      deadline: get("deadline"),
      email: get("email"),
      sessionId: get("sessionId"),
      website: get("website"),
      consent: !!(form.elements.consent && form.elements.consent.checked)
    };
  }

  function check(data) {
    var errors = [];
    if (!data.appName) errors.push({ field: "appName", text: "Tell us the app's name." });
    if (!data.store) errors.push({ field: "store", text: "Choose App Store or Google Play." });
    if (data.rejection.length < 40) errors.push({ field: "rejection", text: "Paste the full rejection notice." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push({ field: "email", text: "Enter the email address for the report." });
    if (!data.consent) errors.push({ field: "consent", text: "Confirm the notice has no passwords or other people's personal data." });
    return errors;
  }

  function sessionFrom(search) {
    var m = /[?&]session_id=([^&]+)/.exec(search || "");
    var id = m ? decodeURIComponent(m[1]) : "";
    return SESSION.test(id) ? id : "";
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { collect: collect, check: check, sessionFrom: sessionFrom };
  }
  if (!root || !root.document) return;

  function wire() {
    var doc = root.document;
    var form = doc.getElementById("intake");
    if (!form) return;
    var status = doc.getElementById("status");
    var say = function (text, isError) { status.textContent = text; status.className = "form-status" + (isError ? " error" : ""); };
    doc.getElementById("sessionId").value = sessionFrom(root.location.search);

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var data = collect(form);
      var errors = check(data);
      var fields = form.querySelectorAll("[aria-invalid]");
      for (var i = 0; i < fields.length; i++) fields[i].removeAttribute("aria-invalid");
      if (errors.length) {
        errors.forEach(function (e) { var el = form.elements[e.field]; if (el && el.setAttribute) el.setAttribute("aria-invalid", "true"); });
        say(errors.map(function (e) { return e.text; }).join(" "), true);
        var first = form.elements[errors[0].field];
        if (first && first.focus) first.focus(); else if (first && first[0]) first[0].focus();
        return;
      }
      say("Sending...", false);
      root.fetch("/api/intake", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (body) { return { status: res.status, body: body }; }); })
        .then(function (r) {
          if (r.status === 201 || r.status === 202) {
            form.reset();
            say("Thank you. We have your notice and will email the report within two business days.", false);
          } else if (r.status === 503 || r.status === 404 || r.status === 405) {
            say("This form is not open, so nothing was sent. Your answers are still on this page. Please email them to hello@michaelcarroll.studio, or reply to your Stripe receipt.", true);
          } else {
            var list = (r.body && r.body.errors) || ["Something went wrong. Please try again."];
            say(list.join(" "), true);
          }
        })
        .catch(function () { say("We could not reach the server. Your answers are still on this page. Please try again, or email them to hello@michaelcarroll.studio.", true); });
    });
  }

  if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", wire);
  else wire();
})(typeof window !== "undefined" ? window : null);
