import Link from "next/link";
import { redirect } from "next/navigation";
import { BulkActions } from "@/components/bulk-actions";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { saveAccount } from "@/lib/actions/crm";
import { getCurrentUser } from "@/lib/auth";
import { money } from "@/lib/format";
import { canAccess, canWrite } from "@/lib/permissions";
import { accountsFor, listAccounts, settingList, usersForPicker, usersInTenant } from "@/lib/queries";
import { q } from "@/lib/search";

export const instant = false;

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "accounts")) redirect("/dashboard?notice=You do not have access to that area");
  const sp = await searchParams;
  const data = await listAccounts(user, {
    q: q(sp.q),
    status: q(sp.status),
    type: q(sp.type),
    industry: q(sp.industry),
    region: q(sp.region),
    ownerId: q(sp.ownerId),
  });
  const types = await settingList(user.tenantId, "account_types", ["Prospect", "Customer", "Partner"]);
  const industries = await settingList(user.tenantId, "industries", []);
  const regions = await settingList(user.tenantId, "regions", [
    "North", "South", "East", "West", "Central", "North America", "South America", "Europe", "Middle East", "Africa", "Asia Pacific", "Oceania",
  ]);
  const owners = await usersForPicker(user.tenantId);
  const writable = canWrite(user.role, "accounts");
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Customer 360"
        title="Accounts"
        action={
          writable ? (
            <span className="page-actions">
              <Link className="btn-ghost" href="/accounts/import">Import CSV / Excel</Link>
              <Link className="btn-primary" href="/accounts?new=1">New account</Link>
            </span>
          ) : null
        }
      />
      <Notice text={q(sp.notice)} />
      <form className="toolbar" action="/accounts">
        <input name="q" placeholder="Search accounts" defaultValue={q(sp.q)} aria-label="Search accounts" />
        <select name="type" defaultValue={q(sp.type)} aria-label="Type">
          <option value="">All types</option>
          {types.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select name="industry" defaultValue={q(sp.industry)} aria-label="Industry">
          <option value="">All industries</option>
          {industries.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select name="region" defaultValue={q(sp.region)} aria-label="Region">
          <option value="">All regions</option>
          {regions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select name="ownerId" defaultValue={q(sp.ownerId)} aria-label="Owner">
          <option value="">All owners</option>
          {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
        <button className="btn-primary">Filter</button>
      </form>
      {q(sp.new) === "1" && writable ? (
        <EntityForm
          action={saveAccount}
          submitLabel="Create account"
          fields={[
            { name: "name", label: "Account name", required: true },
            { name: "type", label: "Type", type: "select", required: true, options: types.map((item) => ({ value: item, label: item })) },
            { name: "industry", label: "Industry", type: "select", options: industries.map((item) => ({ value: item, label: item })) },
            { name: "website", label: "Website" },
            { name: "linkedinUrl", label: "LinkedIn URL" },
            { name: "region", label: "Region", type: "select", options: regions.map((item) => ({ value: item, label: item })) },
            { name: "country", label: "Country", wide: true },
            { name: "state", label: "State / Province" },
            { name: "city", label: "City" },
            { name: "address", label: "Address", wide: true },
            { name: "annualRevenue", label: "Annual Revenue", type: "number" },
            { name: "accountStatus", label: "Account Status", type: "select", defaultValue: "New", options: ["New", "Prospecting", "Qualification", "Negotiation", "Closed Won", "Closed Lost"].map((item) => ({ value: item, label: item })) },
            { name: "ownerId", label: "Owner", type: "select", defaultValue: user.id, options: (await usersInTenant(user.tenantId)).map((person) => ({ value: person.id, label: person.name })) },
            { name: "parentId", label: "Parent account", type: "select", options: (await accountsFor(user)).map((account) => ({ value: account.id, label: account.name })) },
          ]}
        />
      ) : null}
      {writable ? <BulkActions kind="accounts" owners={owners} /> : null}
      <div className="table-wrap">
        <table>
          <thead><tr>{writable ? <th></th> : null}{["Account", "Industry", "Website", "LinkedIn", "Revenue", "Region", "Owner", "Created by", "Address", "Account Status", "Open pipeline"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {data.rows.length === 0 ? <tr><td colSpan={writable ? 12 : 11}>No accounts match.</td></tr> : data.rows.map((row) => {
              const account = row as Record<string, string | number | null>;
              return (
                <tr key={String(account.id)}>
                  {writable ? <td><input form="bulk-form" type="checkbox" name="ids" value={String(account.id)} aria-label={`Select ${account.name}`} /></td> : null}
                  <td><Link href={`/accounts/${account.id}`}>{account.name}</Link></td>
                  <td>{account.industry}</td>
                  <td>{account.website || "—"}</td>
                  <td>{account.linkedinUrl || "—"}</td>
                  <td>{account.annualRevenue == null ? "—" : money(Number(account.annualRevenue), user.currency)}</td>
                  <td>{account.region || account.country || "—"}</td>
                  <td>{account.ownerName}</td>
                  <td>{account.createdByName || "—"}</td>
                  <td>{account.address || "—"}</td>
                  <td><Pill value={String(account.accountStatus ?? account.account_status ?? "New")} /></td>
                  <td>{money(Number(account.openPipeline ?? 0), user.currency)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
