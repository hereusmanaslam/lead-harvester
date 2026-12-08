// Email validation: syntax + deliverable domain (MX) + junk-domain filter.
//
// MX strategy: try Node's native dns.resolveMx first (fast, works on the real
// machine). If the local resolver is unavailable (port-53 blocked in some
// sandboxes/CI), fall back to DNS-over-HTTPS via Cloudflare (1.1.1.1 by IP, so
// it works even when hostname resolution is degraded). Genuine "no MX" answers
// are NOT faked around — only infrastructure failures trigger the fallback.
import { resolveMx } from "node:dns/promises";
import { cleanEmail, emailDomain } from "./sheets.mjs";

// RFC-ish: one @, no spaces, a dotted TLD of 2+ letters.
const EMAIL_RE = /^[^\s@"']+@[^\s@.]+(?:\.[^\s@.]+)*\.[A-Za-z]{2,}$/;

// Obvious placeholder / non-deliverable domains.
const JUNK_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "example.edu",
  "test.com", "test.org", "test.net", "test",
  "domain.com", "yourdomain.com", "yourcompany.com", "company.com",
  "email.com", "youremail.com", "mail.com", "website.com", "yoursite.com",
  "localhost", "localhost.localdomain", "invalid", "none.com", "sentry.io",
  "wixpress.com", "sentry-next.wixpress.com",
  // Site-builder / platform placeholder domains (not real business mailboxes).
  "webador.com", "webador.net",
  // Flagged in outreach review: name collides with a book search term but the
  // domain is an unrelated business (Reading Rock = hardscape manufacturer).
  "readingrock.com",
]);

// Error codes that mean "resolver unreachable", not "no such record".
const RESOLVER_ERRORS = new Set([
  "ECONNREFUSED", "ETIMEOUT", "ETIMEDOUT", "ECONNRESET",
  "EREFUSED", "ESERVFAIL", "EBADRESP", "ENOTINITIALIZED",
]);

export function validateSyntax(email) {
  return EMAIL_RE.test(cleanEmail(email));
}

export function isJunkDomain(domain) {
  const d = String(domain || "").toLowerCase().trim();
  if (!d || !d.includes(".")) return true;
  if (JUNK_DOMAINS.has(d)) return true;
  // block bare placeholders like "example.anything"
  if (/^(example|test|sample|placeholder|yourdomain|yourcompany)\./.test(d)) return true;
  return false;
}

async function mxViaDoH(domain) {
  // Use Cloudflare's resolver by IP so this works even when DNS for hostnames
  // is degraded. type=15 is MX.
  const url = `https://1.1.1.1/dns-query?name=${encodeURIComponent(domain)}&type=MX`;
  const res = await fetch(url, { headers: { accept: "application/dns-json" } });
  if (!res.ok) throw new Error(`DoH HTTP ${res.status}`);
  const j = await res.json();
  if (j.Status !== 0) return []; // NXDOMAIN / SERVFAIL / etc.
  return (j.Answer || [])
    .filter((a) => a.type === 15)
    .map((a) => String(a.data).replace(/^\d+\s+/, "").replace(/\.$/, ""));
}

// Return the list of MX hostnames for a domain (possibly empty). Throws only on
// unexpected non-network errors.
export async function resolveMxHosts(domain) {
  try {
    const records = await resolveMx(domain);
    return records.map((r) => r.exchange);
  } catch (e) {
    if (RESOLVER_ERRORS.has(e.code) || e.code === undefined) {
      return await mxViaDoH(domain); // local resolver unavailable -> DoH
    }
    // ENOTFOUND / ENODATA => the domain genuinely has no MX records.
    return [];
  }
}

export async function hasMx(domain) {
  const hosts = await resolveMxHosts(domain);
  return hosts.length > 0;
}

// Validate one candidate email against syntax, junk filter, and MX.
// Returns { ok, reason }. Dedupe is handled separately (see dedupe.mjs).
export async function validateEmail(rawEmail) {
  const email = cleanEmail(rawEmail);
  if (!email) return { ok: false, reason: "empty" };
  if (!validateSyntax(email)) return { ok: false, reason: "bad-syntax" };
  const domain = emailDomain(email);
  if (isJunkDomain(domain)) return { ok: false, reason: `junk-domain:${domain}` };
  let mxOk;
  try {
    mxOk = await hasMx(domain);
  } catch (e) {
    return { ok: false, reason: `mx-lookup-error:${e.message}` };
  }
  if (!mxOk) return { ok: false, reason: `no-mx:${domain}` };
  return { ok: true, reason: "valid" };
}
