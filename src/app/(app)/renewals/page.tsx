import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Notice, PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, money } from "@/lib/format";
import { canAccess, canWrite } from "@/lib/permissions";
import { upcomingRenewals } from "@/lib/queries";
import { updateRenewalStatus } from "@/lib/actions/commercial";
import { ConfirmForm } from "@/components/confirm-form";
import { q } from "@/lib/search";

export const instant = false;

export default async function RenewalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  await connection();
  if (!canAccess(user.role, "renewals")) {
    redirect("/dashboard?notice=You do not have access to that area");
  }

  const notice = q((await searchParams).notice);
  const canUpdate = canWrite(user.role, "renewals");
  const rows = await upcomingRenewals(user);
  const soon = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString();

  return (
    <div className="stack">
      <PageHeader eyebrow="Account growth" title="Renewals" />
      <Notice text={notice} />
      <p className="muted">
        Health on the account is advisory. Each date below links back to the
        contract record's account.
      </p>

      {rows.map((row) => {
        const item = row as {
          id: string;
          name: string;
          accountId: string;
          accountName: string;
          endDate: string;
          value: number;
          currency: string;
          renewalLeadDays: number;
          renewalStatus: string;
        };

        const due = item.endDate <= soon;

        return (
          <article key={item.id} className="card">
            <h2>{item.name}</h2>

            <p>
              <Link href={`/accounts/${item.accountId}`}>
                {item.accountName}
              </Link>{" "}
              · ends {formatDate(item.endDate, user.timezone)} ·{" "}
              {money(item.value, item.currency)}
            </p>

            <p>
              {due
                ? `Inside the ${item.renewalLeadDays}-day reminder window.`
                : `Reminder is set for ${item.renewalLeadDays} days before the end.`}
            </p>

            {canUpdate ? (
              <ConfirmForm action={updateRenewalStatus} className="stack" title="Update this renewal?" message="This saves the renewal status on the contract." confirmLabel="Update status">
                <input type="hidden" name="contractId" value={item.id} />
                <label className="field">
                  <span>Renewal status</span>
                  <select name="renewalStatus" defaultValue={item.renewalStatus || "Not Started"} required>
                    <option value="Not Started">Not Started</option>
                    <option value="In Discussion">In Discussion</option>
                    <option value="Renewed">Renewed</option>
                    <option value="Not Renewing">Not Renewing</option>
                  </select>
                </label>
                <p className="muted">Current status: {item.renewalStatus || "Not Started"}</p>
                <button type="submit">Update status</button>
              </ConfirmForm>
            ) : (
              <p>Renewal status: {item.renewalStatus || "Not Started"}</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
