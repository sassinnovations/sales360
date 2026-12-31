import { all } from "@/db";
import { resolveMember } from "./campaigns";

type MemberRow = {
  id: string;
  campaignId: string;
  status: string;
  stage: string;
  name: string;
  email: string | null;
  consent: string | null;
};

const SELECT = `select m.id, m.campaign_id, m.status, m.stage, c.name, c.email, c.consent
  from campaign_members m
  join campaigns k on k.id = m.campaign_id
  join contacts c on c.id = m.contact_id and c.tenant_id = k.tenant_id`;

export async function campaignMembers(tenantId: string, campaignId: string) {
  const rows = await all<MemberRow>(`${SELECT} where k.tenant_id = ? and k.id = ? order by c.name`, tenantId, campaignId);
  return rows.map(resolveMember);
}

export async function campaignCounts(tenantId: string) {
  const rows = await all<MemberRow>(`${SELECT} where k.tenant_id = ?`, tenantId);
  const counts = new Map<string, { recipients: number; ready: number }>();
  for (const row of rows) {
    const entry = counts.get(row.campaignId) ?? { recipients: 0, ready: 0 };
    entry.recipients += 1;
    if (resolveMember(row).status === "Ready") entry.ready += 1;
    counts.set(row.campaignId, entry);
  }
  return counts;
}
