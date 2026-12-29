import Link from "next/link";
import { redirect } from "next/navigation";
import { CsvImportForm } from "@/components/csv-import-form";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { canWrite } from "@/lib/permissions";

export const instant = false;

export default async function ContactImportPage() {
  const user = await getCurrentUser();
  if (!canWrite(user.role, "contacts")) redirect("/contacts?notice=You do not have access to import contacts");
  return (
    <div className="stack">
      <PageHeader eyebrow="Contacts" title="Upload a contact list" action={<Link className="btn-ghost" href="/contacts">Back</Link>} />
      <CsvImportForm kind="contacts" />
    </div>
  );
}
