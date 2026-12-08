import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSyntax, isJunkDomain } from "../lib/validate.mjs";
import { cleanEmail, emailDomain, websiteDomain } from "../lib/sheets.mjs";
import { Deduper } from "../lib/dedupe.mjs";

test("validateSyntax accepts normal addresses", () => {
  for (const e of ["info@shop.com", "hello@my-cafe.co", "owner.name@studio.io", "a@b.dev"]) {
    assert.equal(validateSyntax(e), true, e);
  }
});

test("validateSyntax rejects malformed addresses", () => {
  for (const e of ["", "noat.com", "two@@x.com", "space @x.com", "x@nodot", "x@y.", "@x.com"]) {
    assert.equal(validateSyntax(e), false, e);
  }
});

test("validateSyntax tolerates a leading list number", () => {
  assert.equal(validateSyntax("1. info@shop.com"), true);
  assert.equal(cleanEmail("23) hello@x.io"), "hello@x.io");
});

test("isJunkDomain blocks placeholders", () => {
  for (const d of ["example.com", "test.com", "yourdomain.com", "localhost", "nodot", "example.io"]) {
    assert.equal(isJunkDomain(d), true, d);
  }
});

test("isJunkDomain allows real domains", () => {
  for (const d of ["shop.com", "my-cafe.co", "studio.io", "gmail.com"]) {
    assert.equal(isJunkDomain(d), false, d);
  }
});

test("domain extractors", () => {
  assert.equal(emailDomain("1. Info@Shop.COM"), "shop.com");
  assert.equal(websiteDomain("https://www.My-Cafe.co/contact"), "my-cafe.co");
  assert.equal(websiteDomain("(none)"), "");
});

test("Deduper catches email, domain, and name dups", () => {
  const d = new Deduper({
    emails: new Set(["info@shop.com"]),
    domains: new Set(["shop.com"]),
    names: new Set(["acme books"]),
  });
  assert.equal(d.check({ email: "info@shop.com", website: "", company: "X" }).dup, true);
  assert.equal(d.check({ email: "sales@shop.com", website: "https://shop.com", company: "X" }).dup, true);
  assert.equal(d.check({ email: "hi@other.com", website: "", company: "Acme Books" }).dup, true);
  assert.equal(d.check({ email: "hi@new.com", website: "https://new.com", company: "New Co" }).dup, false);
});

test("Deduper does NOT treat shared webmail domains as a dup key", () => {
  // gmail.com already present (from some other lead), but a new gmail-using
  // business with a distinct name/site must NOT be falsely rejected.
  const d = new Deduper({
    emails: new Set(["someoneelse@gmail.com"]),
    domains: new Set(["gmail.com"]), // simulates a stale generic-domain entry
    names: new Set(),
  });
  const c = { email: "eventsatstories@gmail.com", website: "https://storiesla.com", company: "Stories Books" };
  assert.equal(d.check(c).dup, false);
  // but an exact duplicate email is still caught
  assert.equal(d.check({ email: "someoneelse@gmail.com", website: "", company: "X" }).dup, true);
});

test("Deduper.record blocks within-batch dups", () => {
  const d = new Deduper({ emails: new Set(), domains: new Set(), names: new Set() });
  const c = { email: "hi@new.com", website: "https://new.com", company: "New Co" };
  assert.equal(d.check(c).dup, false);
  d.record(c);
  assert.equal(d.check({ email: "hi@new.com", website: "", company: "Z" }).dup, true);
  assert.equal(d.check({ email: "z@new.com", website: "https://new.com", company: "Z" }).dup, true);
});
