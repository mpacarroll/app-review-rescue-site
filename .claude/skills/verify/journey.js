// The main journey: a developer with a rejection notice, up to the buy button and no further.
// Never click a pay link or the email link here. All of the text below is made up.
"use strict";
const LIVE_LINK = /^https:\/\/buy\.stripe\.com\/(?!test_)[A-Za-z0-9]+/;

async function walk({ page, home, expect, shot }) {
  // 1. The home page, by keyboard first.
  await page.goto(home);
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement.className === "skip"), "the first Tab stop is not the skip link");
  await shot("1-home");

  // 2. The free decoder.
  await page.locator('main a[href$="/tools/rejection-decoder/"]').first().click();
  const result = page.locator("#result");
  const decode = async (text) => {
    await page.fill("#notice", text);
    await page.click('#decoder button[type="submit"]');
    return result.innerText();
  };
  expect(/Paste your notice first/.test(await decode("")), "an empty notice is not explained");
  expect(/not enough to go on/.test(await decode("rejected")), "a one-word notice is not explained");
  expect(!/names one rule/.test(await decode("The app crashed on an iPad running iOS 18.2, version 2.1.0 of the build.")), "a version number was read as a rule");
  expect(/Rules to read for your notice: 2/.test(await decode("Guideline 4.3 - Design - Spam")), "4.3 alone does not show both halves");
  expect(/developer account/.test(await decode("Your developer account has been terminated under section 3.2.")), "an account termination is not flagged as out of scope");
  await decode('Guideline 4.3(a) <img src=x onerror="document.title=1">');
  expect((await result.locator("img").count()) === 0, "pasted markup became part of the page");
  await page.click("#clear");
  expect(await result.isHidden(), "Clear leaves the last answer on the page");
  const answer = await decode("Guideline 4.3(a) - Design - Spam\nWe noticed your app shares a similar binary and metadata with other apps.");
  expect(/names one rule/.test(answer) && /4\.3\(a\)/.test(answer), "a 4.3(a) notice is not recognized");
  expect(await page.evaluate(() => document.activeElement.id === "result-title"), "focus does not move to the answer");
  await shot("2-decoder");

  // 3. The guide it points to, then the sample report.
  await result.locator('a[href*="guides/"]').first().click();
  expect(/4\.3\(a\)/.test(await page.locator("h1").innerText()), "the decoder's first link is not the 4.3(a) guide");
  await page.locator('nav a[href$="/sample/"]').click();
  expect(/made.up/i.test(await page.locator("main").innerText()), "the sample does not say it is made up");

  // 4. The price, and the buy button. Look, do not press.
  await page.locator('nav a[href$="#price"]').click();
  const price = page.locator("#price");
  const buy = price.locator("[data-buy]");
  expect(await buy.isVisible(), "the buy button is not visible");
  expect(LIVE_LINK.test(await buy.getAttribute("href")), "the buy button has no live pay link");
  expect(await price.locator('a[href$="/terms/"]').first().isVisible(), "the terms are not linked beside the buy button");
  const shown = await price.locator(".amount").innerText();
  expect(shown === "$" + (await page.evaluate(() => window.ARR_CONFIG.price)), `the price shown, ${shown}, is not the one in config.js`);
  await shot("3-price");

  // 5. After paying: the page that starts the email. Read it, do not press it.
  await price.locator('a[href$="/intake/"]').click();
  const mail = decodeURIComponent(await page.locator('main a[href*="subject="]').getAttribute("href"));
  expect(["App name:", "Store", "What I have tried", "rejection notice:"].every((x) => mail.includes(x)), "the email does not ask for everything the terms list");
  await shot("4-send");
}

module.exports = { base: "/app-review-rescue-site/", origin: "https://mpacarroll.github.io", configName: "ARR_CONFIG", walk };
