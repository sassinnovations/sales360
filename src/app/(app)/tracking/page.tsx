import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { formatWhen } from "@/lib/format";
import { appOrigin } from "@/lib/mail";
import { canAccess } from "@/lib/permissions";
import { listWebsiteEnquiries } from "@/lib/queries";

export const instant = false;

export default async function TrackingPage() {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "tracking")) redirect("/dashboard?notice=You do not have access to that area");
  const rows = await listWebsiteEnquiries(user.tenantId);
  const origin = await appOrigin();
  const formUrl = `${origin}/enquire/${user.slug}`;
  return (
    <div className="stack">
      <PageHeader eyebrow="Inbound" title="Website tracking" />
      <article className="card stack">
        <p>Share this enquiry form on the website. Each submission is stored here and creates a lead in the CRM. Anonymous visitor identity is not captured.</p>
        <p><a href={formUrl}>{formUrl}</a></p>
      </article>
      <div className="table-wrap">
        <table>
          <thead><tr>{["When", "Name", "Email", "Company", "Page", "Message"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={6}>No website enquiries yet.</td></tr> : rows.map((row) => {
              const item = row as Record<string, string | null>;
              return (
                <tr key={String(item.id)}>
                  <td>{formatWhen(item.createdAt, user.timezone)}</td>
                  <td>{item.name}</td>
                  <td>{item.email}</td>
                  <td>{item.company || "—"}</td>
                  <td>{item.pageUrl || "—"}</td>
                  <td>{item.message || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
