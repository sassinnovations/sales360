"use client";

import { useActionState } from "react";
import { bulkUpdate } from "@/lib/actions/ops";
import { CONSENT_OPTIONS } from "@/lib/campaigns";

export function BulkActions({
  kind,
  owners,
  campaigns,
}: {
  kind: "accounts" | "contacts";
  owners: { id: string; name: string }[];
  campaigns?: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(bulkUpdate, null);
  return (
    <div className="card stack">
      {state?.error ? <p className="warn">{state.error}</p> : null}
      <p className="muted">
        {kind === "contacts"
          ? "Select rows, then reassign the owner, add them to a list, set consent, or attach them to a campaign."
          : "Select rows, then reassign the owner or add them to a list."}
      </p>
      <div className="toolbar">
        <select name="ownerId" form="bulk-form" defaultValue="" aria-label="Assign owner">
          <option value="">Assign owner</option>
          {owners.map((owner) => (
            <option key={owner.id} value={owner.id}>{owner.name}</option>
          ))}
        </select>
        <input name="listName" form="bulk-form" placeholder="List name" aria-label="List name" />
        {kind === "contacts" ? (
          <select name="consent" form="bulk-form" defaultValue="" aria-label="Set consent">
            <option value="">Set consent</option>
            {CONSENT_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        ) : null}
        {kind === "contacts" && campaigns ? (
          <select name="campaignId" form="bulk-form" defaultValue="" aria-label="Campaign">
            <option value="">Add to campaign</option>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>{campaign.name}</option>
            ))}
          </select>
        ) : null}
        <button className="btn-primary" form="bulk-form" disabled={pending} type="submit">
          {pending ? "Updating…" : "Apply to selected"}
        </button>
      </div>
      <form id="bulk-form" action={action}>
        <input type="hidden" name="kind" value={kind} />
      </form>
    </div>
  );
}
