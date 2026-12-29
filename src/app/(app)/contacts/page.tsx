import Link from "next/link";
import { redirect } from "next/navigation";
import { BulkActions } from "@/components/bulk-actions";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { saveContact } from "@/lib/actions/crm";
import { getCurrentUser } from "@/lib/auth";
import { CONTACT_STAGES } from "@/lib/crm-options";
import { canAccess, canWrite } from "@/lib/permissions";
import { accountsFor, listCampaigns, listContacts, settingList, usersForPicker } from "@/lib/queries";
import { q } from "@/lib/search";

export const instant = false;

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "contacts")) redirect("/dashboard?notice=You do not have access to that area");
  const sp = await searchParams;
  const rows = await listContacts(user, { q: q(sp.q), ownerId: q(sp.ownerId), stage: q(sp.stage) });
  const writable = canWrite(user.role, "contacts");
  const owners = await usersForPicker(user.tenantId);
  const sources = await settingList(user.tenantId, "lead_sources", []);
  const campaigns = writable && canAccess(user.role, "campaigns")
    ? (await listCampaigns(user)).map((row) => ({ id: String((row as { id: string }).id), name: String((row as { name: string }).name) }))
    : [];
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Sales CRM"
        title="Contacts"
        action={
          writable ? (
            <span className="page-actions">
              <Link className="btn-ghost" href="/contacts/import">Upload contact list</Link>
              <Link className="btn-primary" href="/contacts?new=1">New contact</Link>
            </span>
          ) : null
        }
      />
      <Notice text={q(sp.notice)} />
      <form className="toolbar" action="/contacts">
        <input name="q" placeholder="Search people" defaultValue={q(sp.q)} aria-label="Search contacts" />
        <select name="ownerId" defaultValue={q(sp.ownerId)} aria-label="Owner">
          <option value="">All owners</option>
          {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
        <select name="stage" defaultValue={q(sp.stage)} aria-label="Stage">
          <option value="">All stages</option>
          {CONTACT_STAGES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button className="btn-primary">Filter</button>
      </form>
      {q(sp.new) === "1" && writable ? (
        <EntityForm
          action={saveContact}
          submitLabel="Create contact"
          fields={[
            { name: "firstName", label: "First name", required: true },
            { name: "lastName", label: "Last name", required: true },
            { name: "accountId", label: "Company / Account", type: "select", required: true, options: (await accountsFor(user)).map((account) => ({ value: account.id, label: account.name })) },
            { name: "title", label: "Designation" },
            { name: "department", label: "Department" },
            { name: "email", label: "Email", type: "email" },
            { name: "phone", label: "Phone" },
            { name: "linkedinUrl", label: "LinkedIn URL", wide: true },
            { name: "source", label: "Lead source", type: "select", options: sources.map((item) => ({ value: item, label: item })) },
            { name: "stage", label: "Stage", type: "select", defaultValue: "New", options: CONTACT_STAGES.map((item) => ({ value: item, label: item })) },
            { name: "website", label: "Website" },
            { name: "industry", label: "Industry" },
            { name: "country", label: "Country" },
            { name: "state", label: "State" },
            { name: "city", label: "City" },
            { name: "ownerId", label: "Owner", type: "select", defaultValue: user.id, options: owners.map((person) => ({ value: person.id, label: person.name })) },
            { name: "buyingRole", label: "Role in the buy" },
            { name: "consent", label: "Consent", type: "select", defaultValue: "unknown", options: [{ value: "unknown", label: "Unknown" }, { value: "opted_in", label: "Yes" }, { value: "opted_out", label: "No" }, { value: "dnc", label: "DNC(Do Not Contact)" }] },
            { name: "isPrimary", label: "Primary contact for this account", type: "checkbox" },
          ]}
        />
      ) : null}
      {writable ? <BulkActions kind="contacts" owners={owners} campaigns={campaigns} /> : null}
      <div className="table-wrap">
        <table>
          <thead><tr>{writable ? <th></th> : null}{["Name", "Company", "Designation", "Email", "Phone", "Stage", "LinkedIn", "Source", "Owner", "Consent", "Actions"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={writable ? 12 : 11}>
                  {q(sp.q) ? `No contacts match “${q(sp.q)}”.` : "No contacts yet."}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => {
              const contact = row as Record<string, string | null>;
              return (
                <tr key={String(contact.id)}>
                  {writable ? <td><input form="bulk-form" type="checkbox" name="ids" value={String(contact.id)} aria-label={`Select ${contact.name}`} /></td> : null}
                  <td><Link href={`/contacts/${contact.id}`}>{contact.name}</Link></td>
                  <td>{contact.accountName}</td>
                  <td>{contact.title}</td>
                  <td>{contact.email}</td>
                  <td>{contact.phone}</td>
                  <td>{contact.stage || "—"}</td>
                  <td>{contact.linkedinUrl || "—"}</td>
                  <td>{contact.source || "—"}</td>
                  <td>{contact.ownerName || "—"}</td>
                  <td><Pill value={String(contact.consent)} /></td>
                  <td>{writable ? <Link className="btn-ghost" href={`/contacts/${contact.id}?edit=1`}>Edit</Link> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
