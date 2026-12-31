"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { one, run } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { campaignMembers } from "@/lib/campaign-members";
import { NO_RECIPIENTS_ERROR, campaignStatus, ineligibleReason, isConsent, parseConsent } from "@/lib/campaigns";
import { websiteDomain } from "@/lib/crm-options";
import { spreadsheetObjects } from "@/lib/spreadsheet";
import { sendMail } from "@/lib/mail";
import { canWrite } from "@/lib/permissions";
import { hashPassword, verifyPassword } from "@/lib/password";
import { audit, nid, nowIso } from "@/lib/records";
import type { ActionState } from "@/lib/types";
import { fieldError, isEmail, text } from "@/lib/validate";

function mapped(record: Record<string, string>, map: Record<string, string>, key: string) {
  const header = map[key];
  return header ? (record[header] ?? "").trim() : "";
}

export async function importRecords(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const kind = text(formData.get("kind"));
  if (kind === "accounts" && !canWrite(user.role, "accounts")) return { error: "You do not have access to import accounts." };
  if (kind === "contacts" && !canWrite(user.role, "contacts")) return { error: "You do not have access to import contacts." };
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV or Excel file." };
  let parsed;
  try {
    parsed = await spreadsheetObjects(file);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The file could not be read." };
  }
  if (!parsed.records.length) return { error: "The file has no data rows." };
  const map = Object.fromEntries(
    ["name", "firstName", "lastName", "company", "email", "phone", "title", "industry", "website", "country", "region", "type", "linkedin", "source", "ownerEmail", "revenue", "address", "stage", "consent"].map((key) => [
      key,
      text(formData.get(`map_${key}`)),
    ]),
  );
  let created = 0;
  let skipped = 0;
  const now = nowIso();
  if (kind === "accounts") {
    for (const record of parsed.records) {
      const name = mapped(record, map, "name") || mapped(record, map, "company");
      if (!name) {
        skipped += 1;
        continue;
      }
      const website = mapped(record, map, "website");
      const domain = websiteDomain(website);
      const dup = domain
        ? await one(`select id from accounts where tenant_id = ? and (website_domain = ? or lower(name) = lower(?))`, user.tenantId, domain, name)
        : await one(`select id from accounts where tenant_id = ? and lower(name) = lower(?)`, user.tenantId, name);
      if (dup) {
        skipped += 1;
        continue;
      }
      await run(
        `insert into accounts (id, tenant_id, name, type, industry, website, linkedin_url, annual_revenue, region, country, address, owner_id, status, health, account_status, website_domain, created_by, created_at, updated_at, version)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', 'Watch', 'New', ?, ?, ?, ?, 1)`,
        nid("acc"),
        user.tenantId,
        name,
        mapped(record, map, "type") || "Prospect",
        mapped(record, map, "industry") || null,
        website || null,
        mapped(record, map, "linkedin") || null,
        mapped(record, map, "revenue") ? Number(mapped(record, map, "revenue")) : null,
        mapped(record, map, "region") || null,
        mapped(record, map, "country") || null,
        mapped(record, map, "address") || null,
        user.id,
        domain || null,
        user.id,
        now,
        now,
      );
      created += 1;
    }
  } else {
    for (const record of parsed.records) {
      const firstName = mapped(record, map, "firstName");
      const lastName = mapped(record, map, "lastName");
      const name = mapped(record, map, "name") || [firstName, lastName].filter(Boolean).join(" ");
      const email = mapped(record, map, "email").toLowerCase();
      const phone = mapped(record, map, "phone");
      if (!name || (!email && !phone)) {
        skipped += 1;
        continue;
      }
      if (email && !isEmail(email)) {
        skipped += 1;
        continue;
      }
      if (email) {
        const dup = await one(`select id from contacts where tenant_id = ? and lower(email) = lower(?)`, user.tenantId, email);
        if (dup) {
          skipped += 1;
          continue;
        }
      }
      const company = mapped(record, map, "company");
      let accountId: string | null = null;
      if (company) {
        const account = await one<{ id: string }>(`select id from accounts where tenant_id = ? and lower(name) = lower(?)`, user.tenantId, company);
        accountId = account?.id ?? null;
        if (!accountId) {
          accountId = nid("acc");
          await run(
            `insert into accounts (id, tenant_id, name, type, owner_id, status, health, account_status, created_by, created_at, updated_at, version)
             values (?, ?, ?, 'Prospect', ?, 'Active', 'Watch', 'New', ?, ?, ?, 1)`,
            accountId,
            user.tenantId,
            company,
            user.id,
            user.id,
            now,
            now,
          );
        }
      }
      await run(
        `insert into contacts (id, tenant_id, account_id, name, first_name, last_name, title, email, phone, linkedin_url, source, stage, website, industry, country, owner_id, consent, created_at, updated_at, version)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        nid("con"),
        user.tenantId,
        accountId,
        name,
        firstName || null,
        lastName || null,
        mapped(record, map, "title") || null,
        email || null,
        phone || null,
        mapped(record, map, "linkedin") || null,
        mapped(record, map, "source") || "Import",
        mapped(record, map, "stage") || "New",
        mapped(record, map, "website") || null,
        mapped(record, map, "industry") || null,
        mapped(record, map, "country") || null,
        (mapped(record, map, "ownerEmail")
          ? (await one<{ id: string }>(`select id from users where tenant_id = ? and lower(email) = lower(?)`, user.tenantId, mapped(record, map, "ownerEmail")))?.id
          : null) || user.id,
        parseConsent(mapped(record, map, "consent")),
        now,
        now,
      );
      created += 1;
    }
  }
  await audit({
    tenantId: user.tenantId,
    actorId: user.id,
    action: "import",
    recordType: kind,
    recordId: user.tenantId,
    summary: `Imported ${created} ${kind}; skipped ${skipped} duplicates or incomplete rows.`,
  });
  redirect(`/${kind}?notice=${encodeURIComponent(`Imported ${created}. Skipped ${skipped}.`)}`);
}

export async function previewImportHeaders(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose a CSV or Excel file." };
  try {
    const parsed = await spreadsheetObjects(file);
    return { headers: parsed.headers };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The file could not be read." };
  }
}

export async function bulkUpdate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const kind = text(formData.get("kind"));
  const ids = formData.getAll("ids").map((value) => text(value)).filter(Boolean);
  const ownerId = text(formData.get("ownerId"));
  const listName = text(formData.get("listName"));
  const campaignId = text(formData.get("campaignId"));
  const consent = kind === "contacts" ? text(formData.get("consent")) : "";
  if (!ids.length) return { error: "Select at least one record." };
  if (kind !== "accounts" && kind !== "contacts") return { error: "These records cannot be updated in bulk." };
  if (kind === "accounts" && !canWrite(user.role, "accounts")) return { error: "You cannot update these accounts." };
  if (kind === "contacts" && !canWrite(user.role, "contacts")) return { error: "You cannot update these contacts." };
  if (consent && !isConsent(consent)) return { error: "Choose a valid consent value." };
  if (campaignId && kind === "contacts") {
    if (!canWrite(user.role, "campaigns")) return { error: "You do not have access to edit campaigns." };
    const campaign = await one(`select id from campaigns where id = ? and tenant_id = ?`, campaignId, user.tenantId);
    if (!campaign) return { error: "Choose a campaign in this workspace." };
  }
  const notes: string[] = [];
  if (ownerId) {
    const owner = await one(`select id from users where id = ? and tenant_id = ? and status = 'active'`, ownerId, user.tenantId);
    if (!owner) return { error: "Choose an owner in this workspace." };
    const table = kind === "accounts" ? "accounts" : "contacts";
    for (const id of ids) {
      await run(`update ${table} set owner_id = ?, updated_at = ? where id = ? and tenant_id = ?`, ownerId, nowIso(), id, user.tenantId);
    }
  }
  if (listName) {
    let list = await one<{ id: string }>(`select id from crm_lists where tenant_id = ? and lower(name) = lower(?)`, user.tenantId, listName);
    if (!list) {
      const id = nid("lst");
      await run(`insert into crm_lists (id, tenant_id, name, created_by, created_at) values (?, ?, ?, ?, ?)`, id, user.tenantId, listName, user.id, nowIso());
      list = { id };
    }
    for (const id of ids) {
      await run(
        `insert into crm_list_members (list_id, record_type, record_id) values (?, ?, ?) on conflict do nothing`,
        list.id,
        kind === "accounts" ? "account" : "contact",
        id,
      );
    }
  }
  if (consent) {
    let changedCount = 0;
    for (const id of ids) {
      // Opt-outs and do-not-contact choices can only be reversed on the individual contact.
      const guard = consent === "opted_in" || consent === "unknown" ? ` and consent not in ('opted_out', 'dnc')` : "";
      const result = await run(
        `update contacts set consent = ?, updated_at = ?, version = version + 1 where id = ? and tenant_id = ?${guard}`,
        consent,
        nowIso(),
        id,
        user.tenantId,
      );
      changedCount += Number(result.changes);
    }
    await audit({ tenantId: user.tenantId, actorId: user.id, action: "update", recordType: "contact", recordId: user.tenantId, summary: `Set consent to ${consent} for ${changedCount} contact(s).` });
    notes.push(`Consent updated for ${changedCount}.`);
    if (changedCount < ids.length) notes.push(`${ids.length - changedCount} opted-out or do-not-contact record(s) were left unchanged.`);
  }
  if (campaignId && kind === "contacts") {
    let added = 0;
    let suppressed = 0;
    for (const id of ids) {
      const existing = await one(`select id from campaign_members where campaign_id = ? and contact_id = ?`, campaignId, id);
      if (existing) continue;
      const contact = await one<{ email: string | null; consent: string }>(`select email, consent from contacts where id = ? and tenant_id = ?`, id, user.tenantId);
      if (!contact) continue;
      const blocked = Boolean(ineligibleReason(contact));
      await run(
        `insert into campaign_members (id, campaign_id, contact_id, status, stage) values (?, ?, ?, ?, 'New')`,
        nid("cm"),
        campaignId,
        id,
        blocked ? "Suppressed" : "Ready",
      );
      added += 1;
      if (blocked) suppressed += 1;
    }
    notes.push(`Added ${added} to the campaign${suppressed ? ` (${suppressed} suppressed)` : ""}.`);
  }
  if (consent || campaignId) revalidatePath("/campaigns", "layout");
  redirect(`/${kind}?notice=${encodeURIComponent([`Updated ${ids.length} record(s).`, ...notes].join(" "))}`);
}

export async function sendCampaign(formData: FormData) {
  const user = await getCurrentUser();
  if (!canWrite(user.role, "campaigns")) redirect("/campaigns");
  const id = text(formData.get("id"));
  const campaign = await one<{ id: string; name: string; status: string; templateSubject: string | null; templateBody: string | null; fromEmail: string | null }>(
    `select id, name, status, template_subject, template_body, from_email from campaigns where id = ? and tenant_id = ?`,
    id,
    user.tenantId,
  );
  if (!campaign) redirect("/campaigns?notice=Campaign not found");
  const members = (await campaignMembers(user.tenantId, id)).filter((member) => member.status === "Ready" && member.email);
  if (!members.length) redirect(`/campaigns/${id}?notice=${encodeURIComponent(NO_RECIPIENTS_ERROR)}`);
  if (campaignStatus(campaign.status, members.length) === "Draft") {
    redirect(`/campaigns/${id}?notice=${encodeURIComponent("Activate this campaign before sending it.")}`);
  }
  let sent = 0;
  for (const member of members) {
    const result = await sendMail({
      to: String(member.email).trim(),
      subject: campaign.templateSubject || campaign.name,
      text: (campaign.templateBody || `Hello ${member.name},\n\n${campaign.name}`).replaceAll("{{name}}", member.name),
    });
    if (result.ok) sent += 1;
  }
  if (!sent) redirect(`/campaigns/${id}?notice=${encodeURIComponent("No emails were sent. Check the SMTP settings and try again.")}`);
  await run(`update campaigns set sent_count = ?, status = 'Sent', updated_at = ? where id = ? and tenant_id = ?`, sent, nowIso(), id, user.tenantId);
  await audit({ tenantId: user.tenantId, actorId: user.id, action: "campaign_sent", recordType: "campaign", recordId: id, summary: `Sent campaign ${campaign.name} to ${sent} contact(s).` });
  revalidatePath("/campaigns");
  redirect(`/campaigns/${id}?notice=${encodeURIComponent(`Sent to ${sent} contact(s).`)}`);
}

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const name = text(formData.get("name"));
  const email = text(formData.get("email")).toLowerCase();
  const phone = text(formData.get("phone"));
  const title = text(formData.get("title"));
  const photoUrl = text(formData.get("photoUrl"));
  const fields: Record<string, string> = {};
  if (!name) fieldError(fields, "name", "Name is required.");
  if (!isEmail(email)) fieldError(fields, "email", "Enter a valid email address.");
  const taken = email
    ? await one(`select id from users where tenant_id = ? and lower(email) = ? and id <> ?`, user.tenantId, email, user.id)
    : undefined;
  if (taken) fieldError(fields, "email", "That email is already used in this workspace.");
  if (Object.keys(fields).length) return { fieldErrors: fields };
  await run(
    `update users set name = ?, email = ?, phone = ?, title = ?, photo_url = ?, notify_email = ?, notify_tasks = ? where id = ? and tenant_id = ?`,
    name,
    email,
    phone || null,
    title || null,
    photoUrl || null,
    formData.get("notifyEmail") === "yes" ? 1 : 0,
    formData.get("notifyTasks") === "yes" ? 1 : 0,
    user.id,
    user.tenantId,
  );
  await audit({ tenantId: user.tenantId, actorId: user.id, action: "profile", recordType: "user", recordId: user.id, summary: "Updated profile settings." });
  redirect("/settings?notice=Profile saved");
}

export async function changeOwnPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const current = text(formData.get("current"));
  const password = text(formData.get("password"));
  const confirm = text(formData.get("confirm"));
  const fields: Record<string, string> = {};
  if (password.length < 8) fieldError(fields, "password", "Use at least 8 characters.");
  if (password !== confirm) fieldError(fields, "confirm", "Passwords do not match.");
  const row = await one<{ passwordHash: string | null }>(`select password_hash from users where id = ?`, user.id);
  if (!verifyPassword(current, row?.passwordHash ?? null)) fieldError(fields, "current", "Current password is incorrect.");
  if (Object.keys(fields).length) return { fieldErrors: fields };
  await run(`update users set password_hash = ? where id = ?`, hashPassword(password), user.id);
  await audit({ tenantId: user.tenantId, actorId: user.id, action: "password_change", recordType: "user", recordId: user.id, summary: "Changed password from settings." });
  redirect("/settings?notice=Password updated");
}

export async function saveWebsiteEnquiry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = text(formData.get("slug"));
  const name = text(formData.get("name"));
  const email = text(formData.get("email")).toLowerCase();
  const company = text(formData.get("company"));
  const message = text(formData.get("message"));
  const pageUrl = text(formData.get("pageUrl"));
  const tenant = await one<{ id: string }>(`select id from tenants where slug = ?`, slug);
  if (!tenant) return { error: "That workspace was not found." };
  const fields: Record<string, string> = {};
  if (!name) fieldError(fields, "name", "Name is required.");
  if (!isEmail(email)) fieldError(fields, "email", "Enter a valid email address.");
  if (Object.keys(fields).length) return { fieldErrors: fields };
  const now = nowIso();
  await run(
    `insert into website_enquiries (id, tenant_id, name, email, company, message, page_url, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)`,
    nid("enq"),
    tenant.id,
    name,
    email,
    company || null,
    message || null,
    pageUrl || null,
    now,
  );
  const owner = await one<{ id: string }>(`select id from users where tenant_id = ? and role in ('super_admin','admin','manager') and status = 'active' order by created_at limit 1`, tenant.id);
  await run(
    `insert into leads (id, tenant_id, name, first_name, company, email, source, status, owner_id, score, notes, created_at, updated_at, version)
     values (?, ?, ?, ?, ?, ?, 'Website', 'New', ?, 40, ?, ?, ?, 1)`,
    nid("ld"),
    tenant.id,
    name,
    name,
    company || null,
    email,
    owner?.id ?? null,
    message || `Website enquiry from ${pageUrl || "the website"}.`,
    now,
    now,
  );
  return { warning: "Thanks. We received your enquiry." };
}

