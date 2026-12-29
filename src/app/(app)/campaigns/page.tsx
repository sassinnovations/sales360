import Link from "next/link";
import { redirect } from "next/navigation";
import { CampaignForm } from "@/components/campaign-form";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader } from "@/components/ui";
import { saveEmailTemplate } from "@/lib/actions/commercial";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canWrite } from "@/lib/permissions";
import { listCampaigns, listContacts, listCrmLists, listEmailTemplates, usersForPicker } from "@/lib/queries";
import { q } from "@/lib/search";

export const instant = false;

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "campaigns")) redirect("/dashboard?notice=You do not have access to that area");
  const sp = await searchParams;
  const rows = await listCampaigns(user);
  const writable = canWrite(user.role, "campaigns");
  const [contacts, templates, lists, owners] = writable
    ? await Promise.all([
        listContacts(user, { limit: 300 }),
        listEmailTemplates(user.tenantId),
        listCrmLists(user.tenantId),
        usersForPicker(user.tenantId),
      ])
    : [[], [], [], []];
  return (
    <div className="stack">
      <PageHeader eyebrow="Business development" title="Campaigns" />
      <Notice text={q(sp.notice)} />
      {writable ? (
        <EntityForm
          action={saveEmailTemplate}
          submitLabel="Save email template"
          fields={[
            { name: "name", label: "Template name", required: true },
            { name: "subject", label: "Subject", required: true },
            { name: "body", label: "Body. Use {{name}} for the contact name.", type: "textarea", required: true, wide: true },
          ]}
        />
      ) : null}
      {writable ? (
        <CampaignForm
          contacts={contacts.map((row) => {
            const contact = row as Record<string, string | null>;
            return {
              id: String(contact.id),
              name: String(contact.name),
              email: contact.email,
              consent: String(contact.consent ?? "unknown"),
              stage: contact.stage,
              ownerId: contact.ownerId,
              ownerName: contact.ownerName,
            };
          })}
          templates={templates}
          lists={lists}
          owners={owners}
          fromName={user.name}
          fromEmail={user.email}
        />
      ) : null}
      <div className="table-wrap">
        <table>
          <thead><tr>{["Campaign / Email name", "Status", "From user", "From email", "Contact list", "Start", "End", "Recipients"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={8}>No campaigns yet.</td></tr> : rows.map((row) => {
              const item = row as Record<string, string | number | null>;
              return (
                <tr key={String(item.id)}>
                  <td><Link href={`/campaigns/${item.id}`}>{item.name}</Link></td>
                  <td>{item.status}</td>
                  <td>{item.fromName || item.ownerName || "—"}</td>
                  <td>{item.fromEmail || "—"}</td>
                  <td>{item.listName || "Selected contacts"}</td>
                  <td>{item.startDate ? String(item.startDate).slice(0, 10) : "—"}</td>
                  <td>{item.endDate ? String(item.endDate).slice(0, 10) : "—"}</td>
                  <td>{item.recipientCount ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
