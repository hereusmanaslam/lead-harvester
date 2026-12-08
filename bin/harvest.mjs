#!/usr/bin/env node
// Orchestrate one harvest run: take candidate businesses, VALIDATE each email
// (syntax + MX + junk filter), DE-DUPE against the Sheet (and within the batch),
// APPEND the valid/new ones (Status blank => Pending), and write a Harvest Log
// row. Append-only; never overwrites existing rows.
//
// Input — a JSON array of candidates, from a file, stdin, or an inline string:
//   node bin/harvest.mjs --file candidates.json --region "San Diego, CA" --niche "Cafés" --source "Google Maps"
//   type candidates.json | node bin/harvest.mjs --region "..." --niche "..." --source "..."
//   node bin/harvest.mjs --candidates "[{...}]"
//
// Each candidate object:
//   { "company": "Acme Books", "email": "info@acme.com",
//     "website": "https://acme.com" | "(none)", "platform": "Shopify" (optional),
//     "notes": "..." (optional), "niche": "..." (optional, falls back to --niche),
//     "region": "..." (optional, --region), "source": "..." (optional, --source) }
//
// Flags:
//   --cap N        max NEW valid leads to append (default DAILY_HARVEST from .env)
//   --dry-run      validate + report, but DO NOT append or log
//   --no-coverage  don't update state/coverage.json run stats
import { readFileSync } from "node:fs";
import { config } from "../lib/config.mjs";
import { appendRows, appendLog, cleanEmail } from "../lib/sheets.mjs";
import { validateEmail } from "../lib/validate.mjs";
import { loadDeduper } from "../lib/dedupe.mjs";
import * as coverage from "../lib/coverage.mjs";

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : undefined;
};

const dryRun = has("--dry-run");
const updateCoverage = !has("--no-coverage");
const cap = (() => {
  const v = val("--cap") ?? args.find((a) => /^\d+$/.test(a));
  const n = parseInt(v ?? "", 10);
  return Number.isNaN(n) || n < 1 ? config.dailyHarvest : n;
})();
const defNiche = val("--niche") || "";
const defRegion = val("--region") || "";
const defSource = val("--source") || "";

function localDate() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function loadCandidates() {
  let raw = val("--candidates");
  const file = val("--file");
  if (!raw && file) raw = readFileSync(file, "utf8");
  if (!raw) raw = readStdin();
  raw = (raw || "").trim();
  if (!raw) {
    console.error(
      "No candidates provided. Pass --file <path>, --candidates '<json>', or pipe JSON via stdin."
    );
    process.exit(2);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    console.error(`Could not parse candidates JSON: ${e.message}`);
    process.exit(2);
  }
  if (!Array.isArray(parsed)) {
    console.error("Candidates JSON must be an array.");
    process.exit(2);
  }
  return parsed;
}

const candidates = loadCandidates();
const deduper = await loadDeduper();

const accepted = [];
const rejected = [];
const date = localDate();

for (const c of candidates) {
  const company = String(c.company || c.business || "").trim();
  const email = cleanEmail(c.email || "");
  const websiteRaw = String(c.website || "").trim();
  const website = websiteRaw || "(none)";
  const niche = String(c.niche || defNiche).trim();
  const region = String(c.region || defRegion).trim();
  const source = String(c.source || defSource).trim();
  const platform = String(c.platform || "").trim();
  const notes =
    String(c.notes || "").trim() ||
    `niche=${niche}; region=${region}; source=${source || "web"}`;

  if (!company) {
    rejected.push({ company: "(no name)", email, reason: "missing-company" });
    continue;
  }
  if (accepted.length >= cap) {
    rejected.push({ company, email, reason: "cap-reached" });
    continue;
  }

  // De-dupe first (cheap), then validate (network).
  const dup = deduper.check({ email, website, company });
  if (dup.dup) {
    rejected.push({ company, email, reason: dup.reason });
    continue;
  }
  const v = await validateEmail(email);
  if (!v.ok) {
    rejected.push({ company, email, reason: v.reason });
    continue;
  }

  const row = { company, email, website, platform, notes, niche, region, source, dateAdded: date };
  accepted.push(row);
  deduper.record({ email, website, company }); // block later batch dups
}

// --- report ---
console.log(`\nHarvest — cap ${cap}, ${candidates.length} candidate(s)\n`);
for (const r of accepted) console.log(`  + ${r.company}  <${r.email}>  [${r.region} / ${r.niche}]`);
for (const r of rejected) console.log(`  - ${r.company}  <${r.email || "-"}>  rejected: ${r.reason}`);
console.log(`\n${accepted.length} accepted, ${rejected.length} rejected.`);

if (dryRun) {
  console.log("\n(dry-run: nothing written to the Sheet.)\n");
  process.exit(0);
}

if (accepted.length) {
  const { appended } = await appendRows(accepted);
  console.log(`\nAppended ${appended} row(s) to "${config.sheetTab}" (Status blank => Pending).`);
}

// --- coverage stats + Harvest Log ---
let cursorKey = "";
if (updateCoverage) {
  const state = coverage.load();
  const cur = coverage.currentCell(state);
  cursorKey = cur ? cur.key : "(exhausted)";
  coverage.recordRun(state, { added: accepted.length, rejected: rejected.length });
  coverage.save(state);
}

try {
  const regionLabel = defRegion || accepted[0]?.region || rejected[0]?.region || "";
  const nicheLabel = defNiche || accepted[0]?.niche || "";
  const note = rejected.length
    ? `top reject: ${rejected[0].reason}`
    : "";
  await appendLog([date, regionLabel, nicheLabel, accepted.length, rejected.length, cursorKey, note]);
  console.log(`Logged run to "${config.harvestLogTab}".\n`);
} catch (e) {
  console.log(`(could not write Harvest Log: ${e.message})\n`);
}
