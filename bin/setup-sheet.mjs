#!/usr/bin/env node
// One-time (idempotent) sheet setup for the harvester:
//   1. Appends harvest columns to the leads tab if missing (by header name):
//      Niche, Region, Source, Date added.
//   2. Creates a "Harvest Log" tab (if missing) with a header row for per-run
//      visibility: Date | Region | Niche | Added | Rejected | Cursor | Notes.
//
//   node bin/setup-sheet.mjs
//
// Safe to re-run. Never touches existing lead data; append-only.
import { sheets as sheetsApi, auth as googleAuth } from "@googleapis/sheets";
import { config } from "../lib/config.mjs";
import { colToA1, normalize, quoteTab } from "../lib/sheets.mjs";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const auth = new googleAuth.GoogleAuth({ keyFile: config.credentialsPath, scopes: SCOPES });
const api = sheetsApi({ version: "v4", auth });
const ssId = config.sheetId;
const tabName = config.sheetTab;
const logTab = config.harvestLogTab;
const qTab = quoteTab(tabName);

// --- 1. ensure harvest columns on the leads tab ---
const meta = await api.spreadsheets.get({ spreadsheetId: ssId });
const sheet = meta.data.sheets.find((s) => s.properties.title === tabName);
if (!sheet) {
  console.error(
    `XX  Tab "${tabName}" not found. Tabs: ${meta.data.sheets.map((s) => s.properties.title).join(", ")}`
  );
  process.exit(1);
}

const headerRes = await api.spreadsheets.values.get({ spreadsheetId: ssId, range: `${qTab}!1:1` });
let header = headerRes.data.values?.[0] || [];

const HARVEST_COLS = ["Niche", "Region", "Source", "Date added"];
const have = new Set(header.map(normalize));
const toAppend = HARVEST_COLS.filter((c) => !have.has(normalize(c)));
if (toAppend.length) {
  const startCol = header.length;
  const range = `${qTab}!${colToA1(startCol)}1:${colToA1(startCol + toAppend.length - 1)}1`;
  await api.spreadsheets.values.update({
    spreadsheetId: ssId,
    range,
    valueInputOption: "RAW",
    requestBody: { values: [toAppend] },
  });
  console.log(`OK  Added columns: ${toAppend.join(", ")}`);
} else {
  console.log("OK  Harvest columns already present (Niche, Region, Source, Date added).");
}

// --- 2. ensure the Harvest Log tab exists ---
const logSheet = meta.data.sheets.find((s) => s.properties.title === logTab);
if (!logSheet) {
  await api.spreadsheets.batchUpdate({
    spreadsheetId: ssId,
    requestBody: { requests: [{ addSheet: { properties: { title: logTab } } }] },
  });
  await api.spreadsheets.values.update({
    spreadsheetId: ssId,
    range: `${quoteTab(logTab)}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [["Date", "Region", "Niche", "Added", "Rejected", "Cursor", "Notes"]] },
  });
  console.log(`OK  Created "${logTab}" tab with header row.`);
} else {
  console.log(`OK  "${logTab}" tab already exists.`);
}

console.log("\nDone. Next: run a harvest for one cell, e.g. /harvest-leads 5\n");
