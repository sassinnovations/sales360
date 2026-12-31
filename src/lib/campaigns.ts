import { isEmail } from "./validate";

export const CONSENT_OPTIONS = [
  { value: "unknown", label: "Unknown" },
  { value: "opted_in", label: "Opted in" },
  { value: "opted_out", label: "Opted out" },
  { value: "dnc", label: "Do not contact" },
];

export const DATE_ORDER_ERROR = "End date cannot be earlier than the start date.";
export const NO_RECIPIENTS_ERROR = "Add at least one eligible recipient: a contact with a valid email address and opted-in consent.";

// Stored in campaign_members.stage. Older rows used "Suppressed" for automatic suppression too,
// so a distinct value keeps those from being treated as manual exclusions.
export const MANUAL_SUPPRESSION = "Excluded";

export function consentLabel(value: string | null | undefined) {
  return CONSENT_OPTIONS.find((item) => item.value === value)?.label ?? "Unknown";
}

export function isConsent(value: string) {
  return CONSENT_OPTIONS.some((item) => item.value === value);
}

export function parseConsent(value: string) {
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["yes", "y", "true", "1", "opted_in", "opt_in", "optin", "granted", "subscribed"].includes(key)) return "opted_in";
  if (["no", "n", "false", "0", "opted_out", "opt_out", "optout", "declined", "unsubscribed"].includes(key)) return "opted_out";
  if (["dnc", "do_not_contact"].includes(key)) return "dnc";
  return "unknown";
}

/** Returns why a contact cannot receive campaign email, or null when they can. */
export function ineligibleReason(contact: { email?: string | null; consent?: string | null }) {
  const email = (contact.email ?? "").trim();
  if (!email) return "No email address";
  if (!isEmail(email)) return "Invalid email address";
  if (contact.consent === "opted_in") return null;
  if (contact.consent === "opted_out") return "Opted out";
  if (contact.consent === "dnc") return "Do not contact";
  return "Consent not confirmed";
}

export function isManuallySuppressed(member: { status: string; stage: string }) {
  return member.stage === MANUAL_SUPPRESSION || (member.stage === "Suppressed" && member.status !== "Suppressed");
}

export function resolveMember<T extends { status: string; stage: string; email: string | null; consent: string | null }>(member: T) {
  const blocked = ineligibleReason(member);
  const manual = isManuallySuppressed(member);
  const reason = blocked ?? (manual ? "Suppressed manually" : null);
  return {
    ...member,
    status: reason ? "Suppressed" : "Ready",
    stage: manual ? "Suppressed" : "New",
    reason,
    canToggle: !blocked,
  };
}

/** An active campaign with nobody left to email is treated as a draft. */
export function campaignStatus(status: string, ready: number) {
  return status === "Active" && ready === 0 ? "Draft" : status;
}

export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return false;
  return !Number.isNaN(new Date(value).getTime());
}
