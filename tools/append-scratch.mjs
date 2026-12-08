// Throwaway verification of the append + header-name column mapping, run against
// a scratch tab so we never pollute the production leads tab (which the outreach
// engine auto-emails). Creates the tab, appends, reads back, deletes the tab.
import { sheets as sheetsApi, auth as googleAuth } from "@googleapis/sheets";
import { config } from "../lib/config.mjs";
import { quoteTab } from "../lib/sheets.mjs";

const SCRATCH = "__harvest_scratch";
process.env.SHEET_TAB = SCRATCH; // make sheets.mjs target the scratch tab

const auth = new googleAuth.GoogleAuth({
  keyFile: config.credentialsPath,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const api = sheetsApi({ version: "v4", auth });
const ssId = config.sheetId;

// Replicate the production header so column mapping is exercised faithfully.
const HEADER = [
  "Company", "Contact Name", "Email", "LinkedIn URL", "Status", "Touchpoint #",
  "Last Contact", "Platform", "Follow-up Due", "Potential", "Notes", "Cc",
  "Website", "Proposal (Drive link)", "Subject", "Email body", "Date sent",
  "Niche", "Region", "Source", "Date added",
];

// clean up any leftover scratch tab first
const meta0 = await api.spreadsheets.get({ spreadsheetId: ssId });
const existing = meta0.data.sheets.find((s) => s.properties.title === SCRATCH);
if (existing) {
  await api.spreadsheets.batchUpdate({
    spreadsheetId: ssId,
    requestBody: { requests: [{ deleteSheet: { sheetId: existing.properties.sheetId } }] },
  });
}

// create scratch tab + header
await api.spreadsheets.batchUpdate({
  spreadsheetId: ssId,
  requestBody: { requests: [{ addSheet: { properties: { title: SCRATCH } } }] },
});
await api.spreadsheets.values.update({
  spreadsheetId: ssId,
  range: `${quoteTab(SCRATCH)}!A1`,
  valueInputOption: "RAW",
  requestBody: { values: [HEADER] },
});

// import appendRows AFTER SHEET_TAB is set so config picks up the scratch tab
const { appendRows } = await import("../lib/sheets.mjs");
await appendRows([
  {
    company: "Scratch Cafe",
    email: "1. info@scratch-example.test",
    website: "https://scratch-example.test",
    platform: "Shopify",
    notes: "niche=cafe; region=Testville; source=scratch",
    niche: "Cafés, coffee shops & bakeries",
    region: "Testville, TS",
    source: "scratch-test",
    dateAdded: "2026-06-08",
  },
]);

// read back row 2
const back = await api.spreadsheets.values.get({
  spreadsheetId: ssId,
  range: `${quoteTab(SCRATCH)}!A2:U2`,
});
const row = back.data.values?.[0] || [];
const byName = Object.fromEntries(HEADER.map((h, i) => [h, row[i] ?? ""]));
console.log("Wrote row (by column):");
for (const k of ["Company", "Email", "Status", "Platform", "Notes", "Website", "Niche", "Region", "Source", "Date added"]) {
  console.log(`  ${k.padEnd(12)} = ${JSON.stringify(byName[k])}`);
}
const okEmailClean = byName.Email === "info@scratch-example.test"; // prefix stripped? (appendRows keeps as-is)
console.log(`\nStatus blank: ${byName.Status === "" ? "OK" : "XX (" + byName.Status + ")"}`);
console.log(`Company placed: ${byName.Company === "Scratch Cafe" ? "OK" : "XX"}`);
console.log(`Niche placed:   ${byName.Niche.includes("Caf") ? "OK" : "XX"}`);

// delete the scratch tab
const meta1 = await api.spreadsheets.get({ spreadsheetId: ssId });
const sc = meta1.data.sheets.find((s) => s.properties.title === SCRATCH);
await api.spreadsheets.batchUpdate({
  spreadsheetId: ssId,
  requestBody: { requests: [{ deleteSheet: { sheetId: sc.properties.sheetId } }] },
});
console.log("\nScratch tab deleted. Verification complete.");
