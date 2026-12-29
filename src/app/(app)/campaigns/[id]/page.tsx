import { notFound, redirect } from "next/navigation";
import { Notice, PageHeader, Pill } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { canAccess, canWrite } from "@/lib/permissions";
import { campaignDetail } from "@/lib/queries";
import { updateCampaignMemberStage } from "@/lib/actions/commercial";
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

  const ready = data.members.filter(
    (row) => (row as { status: string }).status === "Ready",
  ).length;

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Campaign"
        title={String(data.campaign.name)}
        action={
          canWrite(user.role, "campaigns") ? (
            <ConfirmForm action={sendCampaign} title="Send this campaign?" message="Ready contacts with consent will receive the campaign email. Opted-out and DNC contacts stay suppressed." confirmLabel="Send">
              <input type="hidden" name="id" value={id} />
              <button className="btn-primary" type="submit">Send campaign</button>
            </ConfirmForm>
          ) : null
        }
      />
      <Notice text={notice} />

      <article className="card stack">
        <p>{String(data.campaign.objective ?? "")}</p>
        <p>From {String(data.campaign.fromName ?? user.name)} · {String(data.campaign.fromEmail ?? user.email)}</p>
        <p>Subject: {String(data.campaign.templateSubject ?? data.campaign.name)}</p>
        {data.campaign.scheduledAt ? <p>Scheduled {String(data.campaign.scheduledAt)}</p> : null}
        <p>Sent {Number(data.campaign.sentCount ?? 0)} · status {String(data.campaign.status)}</p>
        <p>Start {String(data.campaign.startDate ?? "—").slice(0, 10)} · End {String(data.campaign.endDate ?? "—").slice(0, 10)} · Recipients {data.members.length}</p>
        <p>Analytics: {Number(data.campaign.sentCount ?? 0)} sent of {data.members.length} recipients · {ready} ready · {data.members.filter((row) => (row as { status: string }).status === "Suppressed").length} suppressed</p>

        <p>
          Attribution model: {String(data.campaign.attribution)}.
          First touch is the label for this workspace.
        </p>

        <p>
          {ready} send-ready · {data.members.length - ready} suppressed
        </p>

        {data.members.map((row) => {
          const member = row as {
            id: string;
            name: string;
            email: string;
            consent: string;
            status: string;
            stage: string;
          };

          return (
            <ConfirmForm
              key={member.id}
              action={updateCampaignMemberStage}
              title="Save this campaign member?"
              message="This updates the member stage."
              confirmLabel="Save"
            >
              <input
                type="hidden"
                name="memberId"
                value={member.id}
              />

              <span>
                {member.name} · {member.email} · consent {member.consent}
              </span>

              <select
                name="stage"
                defaultValue={member.stage}
                aria-label={`Stage for ${member.name}`}
              >
                <option value="New">New</option>
                <option value="Suppressed">Suppressed</option>
              </select>

              <Pill value={member.status} />

              <button
                className="btn-ghost"
                type="submit"
              >
                Save
              </button>
            </ConfirmForm>
          );
        })}
      </article>
    </div>
  );
}
