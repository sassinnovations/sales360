"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { saveCampaign } from "@/lib/actions/commercial";
import { CONSENT_OPTIONS, DATE_ORDER_ERROR, NO_RECIPIENTS_ERROR, consentLabel, ineligibleReason } from "@/lib/campaigns";
import { CONTACT_STAGES } from "@/lib/crm-options";

type ContactOption = {
  id: string;
  name: string;
  email: string | null;
  consent: string;
  stage: string | null;
  ownerId: string | null;
  ownerName: string | null;
};

export function CampaignForm({
  contacts,
  templates,
  lists,
  owners,
  fromName,
  fromEmail,
}: {
  contacts: ContactOption[];
  templates: { id: string; name: string; subject: string; body: string }[];
  lists: { id: string; name: string; members: number }[];
  owners: { id: string; name: string }[];
  fromName: string;
  fromEmail: string;
}) {
  const [state, action, pending] = useActionState(saveCampaign, null);
  const [, startTransition] = useTransition();
  const [localErrors, setLocalErrors] = useState<Record<string, string> | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [ownerId, setOwnerId] = useState("");
  const [stage, setStage] = useState("");
  const [consent, setConsent] = useState("");
  const [q, setQ] = useState("");
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return contacts.filter((contact) => {
      if (ownerId && contact.ownerId !== ownerId) return false;
      if (stage && contact.stage !== stage) return false;
      if (consent && contact.consent !== consent) return false;
      if (!needle) return true;
      return `${contact.name} ${contact.email ?? ""} ${contact.ownerName ?? ""}`.toLowerCase().includes(needle);
    });
  }, [contacts, ownerId, stage, consent, q]);

  const eligibleVisible = visible.filter((contact) => !ineligibleReason(contact));
  const allVisibleSelected = eligibleVisible.length > 0 && eligibleVisible.every((contact) => selected.has(contact.id));
  const chosen = contacts.filter((contact) => selected.has(contact.id) && !ineligibleReason(contact)).map((contact) => contact.id);
  const badDates = Boolean(startDate && endDate && endDate < startDate);
  const errors = localErrors ?? state?.fieldErrors ?? {};
  const formError = localErrors ? undefined : state?.error;
  const dateError = badDates ? DATE_ORDER_ERROR : errors.endDate;
  const summary = formError ?? Object.values(errors)[0];

  function toggle(ids: string[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    if (errors.recipients) setLocalErrors({});
  }

  return (
    <form
      className="card stack"
      noValidate
      onSubmit={(event) => {
        // Dispatching manually keeps the entered values when validation fails.
        event.preventDefault();
        if (pending) return;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(event.currentTarget, submitter);
        const next: Record<string, string> = {};
        if (!String(data.get("name") ?? "").trim()) next.name = "Campaign name is required.";
        if (badDates) next.endDate = DATE_ORDER_ERROR;
        const file = data.get("listFile");
        const hasSource = chosen.length > 0 || Boolean(data.get("listId")) || (file instanceof File && file.size > 0);
        if (data.get("intent") !== "draft" && !hasSource) next.recipients = `${NO_RECIPIENTS_ERROR} You can also save it as a draft.`;
        if (Object.keys(next).length) {
          setLocalErrors(next);
          return;
        }
        setLocalErrors(null);
        startTransition(() => action(data));
      }}
    >
      <div className="form-grid">
        <label className="field">
          <span>Campaign / Email name *</span>
          <input name="name" required aria-invalid={Boolean(errors.name)} />
          {errors.name ? <p className="err">{errors.name}</p> : null}
        </label>
        <label className="field wide">
          <span>Objective</span>
          <input name="objective" />
        </label>
        <label className="field">
          <span>From user</span>
          <input name="fromName" defaultValue={fromName} />
        </label>
        <label className="field">
          <span>From email address</span>
          <input name="fromEmail" type="email" defaultValue={fromEmail} />
        </label>
        <label className="field">
          <span>Email template</span>
          <select
            name="templateId"
            value={templateId}
            onChange={(event) => {
              const next = event.target.value;
              setTemplateId(next);
              const template = templates.find((item) => item.id === next);
              setSubject(template?.subject ?? "");
              setBody(template?.body ?? "");
            }}
          >
            <option value="">Write a new email</option>
            {templates.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Contact list</span>
          <select name="listId" defaultValue="">
            <option value="">Select contacts below</option>
            {lists.map((item) => (
              <option key={item.id} value={item.id}>{item.name} ({item.members})</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Email subject</span>
          <input name="templateSubject" value={subject} onChange={(event) => setSubject(event.target.value)} />
        </label>
        <label className="field wide">
          <span>Email body. Use {"{{name}}"} for the contact name.</span>
          <textarea name="templateBody" value={body} onChange={(event) => setBody(event.target.value)} />
        </label>
        <label className="field">
          <span>Campaign start date</span>
          <input name="startDate" type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); if (errors.endDate) setLocalErrors({}); }} />
          {errors.startDate ? <p className="err">{errors.startDate}</p> : null}
        </label>
        <label className="field">
          <span>Campaign end date</span>
          <input name="endDate" type="date" value={endDate} aria-invalid={Boolean(dateError)} onChange={(event) => { setEndDate(event.target.value); if (errors.endDate) setLocalErrors({}); }} />
          {dateError ? <p className="err" role="alert">{dateError}</p> : null}
        </label>
        <label className="field">
          <span>Schedule send</span>
          <input name="scheduledAt" type="datetime-local" />
        </label>
        <label className="field">
          <span>Upload contact emails (CSV/Excel)</span>
          <input name="listFile" type="file" accept=".csv,.xlsx,.xls" />
        </label>
      </div>
      <input type="hidden" name="type" value="Email" />
      {chosen.map((id) => <input key={id} type="hidden" name="contactId" value={id} />)}
      <p className="muted" style={{ margin: 0 }}>
        Only contacts with a valid email address and opted-in consent can receive campaigns. Others in a list or upload are suppressed.
      </p>
      <div className="toolbar">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
          placeholder="Filter contacts"
          aria-label="Filter contacts"
        />
        <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} aria-label="Owner">
          <option value="">All owners</option>
          {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
        <select value={stage} onChange={(event) => setStage(event.target.value)} aria-label="Stage">
          <option value="">All stages</option>
          {CONTACT_STAGES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={consent} onChange={(event) => setConsent(event.target.value)} aria-label="Consent">
          <option value="">All consent</option>
          {CONSENT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Select all eligible contacts shown"
                  checked={allVisibleSelected}
                  disabled={!eligibleVisible.length}
                  onChange={(event) => toggle(eligibleVisible.map((contact) => contact.id), event.target.checked)}
                />
              </th>
              <th>Contact</th><th>Email</th><th>Stage</th><th>Owner</th><th>Consent</th><th>Eligibility</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? <tr><td colSpan={7}>No contacts match these filters.</td></tr> : visible.map((contact) => {
              const reason = ineligibleReason(contact);
              return (
                <tr key={contact.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={!reason && selected.has(contact.id)}
                      disabled={Boolean(reason)}
                      onChange={(event) => toggle([contact.id], event.target.checked)}
                      aria-label={`Include ${contact.name}`}
                    />
                  </td>
                  <td>{contact.name}</td>
                  <td>{contact.email || "—"}</td>
                  <td>{contact.stage || "—"}</td>
                  <td>{contact.ownerName || "—"}</td>
                  <td>{consentLabel(contact.consent)}</td>
                  <td className={reason ? "muted" : undefined}>{reason ?? "Eligible"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {summary && !pending ? <p className="warn" role="alert" style={{ margin: 0 }}>{summary}</p> : null}
      <div className="page-actions">
        <button className="btn-primary" type="submit" name="intent" value="activate" disabled={pending}>{pending ? "Saving…" : "Create campaign"}</button>
        <button className="btn-ghost" type="submit" name="intent" value="draft" disabled={pending}>Save as draft</button>
        <span className="muted">{chosen.length} contact{chosen.length === 1 ? "" : "s"} selected</span>
      </div>
    </form>
  );
}
