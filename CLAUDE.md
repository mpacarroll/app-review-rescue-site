# app-review-rescue-site

The public site for App Review Rescue, a paid service of MC AI Studio LLC: plain HTML, CSS and JavaScript, with no framework, no packages and no build step here.

**This repository is public, and GitHub Pages serves every committed file from `main`, this one included.** Write nothing here, or in a pull request, that a customer or a stranger should not read.

## Commands

- Check everything: `node .claude/skills/verify/check.js`
- Links and files only, a few seconds: `node .claude/skills/verify/check.js --links`
- Look at it: `node .claude/skills/verify/check.js --serve`, then open `http://127.0.0.1:8123/app-review-rescue-site/`

## Rules

- **A merge to `main` publishes the site at once.** Open every pull request as a draft. Only the owner approves a merge.
- **Checkout is live and takes real money.** `config.js` holds the price, the checkout setting and the pay links. Do not change any of them, or any price, delivery time or refund wording, without the owner's written yes. Never press a pay link or send the intake email while testing.
- `config.js` opens with a comment from before launch. The values below it are what the site does.
- The same price and promises stand in the pages, the terms, `llms.txt` and the structured data. Change them together.
- Pages come from a generator that is not in this repository (`config.js` names it). If you edit a page by hand, say so in the pull request, so the source gets the same change and the next export does not undo it.
- Never promise approval, a review time or an outcome. Never imply a tie to Apple or Google.
- No invented customers, quotes, numbers or results. Anything made up, such as the sample, says so.
- A store rule is quoted with a link to the store's page and the date it was read. Read that page again before changing the quote.
- No cookies, analytics, third-party scripts, fonts or images. The decoder keeps the notice in the browser. If that changes, the privacy page changes first.
- Scripts and styles live in files, never inline, because `_headers` sets a policy that refuses inline code on a host that reads it. GitHub Pages does not read `_headers`.
- Links start with `/app-review-rescue-site/`. A new page needs a canonical link, a place in `sitemap.xml` and a link from another page, or a `noindex` tag.
- American English, plain words, no em dashes, no exclamation points. Say "we", not a person's name.
- Say READY only with the line the verify skill asks for.

## Where to look

| For | Read |
| --- | --- |
| Testing a change end to end | `.claude/skills/verify/SKILL.md` |
| Who it is for, what it sells, what it never promises | `docs/PRODUCT.md` |
| Type, color, layout, accessibility | `docs/DESIGN.md` |
| Hosting, secrets, customer data, who may publish | `docs/SECURITY.md` |
