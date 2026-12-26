// Production defaults for App Review Rescue (hq#1457). Checkout stays off until MC
// approves the public listing. This file is the one source for the price, the days
// and the checkout flag: the page, the generated terms and the tests all read it.
// $399, 2 business days and one free follow-up on the same build are MC's, 2026-11-27.
//
// checkout: "off" | "test" | "live". checkout.js keeps the two links apart:
//   test  opens testPaymentLink only (https://buy.stripe.com/test_...). A branch or
//         deployment preview is in test mode by itself, unless checkout is "live".
//   live  opens livePaymentLink only (https://buy.stripe.com/..., never test_).
// Going live is in the README, "Opening checkout". After changing this file run
// node scripts/build.mjs, which drops the Draft notice from the terms and privacy pages.
//
// testPaymentLink is Otto's $399 test-mode link (plink_1UgZn3FKctZGTcN05nwQILk6).
// library: "off" | "on". The rejection library at /library/ (hq#1675, hq#2533). "on"
// builds plain, indexable pages. "off" builds noindex pages that show only a notice,
// except on a branch preview (library.js). Rebuild after changing it.
window.ARR_CONFIG = {
  price: 399,
  turnaroundDays: 2,
  lateDays: 4,
  followUpDays: 30,
  checkout: "live",
  testPaymentLink: "https://buy.stripe.com/test_5kQ3cvgvl3xF6LAbB19Zm02",
  livePaymentLink: "https://buy.stripe.com/00w5kD2FV0pt0dFcCm18c00",
  library: "on"
};
