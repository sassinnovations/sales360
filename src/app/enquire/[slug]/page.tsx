import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EnquiryForm } from "@/components/enquiry-form";
import { getTenantBySlug } from "@/lib/queries";

export const instant = false;

export default async function EnquirePage({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const tenant = await getTenantBySlug(slug);
  if (!tenant) notFound();
  return (
    <main className="auth-panel">
      <div className="auth-card stack">
        <h1>Contact {tenant.name}</h1>
        <p className="muted">Tell us how we can help. We will follow up by email.</p>
        <EnquiryForm slug={tenant.slug} pageUrl={`/enquire/${tenant.slug}`} />
      </div>
    </main>
  );
}
