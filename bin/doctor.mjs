#!/usr/bin/env node
// Preflight: verifies .env, service-account key, Sheets read access (and counts
// existing leads), and that DNS MX lookups work. Writes nothing.
//
//   node bin/doctor.mjs
import { existsSync } from "node:fs";
import { config } from "../lib/config.mjs";
import { resolveMxHosts } from "../lib/validate.mjs";

let ok = 0,
  fail = 0;
const pass = (m) => {
  ok++;
  console.log(`  OK  ${m}`);
};
const bad = (m) => {
  fail++;
  console.log(`  XX  ${m}`);
};

console.log("\nlead-harvester — preflight\n");

// 1. .env present
if (existsSync(new URL("../.env", import.meta.url))) pass(".env found");
else bad(".env missing — copy .env.example to .env and fill it in");

// 2. service-account key
if (existsSync(config.credentialsPath)) pass(`service-account key: ${config.credentialsPath}`);
else bad(`service-account key NOT found at ${config.credentialsPath}`);

// 3. Sheets read + existing lead count
try {
  const { loadExistingIndex } = await import("../lib/sheets.mjs");
  const { emails, domains, names } = await loadExistingIndex();
  pass(
    `Sheets OK — ${emails.size} existing email(s), ${domains.size} domain(s), ` +
      `${names.size} business name(s) (tab "${config.sheetTab}")`
  );
} catch (e) {
  bad(`Sheets read failed: ${e.message}`);
}

// 4. MX lookup works — uses the same path as validation (native dns.resolveMx,
//    with a DNS-over-HTTPS fallback when the local resolver is unavailable).
try {
  const mx = await resolveMxHosts("gmail.com");
  if (mx && mx.length) pass(`MX lookup OK (gmail.com -> ${mx.length} record(s))`);
  else bad("MX lookup returned no records for gmail.com");
} catch (e) {
  bad(`MX lookup failed: ${e.message}`);
}

console.log(`\n${fail === 0 ? "All good." : `${fail} problem(s), ${ok} ok.`}\n`);
process.exit(fail === 0 ? 0 : 1);
