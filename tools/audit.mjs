// Full audit: count harvested leads (rows with a Niche value), break down by
// niche/region/date, and report any duplicate emails OR identifying domains.
import { readAll, cleanEmail, normalize, identifyingDomain } from "../lib/sheets.mjs";

const { headerMap, rows } = await readAll();
const g = (r, f) => (headerMap[f] === undefined ? "" : r[headerMap[f]] ?? "");

const emailCounts = new Map();
const domainCounts = new Map();
let totalEmails = 0;
const harvested = [];
const byNiche = new Map();
const byDate = new Map();

for (const r of rows) {
  const email = normalize(cleanEmail(g(r, "email")));
  if (email) {
    totalEmails++;
    emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
    const dom = identifyingDomain({ website: g(r, "website"), email: g(r, "email") });
    if (dom) domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
  }
  const niche = g(r, "niche");
  if (niche) {
    harvested.push(r);
    byNiche.set(niche, (byNiche.get(niche) || 0) + 1);
    const d = g(r, "dateAdded") || "(no date)";
    byDate.set(d, (byDate.get(d) || 0) + 1);
  }
}

const dupEmails = [...emailCounts.entries()].filter(([, c]) => c > 1);
const dupDomains = [...domainCounts.entries()].filter(([, c]) => c > 1);

console.log(`Total rows: ${rows.length}`);
console.log(`Non-empty emails: ${totalEmails} | unique: ${emailCounts.size}`);
console.log(`Harvested leads (have a Niche): ${harvested.length}`);
console.log(`\nBy niche:`);
for (const [n, c] of byNiche) console.log(`  ${c}  ${n}`);
console.log(`\nBy date added:`);
for (const [d, c] of [...byDate].sort()) console.log(`  ${c}  ${d}`);
console.log(`\nDuplicate emails: ${dupEmails.length}`);
dupEmails.forEach(([e, c]) => console.log(`  REPEAT x${c}: ${e}`));
console.log(`Duplicate identifying-domains (own-domain businesses): ${dupDomains.length}`);
dupDomains.forEach(([d, c]) => console.log(`  REPEAT x${c}: ${d}`));
