---
name: harvest-leads
description: Find NEW, valid business prospect emails for muunoob and append them to the shared outreach Google Sheet (Status blank => Pending). You are the intelligence: walk the (region x niche) coverage matrix, discover real local businesses + a real contact email for each via WebSearch/WebFetch, then feed candidates to bin/harvest.mjs which validates (syntax + MX + dedupe) and appends. Use when the user asks to "harvest leads", "find new leads", or runs /harvest-leads.
---

# harvest-leads

You are the **intelligence** in a lead-harvesting engine. The Node scripts handle plumbing
(coverage cursor, email validation, dedupe, Sheet append, logging). You handle the thinking:
discovering real businesses and finding a real contact email for each.

Run everything from the project root: `d:\lead-harvester`.

## Input
`/harvest-leads [N]` — N = the daily cap of NEW valid leads to add (default `DAILY_HARVEST`
from `.env`, currently 50). Stop once N valid+new leads are appended, or once you've made a
reasonable effort across cells.

## What counts as a good lead
A real, currently-operating **local SMB** that muunoob could pitch (web/app/e-commerce,
automation/CRM, branding, video/social) **with a real, reachable contact email**. Prefer the
business's own-domain address (info@, hello@, owner name); a public Gmail/role address they
actually use is acceptable. Never invent or guess an email — only use one you actually found.

## Procedure

### Step 0 — Get the current cell
Run: `node bin/next-cell.mjs --json`
Parse the JSON. You get `{ region: {label,...}, niche: {label, search}, key }`, or `{done:true}`
if the whole matrix is covered (tell the user and stop). The `niche.search` array holds query
hints; combine each with `region.label`, e.g. `"independent bookstore in Los Angeles, CA"`.

Track how many valid leads you still need: `remaining = N - (appended so far)`.

### Step 1 — Discover businesses in this (region, niche)
Use **WebSearch** with the niche's search hints + the region, plus Google Maps/Business listings,
Yelp, and niche directories. Collect a list of candidate businesses, each with:
- business **name**
- **website** (if any) — their own domain is the goal
- **city** within the region

Aim to gather noticeably MORE businesses than `remaining`, because many will be rejected at
validation (no MX, dupes, junk). Skip national chains and franchises — target independents.

### Step 2 — Find a real contact email for each
For each business:
1. **WebFetch the business's own site** — check the homepage, then **Contact / About / footer**
   for `mailto:` links and on-page addresses. Prefer own-domain (`info@`, `hello@`, owner name).
2. If there's no site or no email there, check their **Google Business listing / Facebook page /
   a reputable directory** for a public contact address.
3. Capture: `company`, `email`, `website` (or `"(none)"`), `platform` if obvious
   (Shopify/Wix/Squarespace/WordPress), and a `source` (e.g. "Google Maps", "business website",
   "Yelp"). Leave `notes` empty — harvest.mjs builds a provenance note automatically.

**Respect each source's ToS/robots; don't hammer sites — fetch a few pages per business, not the
whole site.** If you genuinely can't find an email for a business, drop it and move on.

### Step 3 — Hand candidates to the validator/appender
Write the businesses you found this cell to `state/_candidates.json` as a JSON array:
```json
[
  { "company": "Acme Books", "email": "info@acmebooks.com", "website": "https://acmebooks.com",
    "platform": "Shopify", "source": "business website" },
  { "company": "Roast & Co", "email": "hello@roastco.cafe", "website": "https://roastco.cafe",
    "source": "Google Maps" }
]
```
Then run (use the cell's labels; cap to what you still need):
```
node bin/harvest.mjs --file state\_candidates.json --cap <remaining> ^
  --region "<region.label>" --niche "<niche.label>" --source "web"
```
harvest.mjs will: de-dupe against the Sheet + within the batch, validate **syntax + MX +
junk-domain**, **append** the valid/new ones with **Status blank (Pending)**, update coverage
stats, and write a **Harvest Log** row. Read its printed report — note how many were `+ accepted`
vs `- rejected` and the reasons (`dup-email`, `dup-domain`, `dup-name`, `no-mx`, `junk-domain`,
`bad-syntax`, `cap-reached`).

> Pass candidates via the **file** (`--file`), not an inline string — Windows PowerShell mangles
> inline JSON quoting. Overwrite `state\_candidates.json` fresh for each cell.

### Step 4 — Advance the matrix and repeat
- If you still need more leads and this cell **still has untapped businesses**, gather more from
  the same cell (Steps 1–3).
- If this cell is **exhausted** (you've searched reasonably and find no more new, valid leads),
  mark it done and move on:
  `node bin/next-cell.mjs --mark-done --added <#accepted-this-cell> --rejected <#rejected-this-cell>`
  Then go back to Step 0 for the next cell.
- If you simply want to move to the next cell without marking this one fully done (e.g. you got
  some but want variety), use `node bin/next-cell.mjs --advance`.

Continue until **N valid new leads have been appended** or you've made a fair effort across
several cells. Never exceed the cap — harvest.mjs enforces it, but stop feeding it once you hit N.

### Step 5 — Report
Print a concise summary: total new leads appended, broken down by region/niche, plus the main
rejection reasons. Remind the user these rows are **Pending** and the outreach engine
(separate project) will pick them up. Show the coverage status:
`node bin/next-cell.mjs --status`.

## Guardrails
- **Only append real, valid, NEW leads.** Never fabricate businesses or emails. Every appended
  row passed syntax + MX + dedupe inside harvest.mjs.
- **Append-only, Status blank.** Never overwrite existing rows; never set a status.
- **≤ N/day.** Respect the cap.
- **Respect robots/ToS**; rate-limit politely; prefer official sites and Google Business listings.
- Coverage is persisted in `state/coverage.json` — don't re-cover cells marked done.
- Don't enable paid APIs (Places) or the SMTP probe unless the user explicitly opts in.
