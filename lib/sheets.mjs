// Google Sheets access for the harvester. Reuses the same service account and
// Sheet as the outreach engine. Matches columns by header NAME (never by fixed
// index), reads existing emails/domains/names for dedupe, and APPENDS new rows.
import { sheets as sheetsApi, auth as googleAuth } from "@googleapis/sheets";
import { existsSync } from "node:fs";
import { config } from "./config.mjs";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

// Logical field -> accepted header names (case-insensitive, trimmed).
const FIELD_ALIASES = {
  company: ["company", "business", "store", "name", "business name", "store name"],
  website: ["website", "site", "url", "web", "domain"],
  email: ["email", "e-mail", "email address", "contact email"],
  status: ["status", "stage", "state"],
  platform: ["platform"],
  notes: ["notes", "note", "comments", "remarks"],
  niche: ["niche"],
  region: ["region"],
  source: ["source"],
  dateAdded: ["date added", "date_added", "dateadded"],
};

let _client = null;
async function getClient() {
  if (_client) return _client;
  const keyFile = config.credentialsPath;
  if (!existsSync(keyFile)) {
    throw new Error(
      `Service-account key not found at ${keyFile}.\n` +
        `Set GOOGLE_APPLICATION_CREDENTIALS in .env to the existing key path.`
    );
  }
  const auth = new googleAuth.GoogleAuth({ keyFile, scopes: SCOPES });
  _client = sheetsApi({ version: "v4", auth });
  return _client;
}

export function normalize(s) {
  return String(s ?? "").trim().toLowerCase();
}

// Build map: logical field -> 0-based column index, from the header row.
export function mapHeaders(headerRow) {
  const map = {};
  headerRow.forEach((cell, idx) => {
    const h = normalize(cell);
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      if (map[field] === undefined && aliases.includes(h)) map[field] = idx;
    }
  });
  return map;
}

export function colToA1(idx0) {
  let n = idx0 + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// A1 ranges need the sheet name quoted when it contains spaces/punctuation.
export function quoteTab(tab) {
  return `'${String(tab).replace(/'/g, "''")}'`;
}

// Free webmail / ISP domains — shared by countless unrelated businesses, so we
// must NOT use them as a dedupe key (otherwise every new gmail-using business
// would falsely collide with an existing one).
export const GENERIC_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "ymail.com", "hotmail.com", "outlook.com", "live.com",
  "msn.com", "aol.com", "icloud.com", "me.com", "mac.com", "protonmail.com",
  "proton.me", "comcast.net", "att.net", "sbcglobal.net", "verizon.net",
  "bellsouth.net", "cox.net", "earthlink.net", "sympatico.ca", "aim.com",
  "san.rr.com", "rr.com",
]);

export function isGenericDomain(domain) {
  return GENERIC_DOMAINS.has(String(domain || "").toLowerCase());
}

export function cleanEmail(raw) {
  return String(raw || "").replace(/^\s*\d+[.)]\s*/, "").trim();
}

// The identifying domain for dedupe: the website domain, else the email domain
// — but never a shared webmail domain. Returns "" when none is identifying.
export function identifyingDomain({ website, email }) {
  const wd = websiteDomain(website);
  if (wd && !isGenericDomain(wd)) return wd;
  const ed = emailDomain(email);
  if (ed && !isGenericDomain(ed)) return ed;
  return "";
}

// Extract a bare lowercased domain from an email address.
export function emailDomain(email) {
  const m = cleanEmail(email).match(/@([^@\s]+)$/);
  return m ? m[1].toLowerCase().replace(/[.,;]+$/, "") : "";
}

// Extract a bare lowercased registrable-ish domain from a website URL.
export function websiteDomain(url) {
  const v = String(url || "").trim().toLowerCase();
  if (!v || v === "(none)") return "";
  const m = v.match(/^(?:https?:\/\/)?(?:www\.)?([^/\s?#]+)/);
  return m ? m[1].replace(/[.,;]+$/, "") : "";
}

// Read the header row (row 1) and the logical column map.
export async function readHeader() {
  const sheets = await getClient();
  const tab = config.sheetTab;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.sheetId,
    range: `${quoteTab(tab)}!1:1`,
  });
  const header = res.data.values?.[0] || [];
  return { header, headerMap: mapHeaders(header), tab };
}

// Read all data rows. Returns { header, headerMap, rows, tab } where each row is
// the raw array. Used for dedupe.
export async function readAll() {
  const sheets = await getClient();
  const tab = config.sheetTab;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.sheetId,
    range: quoteTab(tab),
  });
  const values = res.data.values || [];
  const header = values[0] || [];
  const headerMap = mapHeaders(header);
  return { header, headerMap, rows: values.slice(1), tab };
}

// Load the dedupe index from the Sheet: sets of existing emails, website
// domains, email domains, and normalized business names.
export async function loadExistingIndex() {
  const { headerMap, rows } = await readAll();
  const emails = new Set();
  const domains = new Set();
  const names = new Set();
  const get = (raw, f) => (headerMap[f] === undefined ? "" : raw[headerMap[f]] ?? "");
  for (const raw of rows) {
    const email = cleanEmail(get(raw, "email"));
    if (email) {
      emails.add(normalize(email));
      const ed = emailDomain(email);
      if (ed && !isGenericDomain(ed)) domains.add(ed);
    }
    const wd = websiteDomain(get(raw, "website"));
    if (wd && !isGenericDomain(wd)) domains.add(wd);
    const name = normalize(get(raw, "company"));
    if (name) names.add(name);
  }
  return { emails, domains, names };
}

// Append rows. Each candidate is an object with logical fields:
//   { company, email, website, platform, notes, niche, region, source, dateAdded }
// Values are placed into columns by header name; Status is left blank.
export async function appendRows(candidates) {
  if (!candidates.length) return { appended: 0 };
  const sheets = await getClient();
  const { header, headerMap, tab } = await readHeader();
  const width = header.length;
  const values = candidates.map((c) => {
    const row = new Array(width).fill("");
    for (const field of Object.keys(FIELD_ALIASES)) {
      const col = headerMap[field];
      if (col === undefined) continue;
      if (field === "status") continue; // leave blank => Pending
      let v = c[field];
      if (v === undefined || v === null) continue;
      if (field === "email") v = cleanEmail(v); // never write "1." prefixes
      row[col] = String(v);
    }
    return row;
  });
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.sheetId,
    range: `${quoteTab(tab)}!A1`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values },
  });
  return { appended: values.length };
}

// Append a row to the Harvest Log tab (created by setup-sheet). Best-effort.
export async function appendLog(rowArray) {
  const sheets = await getClient();
  const tab = config.harvestLogTab;
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.sheetId,
    range: `${quoteTab(tab)}!A1`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [rowArray] },
  });
}

export { getClient };
