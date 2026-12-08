// De-duplication against the Sheet (and within the current batch).
// We reject a candidate if its email already exists, OR if its domain
// (website or email) already exists, OR if its business name already exists —
// so we never add the same business twice via a second address.
import { normalize, cleanEmail, identifyingDomain } from "./sheets.mjs";

export class Deduper {
  constructor({ emails, domains, names }) {
    this.emails = emails; // Set of normalized emails
    this.domains = domains; // Set of bare domains
    this.names = names; // Set of normalized business names
  }

  // Returns { dup: boolean, reason }. Does NOT record the candidate; call
  // record() after a candidate is accepted so later batch items dedupe too.
  check({ email, website, company }) {
    const e = normalize(cleanEmail(email));
    if (e && this.emails.has(e)) return { dup: true, reason: `dup-email:${e}` };
    const dom = identifyingDomain({ website, email });
    if (dom && this.domains.has(dom)) return { dup: true, reason: `dup-domain:${dom}` };
    const n = normalize(company);
    if (n && this.names.has(n)) return { dup: true, reason: `dup-name:${n}` };
    return { dup: false, reason: "new" };
  }

  record({ email, website, company }) {
    const e = normalize(cleanEmail(email));
    if (e) this.emails.add(e);
    const dom = identifyingDomain({ website, email });
    if (dom) this.domains.add(dom);
    const n = normalize(company);
    if (n) this.names.add(n);
  }
}

// Build a Deduper from the live Sheet contents.
export async function loadDeduper() {
  const { loadExistingIndex } = await import("./sheets.mjs");
  const index = await loadExistingIndex();
  return new Deduper(index);
}
