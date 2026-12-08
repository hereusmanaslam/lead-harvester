// Audit: scan the leads tab for any repeated email (normalized). Read-only.
import { readAll, cleanEmail, normalize } from "../lib/sheets.mjs";

const { headerMap, rows } = await readAll();
const col = headerMap.email;
const counts = new Map();
let total = 0;
for (const r of rows) {
  const e = normalize(cleanEmail(r[col] || ""));
  if (!e) continue;
  total++;
  counts.set(e, (counts.get(e) || 0) + 1);
}
const dups = [...counts.entries()].filter(([, c]) => c > 1);
console.log("Total non-empty emails:", total);
console.log("Unique emails:        ", counts.size);
console.log("Duplicate emails:     ", dups.length);
if (dups.length) dups.forEach(([e, c]) => console.log(`  REPEAT x${c}: ${e}`));
else console.log("  -> No repeated emails. Clean.");

const today = [
  "info@skylightbooks.com", "orders@chevaliersbooks.com", "email@vromansbookstore.com",
  "info@larryedmunds.com", "info@smallworldbooks.com", "info@booksoup.com",
  "info@iliadbooks.com", "info@reparations.club", "sellbooks@lastbookstorela.com",
  "eventsatstories@gmail.com", "malikbooks@att.net",
];
console.log("\nToday's 11 harvested — present exactly once?");
for (const t of today) {
  const c = counts.get(t) || 0;
  console.log(`  ${c === 1 ? "OK " : "XX "} ${t} (${c})`);
}
