import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { consentLabel } from "@/lib/campaigns";
import { canAccess, canManageTenant, canWrite } from "@/lib/permissions";
import { campaignDetail } from "@/lib/queries";
import { activateCampaign, deleteCampaign, updateCampaignMemberStage } from "@/lib/actions/commercial";
import { sendCampaign } from "@/lib/actions/ops";
import { ConfirmForm } from "@/components/confirm-form";
import { q } from "@/lib/search";

export const instant = false;

export default async function CampaignDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();

  if (!canAccess(user.role, "campaigns")) {
    redirect("/dashboard?notice=You do not have access to that area");
  }

  const { id } = await params;
  const data = await campaignDetail(user, id);
  const notice = q((await searchParams).notice);

  if (!data) notFound();

  const { campaign, members } = data;
  const ready = members.filter((member) => member.status === "Ready").length;
  const suppressed = members.length - ready;
  const writable = canWrite(user.role, "campaigns");
  const draft = campaign.status === "Draft";

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Campaign"
        title={String(campaign.name)}
        action={
          <div className="page-actions">
            {canManageTenant(user.role) ? (
              <ConfirmForm action={deleteCampaign} title="Delete this campaign?" message={`“${String(campaign.name)}” and its recipient list will be permanently deleted. Contacts are kept.`} confirmLabel="Delete">
                <input type="hidden" name="id" value={id} />
                <button className="btn-danger" type="submit">Delete campaign</button>
              </ConfirmForm>
            ) : null}
            {writable && draft ? (
              <form action={activateCampaign}>
                <input type="hidden" name="id" value={id} />
                <button className="btn-primary" type="submit">Activate campaign</button>
              </form>
            ) : null}
            {writable && !draft && ready > 0 ? (
              <ConfirmForm action={sendCampaign} title="Send this campaign?" message={`${ready} opted-in recipient(s) will receive the campaign email. Suppressed recipients are skipped.`} confirmLabel="Send">
                <input type="hidden" name="id" value={id} />
                <button className="btn-primary" type="submit">Send campaign</button>
              </ConfirmForm>
            ) : null}
          </div>
        }
      />
      <Notice text={notice} />
      {draft && !ready ? (
        <p className="warn" style={{ margin: 0 }}>
          This draft needs at least one recipient with a valid email address and opted-in consent before it can be activated.{" "}
          {writable ? <Link href="/contacts" className="text-link">Add recipients from Contacts</Link> : null}
        </p>
      ) : null}

      <article className="card stack">
        {campaign.objective ? <p>{String(campaign.objective)}</p> : null}
        <p>From {String(campaign.fromName ?? user.name)} · {String(campaign.fromEmail ?? user.email)}</p>
        <p>Subject: {String(campaign.templateSubject ?? campaign.name)}</p>
        {campaign.scheduledAt ? <p>Scheduled {String(campaign.scheduledAt)}</p> : null}
        <p>Sent {Number(campaign.sentCount ?? 0)} · status {String(campaign.status)}</p>
        <p>Start {String(campaign.startDate ?? "—").slice(0, 10)} · End {String(campaign.endDate ?? "—").slice(0, 10)} · Recipients {members.length}</p>
        <p>Analytics: {Number(campaign.sentCount ?? 0)} sent of {members.length} recipients · {ready} send-ready · {suppressed} suppressed</p>

        <p>
          Attribution model: {String(campaign.attribution)}.
          First touch is the label for this workspace.
        </p>
      </article>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {["Contact", "Email", "Consent", "Status", "Reason"].map((item) => <th key={item}>{item}</th>)}
              {writable ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.length === 0 ? <tr><td colSpan={writable ? 6 : 5}>No recipients yet.</td></tr> : members.map((member) => {
              const manual = member.stage === "Suppressed";
              return (
                <tr key={member.id}>
                  <td>{member.name}</td>
                  <td>{member.email || "—"}</td>
                  <td>{consentLabel(member.consent)}</td>
                  <td><Pill value={member.status} /></td>
                  <td>{member.reason ?? "—"}</td>
                  {writable ? (
                    <td>
                      {member.canToggle ? (
                        <ConfirmForm
                          action={updateCampaignMemberStage}
                          title={manual ? "Include this recipient?" : "Suppress this recipient?"}
                          message={manual ? `${member.name} will receive this campaign.` : `${member.name} will not receive this campaign.`}
                          confirmLabel={manual ? "Include" : "Suppress"}
                        >
                          <input type="hidden" name="memberId" value={member.id} />
                          <input type="hidden" name="stage" value={manual ? "New" : "Suppressed"} />
                          <button className="btn-ghost" type="submit" aria-label={`${manual ? "Include" : "Suppress"} ${member.name}`}>
                            {manual ? "Include" : "Suppress"}
                          </button>
                        </ConfirmForm>
                      ) : "—"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
