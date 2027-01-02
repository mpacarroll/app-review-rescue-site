# Security and privacy: App Review Rescue

This file is public, like everything in this repository.

Sources: `config.js`, `_headers`, `privacy/`, `terms/` and the live site's responses on 2027-01-02.

## Hosting

GitHub Pages serves this repository from `main` at `https://mpacarroll.github.io/app-review-rescue-site/`. What follows from that:

- **A merge to `main` is a publish.** There is no step in between.
- **Every committed file is served**, whatever its name. `.nojekyll` turns off the filter that would hide names starting with a dot or an underscore. On 2027-01-02, `.nojekyll` and `_headers` both answered 200. So will `CLAUDE.md`, `docs/` and `.claude/` once they are on `main`.
- **`_headers` is not applied.** That file format belongs to another kind of host. It is kept so the pages stay ready for one that reads it, and the verify skill tests the pages both with and without it.
- Branches and pull requests are public too, as is every old commit. Deleting a file does not take it back.

## Secrets

This site needs none, and none may be added: no keys, tokens, passwords or private addresses, in a file, a commit, a pull request or a screenshot. The pay links in `config.js` are public addresses, not secrets. Payment happens on Stripe's own page. Anything that needs a Stripe key belongs somewhere else.

If a secret is ever committed, treat it as exposed: tell the owner privately so it can be replaced, and do not describe it in a public issue or pull request.

## Customer data

- The site sets no cookies, runs no analytics or advertising scripts and loads nothing from another host (`privacy/`).
- The decoder matches the pasted notice in the browser. It makes no request and saves nothing (`decoder.js`).
- Customers send their rejection notice and app details by email. None of it, and no report made from it, ever comes into this repository, as a test, a sample or a quote.
- Samples use made-up names and data.
- The privacy page names every company that handles customer data and how long it is kept. It changes **before** the practice does.

## What must never be public

- a customer, their app, their notice or their report
- internal plans, sales figures, unreleased offers or prices
- personal details of the owner or anyone else, beyond the business contact already on the terms page
- a weakness that is not fixed yet. Tell the owner privately

## Who may do what

- Anyone working here, a coding assistant included, may open a **draft** pull request.
- Only the owner approves a merge, and with it a publish.
- Only the owner changes the price, the checkout setting, a pay link, the refund terms, the privacy page's promises or the hosting settings.

## Reporting a problem

Write to the contact address on the terms page.
