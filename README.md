# Lead-Harvesting Engine — muunoob studios

Finds **new, valid business prospect emails** across multiple niches and US regions, de-duplicates
them against the shared Google Sheet, validates deliverability, and **appends new Pending rows** to
the same Sheet — so the [cold-outreach engine](https://github.com/hereusmanaslam/bookstore-outreach)
then drafts and sends to them.

- **Intelligence** (finding businesses + emails) = done by Claude Code via WebSearch/WebFetch.
- **Plumbing** (Sheets append, dedup, validation, area/niche cursor) = small Node scripts in `bin/` + `lib/`.
- **No paid APIs required.** Email-finder APIs (Hunter/Apollo) and the Google Places API are optional and OFF by default.

```
bin/     the harvest + sheet-append scripts
lib/     config · sheets · validation
config/  niches.js · regions.js   (what to search, and where)
state/   coverage.json · _candidates.json   (progress cursor — gitignored)
tools/   audit · check-dupes · append-scratch
```

It shares the **same Google service account and Google Sheet** as the outreach engine (see the brief
`LEAD-HARVESTER-BRIEF.md` in that repo for the full design).

## Setup (each teammate uses their OWN credentials — nothing secret is in this repo)

1. **Install Node 18+**, then in this folder: `npm install`
2. **Copy the env template:** `cp .env.example .env`
3. **Fill in `.env`:**
   - `SHEET_ID` — the shared Sheet (already pre-filled in the example).
   - `GOOGLE_APPLICATION_CREDENTIALS` — path to a Google **service-account JSON** that has access
     to the Sheet. Get this from Awais (see "Access" below). Point the var at the file; **never commit it.**
4. **Run a harvest:** `node bin/harvest.mjs` (respects `DAILY_HARVEST`, default 50). New leads land
   in the Sheet with **Status blank (Pending)**.

## Access to the Sheet + data

This engine reads/writes a Google Sheet. You get access **one of two ways** (ask Awais):

- **To view the data / demo the mechanism:** Awais shares the Google Sheet directly with your Google
  account — you then see every lead and all columns live in Google Sheets. No credentials needed.
- **To actually run the harvester against the Sheet:** you need the **service-account key**
  (`service-account.json`). Awais sends it to you over a secure channel (NOT email/GitHub) and the
  Sheet is already shared with that service account as Editor.

## Important

- **Secrets never go in git.** `.env`, `secrets/`, and `state/` are gitignored. Keep it that way.
- The Sheet holds real prospect contact data (PII) — treat the exported data and credentials as confidential.
