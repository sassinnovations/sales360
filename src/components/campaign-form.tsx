"use client";

import { useActionState, useMemo, useState } from "react";
import { saveCampaign } from "@/lib/actions/commercial";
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
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [stage, setStage] = useState("");
  const [consent, setConsent] = useState("");
  const [q, setQ] = useState("");
  const template = templates.find((item) => item.id === templateId);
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

  return (
    <form action={action} className="card stack">
      {state?.error ? <p className="warn">{state.error}</p> : null}
      {state?.fieldErrors?.name ? <p className="err">{state.fieldErrors.name}</p> : null}
      <div className="form-grid">
        <label className="field">
          <span>Campaign / Email name *</span>
          <input name="name" required />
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
              const chosen = templates.find((item) => item.id === next);
              setSubject(chosen?.subject ?? "");
              setBody(chosen?.body ?? "");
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
          <input name="templateSubject" value={subject || template?.subject || ""} onChange={(event) => setSubject(event.target.value)} />
        </label>
        <label className="field wide">
          <span>Email body. Use {"{{name}}"} for the contact name.</span>
          <textarea name="templateBody" value={body || template?.body || ""} onChange={(event) => setBody(event.target.value)} />
        </label>
        <label className="field">
          <span>Campaign start date</span>
          <input name="startDate" type="date" />
        </label>
        <label className="field">
          <span>Campaign end date</span>
          <input name="endDate" type="date" />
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
      <div className="toolbar">
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Filter contacts" aria-label="Filter contacts" />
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
          <option value="opted_in">Opted in</option>
          <option value="unknown">Unknown</option>
          <option value="opted_out">Opted out</option>
          <option value="dnc">DNC</option>
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th></th><th>Contact</th><th>Email</th><th>Stage</th><th>Owner</th><th>Consent</th></tr></thead>
          <tbody>
            {visible.length === 0 ? <tr><td colSpan={6}>No contacts match these filters.</td></tr> : visible.map((contact) => (
              <tr key={contact.id}>
                <td><input type="checkbox" name="contactId" value={contact.id} aria-label={`Include ${contact.name}`} /></td>
                <td>{contact.name}</td>
                <td>{contact.email || "—"}</td>
                <td>{contact.stage || "—"}</td>
                <td>{contact.ownerName || "—"}</td>
                <td>{contact.consent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Create campaign"}</button>
    </form>
  );
}
