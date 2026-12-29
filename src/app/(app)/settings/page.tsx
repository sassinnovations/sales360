import { redirect } from "next/navigation";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader } from "@/components/ui";
import { changeOwnPassword, updateProfile } from "@/lib/actions/ops";
import { getCurrentUser } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { getProfile } from "@/lib/queries";
import { q } from "@/lib/search";

export const instant = false;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "settings")) redirect("/dashboard?notice=You do not have access to that area");
  const profile = await getProfile(user.id);
  const notice = q((await searchParams).notice);
  return (
    <div className="stack">
      <PageHeader eyebrow="Your account" title="Settings" />
      <Notice text={notice} />
      <EntityForm
        action={updateProfile}
        submitLabel="Save profile"
        fields={[
          { name: "name", label: "Name", required: true, defaultValue: profile?.name ?? user.name },
          { name: "title", label: "Title", defaultValue: profile?.title ?? user.title },
          { name: "phone", label: "Phone", defaultValue: profile?.phone ?? "" },
          { name: "photoUrl", label: "Photo URL", defaultValue: profile?.photoUrl ?? "", wide: true },
          { name: "notifyEmail", label: "Email notifications", type: "checkbox", defaultValue: profile?.notifyEmail === 0 ? "" : "yes" },
          { name: "notifyTasks", label: "Task reminders", type: "checkbox", defaultValue: profile?.notifyTasks === 0 ? "" : "yes" },
        ]}
      />
      <EntityForm
        action={changeOwnPassword}
        submitLabel="Update password"
        fields={[
          { name: "current", label: "Current password", type: "password", required: true },
          { name: "password", label: "New password", type: "password", required: true },
          { name: "confirm", label: "Confirm password", type: "password", required: true },
        ]}
      />
    </div>
  );
}
