import Link from "next/link";
import { redirect } from "next/navigation";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader } from "@/components/ui";
import { changeOwnPassword, updateProfile } from "@/lib/actions/ops";
import { getCurrentUser } from "@/lib/auth";
import { mailConfigured } from "@/lib/mail";
import { canAccess, canManageTenant, roleLabel } from "@/lib/permissions";
import { getProfile, usersInTenant } from "@/lib/queries";
import { q } from "@/lib/search";
import type { Role } from "@/lib/types";

export const instant = false;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "settings")) redirect("/dashboard?notice=You do not have access to that area");
  const profile = await getProfile(user.id);
  const people = await usersInTenant(user.tenantId);
  const teams = [...new Set(people.map((person) => person.team).filter(Boolean))];
  const notice = q((await searchParams).notice);
  const smtp = mailConfigured();
  return (
    <div className="stack">
      <PageHeader eyebrow="Your account" title="Settings" />
      <Notice text={notice} />
      <EntityForm
        action={updateProfile}
        submitLabel="Save profile"
        fields={[
          { name: "name", label: "Name", required: true, defaultValue: profile?.name ?? user.name },
          { name: "email", label: "Email", type: "email", required: true, defaultValue: profile?.email ?? user.email },
          { name: "phone", label: "Phone number", defaultValue: profile?.phone ?? "" },
          { name: "title", label: "Designation", defaultValue: profile?.title ?? user.title },
          { name: "photoUrl", label: "Profile picture URL", defaultValue: profile?.photoUrl ?? "", wide: true },
          { name: "notifyEmail", label: "Email notifications", type: "checkbox", defaultValue: profile?.notifyEmail === 0 ? "" : "yes" },
          { name: "notifyTasks", label: "Task reminders", type: "checkbox", defaultValue: profile?.notifyTasks === 0 ? "" : "yes" },
        ]}
      />
      {profile?.photoUrl ? (
        <article className="card">
          <p className="muted">Profile picture</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={profile.photoUrl} alt="" width={72} height={72} style={{ borderRadius: 36, objectFit: "cover" }} />
        </article>
      ) : null}
      <EntityForm
        action={changeOwnPassword}
        submitLabel="Update password"
        fields={[
          { name: "current", label: "Current password", type: "password", required: true },
          { name: "password", label: "New password", type: "password", required: true },
          { name: "confirm", label: "Confirm password", type: "password", required: true },
        ]}
      />
      <article className="card stack">
        <h2>Users and teams</h2>
        <p className="muted">{people.length} people in this workspace{teams.length ? ` · Teams: ${teams.join(", ")}` : ""}.</p>
        {canManageTenant(user.role) ? <Link href="/admin/users">Manage users and roles</Link> : null}
        <div className="table-wrap">
          <table>
            <thead><tr>{["Name", "Email", "Designation", "Team", "Role"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
            <tbody>
              {people.map((person) => (
                <tr key={person.id}>
                  <td>{person.name}</td>
                  <td>{person.email}</td>
                  <td>{person.title || "—"}</td>
                  <td>{person.team || "—"}</td>
                  <td>{roleLabel(person.role as Role)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
      <article className="card stack">
        <h2>Integrations</h2>
        <p>Email (SMTP): {smtp ? "Configured" : "Not configured"}.</p>
        {canAccess(user.role, "tracking") ? <Link href="/tracking">Website enquiry form</Link> : null}
        {canManageTenant(user.role) ? <Link href="/admin">Workspace and picklists</Link> : null}
      </article>
    </div>
  );
}
