"use client";

import { useActionState } from "react";
import { bulkUpdate } from "@/lib/actions/ops";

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
      <p className="muted">Select rows, then reassign the owner, add them to a list, or attach contacts to a campaign.</p>
      <div className="toolbar">
        <select name="ownerId" form="bulk-form" defaultValue="" aria-label="Assign owner">
          <option value="">Assign owner</option>
          {owners.map((owner) => (
            <option key={owner.id} value={owner.id}>{owner.name}</option>
          ))}
        </select>
        <input name="listName" form="bulk-form" placeholder="List name" aria-label="List name" />
        {kind === "contacts" ? (
          <select name="campaignId" form="bulk-form" defaultValue="" aria-label="Campaign">
            <option value="">Add to campaign</option>
            {(campaigns ?? []).map((campaign) => (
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
