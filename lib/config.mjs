// Zero-dependency .env loader + config accessor (mirrors the outreach engine).
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile() {
  const envPath = join(ROOT, ".env");
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile();

export function env(key, fallback = undefined) {
  const v = process.env[key];
  return v === undefined || v === "" ? fallback : v;
}

export function requireEnv(key) {
  const v = env(key);
  if (v === undefined || String(v).startsWith("__")) {
    throw new Error(
      `Missing required env var ${key}. Copy .env.example to .env and fill it in.`
    );
  }
  return v;
}

function boolEnv(key, dflt) {
  return String(env(key, String(dflt))).toLowerCase() === "true";
}

// Tolerate pasted full URLs: extract the ID from a Sheets URL, or strip any
// trailing ?query / #fragment from a bare ID.
function extractId(raw) {
  const v = String(raw).trim();
  const m = v.match(/\/(?:d|folders)\/([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  return v.split(/[?#]/)[0];
}

export const config = {
  get sheetId() {
    return extractId(requireEnv("SHEET_ID"));
  },
  get sheetTab() {
    return env("SHEET_TAB", "Leads");
  },
  get harvestLogTab() {
    return env("HARVEST_LOG_TAB", "Harvest Log");
  },
  // Absolute path => use as-is; relative => resolve from project root.
  get credentialsPath() {
    const p = env("GOOGLE_APPLICATION_CREDENTIALS", "./secrets/service-account.json");
    return isAbsolute(p) ? p : resolve(ROOT, p);
  },
  get dailyHarvest() {
    const n = parseInt(env("DAILY_HARVEST", "50"), 10);
    if (Number.isNaN(n) || n < 1) return 50;
    return n;
  },
  get smtpProbe() {
    return boolEnv("SMTP_PROBE", false);
  },
  get usePlacesApi() {
    return boolEnv("USE_PLACES_API", false);
  },
};
