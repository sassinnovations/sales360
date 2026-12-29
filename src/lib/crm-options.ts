export const CALL_DISPOSITIONS = [
  "Active call",
  "No answer",
  "Gatekeeper",
  "Wrong number",
  "Not in service",
  "Call went to voice mail",
  "Left voice mail",
  "Connected-Positive",
  "Connected-Negative",
  "Connected-Neutral",
] as const;

export const TASK_TYPES = [
  ["task", "Action item"],
  ["follow_up_call", "Follow-up call"],
  ["email", "Email"],
  ["linkedin", "LinkedIn"],
  ["call", "Call"],
  ["meeting", "Meeting"],
] as const;

export const ENGAGEMENT_MODELS = ["T&M", "Fixed Price", "Extended Team / Staffing"] as const;

export const DEAL_CURRENCIES = ["INR", "USD"] as const;

export const STAFFING_TYPES = ["C2C", "W2", "Contract", "Permanent"] as const;

export const CONTACT_STAGES = ["New", "Working", "Qualified", "Nurture", "Customer"] as const;

export const ACTIVITY_STATUSES = ["pending", "in_progress", "open", "completed"] as const;

export const TASK_PRIORITIES = ["Low", "Medium", "High"] as const;

export const WORK_AUTHORIZATIONS = [
  "US Citizen",
  "Green Card",
  "H1B",
  "L1",
  "OPT",
  "EAD",
  "H4 EAD",
  "GC EAD",
] as const;

export function websiteDomain(value: string) {
  const raw = value.trim().toLowerCase();
  if (!raw) return "";
  if (raw.includes("@")) return raw.split("@").pop() ?? "";
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return raw.replace(/^www\./, "");
  }
}
