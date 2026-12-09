import assert from "node:assert/strict";
import test from "node:test";
import { LEAD_STATUSES, demoLoginBlocked, leadOwnerFor, normalizeLeadStatus, tenantLookupSql } from "./access-policy.ts";
import { canAccess, canWrite } from "./permissions.ts";

test("lead status allows the statuses used by the screen and rejects anything else", () => {
  assert.deepEqual(normalizeLeadStatus(undefined), { ok: true });
  assert.deepEqual(normalizeLeadStatus("all"), { ok: true });
  for (const status of LEAD_STATUSES) assert.deepEqual(normalizeLeadStatus(status), { ok: true, status });
  assert.deepEqual(normalizeLeadStatus("Dropped"), { ok: false });
  assert.deepEqual(normalizeLeadStatus("New' or 1=1"), { ok: false });
});

test("a BDM cannot assign a lead to someone else", () => {
  assert.equal(leadOwnerFor("bdm", "usr_other", "usr_bdm"), "usr_bdm");
  assert.equal(leadOwnerFor("manager", "usr_other", "usr_manager"), "usr_other");
  assert.equal(leadOwnerFor("owner", "", "usr_owner"), "usr_owner");
  assert.equal(leadOwnerFor("admin", "usr_other", "usr_admin"), "usr_other");
  assert.equal(leadOwnerFor("auditor", "usr_other", "usr_auditor"), "usr_other");
});

test("cross-tenant checks use a fixed query for each table", () => {
  const leads = tenantLookupSql("leads");
  assert.equal(leads, "select tenant_id from leads where id = ?");
  assert.equal(tenantLookupSql("accounts")?.includes("from accounts where id = ?"), true);
  assert.equal(tenantLookupSql("leads; drop table users"), undefined);
  assert.equal(tenantLookupSql("users"), undefined);
});

test("lead access stays limited to owner, admin, manager, bdm, and auditor", () => {
  for (const role of ["owner", "admin", "manager", "bdm", "auditor"] as const) {
    assert.equal(canAccess(role, "leads"), true);
  }
  for (const role of ["recruiter", "delivery", "finance"] as const) {
    assert.equal(canAccess(role, "leads"), false);
    assert.equal(canWrite(role, "leads"), false);
  }
  assert.equal(canWrite("bdm", "leads"), true);
  assert.equal(canWrite("auditor", "leads"), false);
  assert.equal(canWrite("manager", "leads"), true);
  assert.equal(canWrite("bdm", "renewals"), true);
  assert.equal(canWrite("delivery", "renewals"), true);
  assert.equal(canWrite("finance", "renewals"), true);
  assert.equal(canWrite("auditor", "renewals"), false);
});

test("seeded Northstar demo accounts cannot sign in when NODE_ENV is production", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  assert.equal(demoLoginBlocked("leah.okonkwo@northstar.example"), true);
  assert.equal(demoLoginBlocked("info@sassinnovations.com"), false);
  process.env.NODE_ENV = "development";
  assert.equal(demoLoginBlocked("leah.okonkwo@northstar.example"), false);
  process.env.NODE_ENV = previous;
});
