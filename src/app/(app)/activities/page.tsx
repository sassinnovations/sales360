import Link from "next/link";
import { redirect } from "next/navigation";
import { EntityForm } from "@/components/entity-form";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { completeActivity, saveActivity } from "@/lib/actions/crm";
import { ConfirmForm } from "@/components/confirm-form";
import { getCurrentUser } from "@/lib/auth";
import { ACTIVITY_STATUSES, CALL_DISPOSITIONS, TASK_PRIORITIES, TASK_TYPES } from "@/lib/crm-options";
import { formatWhen } from "@/lib/format";
import { canAccess, canWrite } from "@/lib/permissions";
import { accountsFor, getActivity, listActivities, listContacts, usersForPicker } from "@/lib/queries";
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

function priorityValue(value: unknown) {
  const raw = String(value ?? "Medium");
  return raw === "Normal" ? "Medium" : raw;
}

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!canAccess(user.role, "activities") && !canAccess(user.role, "tasks")) redirect("/dashboard?notice=You do not have access to that area");
  const sp = await searchParams;
  const view = q(sp.view) || "open";
  const ownerId = sp.ownerId === undefined && user.role === "sales_executive" ? user.id : q(sp.ownerId);
  const type = q(sp.type);
  const search = q(sp.q);
  const editId = q(sp.edit);
  const writable = canWrite(user.role, "activities") || canWrite(user.role, "tasks");
  const showNew = q(sp.new) === "1" && writable;
  const [rows, editing, people, accounts, contacts] = await Promise.all([
    listActivities(user, { view, q: search, ownerId, type }),
    editId && writable ? getActivity(user, editId) : Promise.resolve(undefined),
    usersForPicker(user.tenantId),
    accountsFor(user),
    listContacts(user, { limit: 200 }),
  ]);
  const ownerOptions = people.map((person) => ({ value: person.id, label: person.name }));
  const accountOptions = accounts.map((account) => ({ value: account.id, label: account.name }));
  const contactOptions = contacts.map((row) => {
    const contact = row as { id: string; name: string };
    return { value: contact.id, label: contact.name };
  });
  const filters = { ownerId, type, q: search };
  const typeOptions = TASK_TYPES.map(([value, label]) => ({ value, label }));
  const statusOptions = ACTIVITY_STATUSES.filter((value) => value !== "open").map((value) => ({
    value,
    label: value === "in_progress" ? "In progress" : value[0].toUpperCase() + value.slice(1),
  }));
  const priorityOptions = TASK_PRIORITIES.map((item) => ({ value: item, label: item }));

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
            { name: "type", label: "Task type", type: "select", defaultValue: "follow_up_call", required: true, options: typeOptions },
            { name: "subject", label: "Task name", required: true },
            { name: "contactId", label: "Associated contact", type: "select", options: contactOptions },
            { name: "accountId", label: "Account", type: "select", options: accountOptions },
            { name: "dueAt", label: "Due date", type: "datetime-local", required: true },
            { name: "priority", label: "Priority", type: "select", defaultValue: "Medium", options: priorityOptions },
            { name: "status", label: "Status", type: "select", defaultValue: "pending", options: statusOptions },
            { name: "disposition", label: "Call disposition", type: "select", options: CALL_DISPOSITIONS.map((item) => ({ value: item, label: item })) },
            { name: "createFollowUp", label: "Create a follow-up task", type: "checkbox" },
            { name: "ownerId", label: "Owner", type: "select", defaultValue: user.id, options: ownerOptions },
            { name: "body", label: "Description", type: "textarea", wide: true },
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
              { name: "type", label: "Task type", type: "select", defaultValue: String(editing.type ?? "call"), required: true, options: typeOptions },
              { name: "subject", label: "Task name", defaultValue: String(editing.subject ?? ""), required: true },
              { name: "contactId", label: "Associated contact", type: "select", defaultValue: String(editing.contactId ?? ""), options: contactOptions },
              { name: "accountId", label: "Account", type: "select", defaultValue: String(editing.accountId ?? ""), options: accountOptions },
              { name: "dueAt", label: "Due date", type: "datetime-local", defaultValue: toDateTimeLocal(editing.dueAt), required: true },
              { name: "priority", label: "Priority", type: "select", defaultValue: priorityValue(editing.priority), options: priorityOptions },
              { name: "status", label: "Status", type: "select", defaultValue: String(editing.status === "open" ? "pending" : editing.status ?? "pending"), options: statusOptions },
              { name: "disposition", label: "Call disposition", type: "select", defaultValue: String(editing.disposition ?? ""), options: CALL_DISPOSITIONS.map((item) => ({ value: item, label: item })) },
              { name: "ownerId", label: "Owner", type: "select", defaultValue: String(editing.ownerId ?? user.id), options: ownerOptions },
              { name: "outcome", label: "Outcome", defaultValue: String(editing.outcome ?? ""), wide: true },
              { name: "body", label: "Description", type: "textarea", defaultValue: String(editing.body ?? ""), wide: true },
            ]}
          />
        </div>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead><tr>{["When", "Type", "Task name", "Contact", "Account", "Disposition", "Priority", "Status", "Owner", "Actions"].map((item) => <th key={item}>{item}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={10}>Nothing in this view.</td></tr> : rows.map((row) => {
              const item = row as Record<string, string | null>;
              const openish = item.status === "open" || item.status === "in_progress" || item.status === "pending";
              const overdue = openish && item.dueAt && item.dueAt < new Date().toISOString();
              return (
                <tr key={String(item.id)}>
                  <td>{formatWhen(item.dueAt, user.timezone)}</td>
                  <td>{item.type}</td>
                  <td>{item.subject}</td>
                  <td>{item.contactName || "—"}</td>
                  <td>{item.accountName || "—"}</td>
                  <td>{item.disposition || "—"}</td>
                  <td>{priorityValue(item.priority)}</td>
                  <td><Pill value={overdue ? "Overdue" : String(item.status === "open" ? "pending" : item.status)} /></td>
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
