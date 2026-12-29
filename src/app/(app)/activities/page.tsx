import Link from "next/link";
import { redirect } from "next/navigation";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { completeActivity, saveActivity } from "@/lib/actions/crm";
import { ConfirmForm } from "@/components/confirm-form";
import { getCurrentUser } from "@/lib/auth";
import { ACTIVITY_STATUSES, CALL_DISPOSITIONS, TASK_TYPES } from "@/lib/crm-options";
import { formatWhen } from "@/lib/format";
import { canAccess, canWrite } from "@/lib/permissions";
import { getActivity, listActivities, usersForPicker } from "@/lib/queries";
import { q } from "@/lib/search";

export const instant = false;

function toDateTimeLocal(value: unknown) {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function activityHref(view: string, extra: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  params.set("view", view);
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  return `/activities?${params.toString()}`;
}

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "activities") && !canAccess(user.role, "tasks")) redirect("/dashboard?notice=You do not have access to that area");
  const sp = await searchParams;
  const view = q(sp.view) || "open";
  const ownerId = q(sp.ownerId);
  const type = q(sp.type);
  const search = q(sp.q);
  const editId = q(sp.edit);
  const writable = canWrite(user.role, "activities") || canWrite(user.role, "tasks");
  const showNew = q(sp.new) === "1" && writable;
  const [rows, editing, people] = await Promise.all([
    listActivities(user, { view, q: search, ownerId, type }),
    editId && writable ? getActivity(user, editId) : Promise.resolve(undefined),
    usersForPicker(user.tenantId),
  ]);
  const ownerOptions = people.map((person) => ({ value: person.id, label: person.name }));
  const filters = { ownerId, type, q: search };
  const typeOptions = TASK_TYPES.map(([value, label]) => ({ value, label }));
  const statusOptions = ACTIVITY_STATUSES.map((value) => ({
    value,
    label: value === "in_progress" ? "In progress" : value[0].toUpperCase() + value.slice(1),
  }));

  return (
    <div className="stack">
      <PageHeader
        title="Activities"
        action={
          writable ? (
            <Link className="btn-primary" href={activityHref(view, { ...filters, new: "1" })}>+ Add activity</Link>
          ) : null
        }
      />
      <Notice text={q(sp.notice)} />
      <nav className="tabs">
        {[["open", "Open"], ["today", "Due soon"], ["overdue", "Overdue"], ["calls", "Calls"], ["completed", "Completed"]].map(([id, label]) => (
          <Link key={id} className={view === id ? "on" : ""} href={activityHref(id, filters)}>{label}</Link>
        ))}
      </nav>
      <form className="toolbar" action="/activities">
        <input type="hidden" name="view" value={view} />
        <input name="q" placeholder="Search activities" defaultValue={search} aria-label="Search activities" />
        <select name="ownerId" defaultValue={ownerId} aria-label="Owner">
          <option value="">All owners</option>
          {people.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
        <select name="type" defaultValue={type} aria-label="Type">
          <option value="">All types</option>
          {typeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <button className="btn-primary">Filter</button>
      </form>
      {showNew ? (
        <EntityForm
          action={saveActivity}
          submitLabel="Add activity"
          fields={[
            { name: "type", label: "Type", type: "select", defaultValue: "call", required: true, options: typeOptions },
            { name: "subject", label: "Subject", required: true },
            { name: "dueAt", label: "Due", type: "datetime-local", required: true },
            { name: "priority", label: "Priority", type: "select", defaultValue: "Normal", options: ["Low", "Normal", "High"].map((item) => ({ value: item, label: item })) },
            { name: "disposition", label: "Call disposition", type: "select", options: CALL_DISPOSITIONS.map((item) => ({ value: item, label: item })) },
            { name: "createFollowUp", label: "Create a follow-up task", type: "checkbox" },
            { name: "ownerId", label: "Owner", type: "select", defaultValue: user.id, options: ownerOptions },
            { name: "relatedType", label: "Related to", type: "select", options: ["lead", "account", "contact", "opportunity", "requirement", "candidate"].map((item) => ({ value: item, label: item })) },
            { name: "relatedId", label: "Record id" },
            { name: "body", label: "Notes", type: "textarea", wide: true },
          ]}
        />
      ) : null}
      {editing ? (
        <div className="stack">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>Edit activity</h2>
            <Link className="btn-ghost" href={activityHref(view, filters)}>Cancel</Link>
          </div>
          <EntityForm
            key={String(editing.id)}
            action={saveActivity}
            submitLabel="Save activity"
            hidden={{ id: String(editing.id), version: String(editing.version ?? 1) }}
            fields={[
              { name: "type", label: "Type", type: "select", defaultValue: String(editing.type ?? "call"), required: true, options: typeOptions },
              { name: "subject", label: "Subject", defaultValue: String(editing.subject ?? ""), required: true },
              { name: "dueAt", label: "Due", type: "datetime-local", defaultValue: toDateTimeLocal(editing.dueAt), required: true },
              { name: "priority", label: "Priority", type: "select", defaultValue: String(editing.priority ?? "Normal"), options: ["Low", "Normal", "High"].map((item) => ({ value: item, label: item })) },
              { name: "status", label: "Status", type: "select", defaultValue: String(editing.status ?? "open"), options: statusOptions },
              { name: "disposition", label: "Call disposition", type: "select", defaultValue: String(editing.disposition ?? ""), options: CALL_DISPOSITIONS.map((item) => ({ value: item, label: item })) },
              { name: "ownerId", label: "Owner", type: "select", defaultValue: String(editing.ownerId ?? user.id), options: ownerOptions },
              { name: "outcome", label: "Outcome", defaultValue: String(editing.outcome ?? ""), wide: true },
              { name: "body", label: "Notes", type: "textarea", defaultValue: String(editing.body ?? ""), wide: true },
            ]}
          />
        </div>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead><tr>{["When", "Type", "Subject", "Disposition", "Priority", "Status", "Owner", "Actions"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={8}>Nothing in this view.</td></tr> : rows.map((row) => {
              const item = row as Record<string, string | null>;
              const openish = item.status === "open" || item.status === "in_progress" || item.status === "pending";
              const overdue = openish && item.dueAt && item.dueAt < new Date().toISOString();
              return (
                <tr key={String(item.id)}>
                  <td>{formatWhen(item.dueAt, user.timezone)}</td>
                  <td>{item.type}</td>
                  <td>{item.subject}</td>
                  <td>{item.disposition || "—"}</td>
                  <td>{item.priority}</td>
                  <td><Pill value={overdue ? "Overdue" : String(item.status)} /></td>
                  <td>{item.ownerName}</td>
                  <td>
                    {writable ? (
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <Link className="btn-ghost" href={activityHref(view, { ...filters, edit: String(item.id) })}>Edit</Link>
                        {openish ? (
                          <ConfirmForm action={completeActivity} title="Complete this activity?" message="This marks the activity as done." confirmLabel="Complete">
                            <input type="hidden" name="id" value={String(item.id)} />
                            <button className="btn-primary">Complete</button>
                          </ConfirmForm>
                        ) : null}
                      </div>
                    ) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
