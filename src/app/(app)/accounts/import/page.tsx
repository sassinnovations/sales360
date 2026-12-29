import Link from "next/link";
import { redirect } from "next/navigation";
import { CsvImportForm } from "@/components/csv-import-form";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { canWrite } from "@/lib/permissions";

export const instant = false;

export default async function AccountImportPage() {
  const user = await getCurrentUser();
  if (!canWrite(user.role, "accounts")) redirect("/accounts?notice=You do not have access to import accounts");
  return (
    <div className="stack">
      <PageHeader eyebrow="Accounts" title="Import accounts from CSV or Excel" action={<Link className="btn-ghost" href="/accounts">Back</Link>} />
      <CsvImportForm kind="accounts" />
    </div>
  );
}
