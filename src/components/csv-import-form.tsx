"use client";

import { useActionState, useState } from "react";
import { importRecords } from "@/lib/actions/ops";
import { parseCsv } from "@/lib/csv";

const FIELDS: Record<"accounts" | "contacts", { key: string; label: string }[]> = {
  accounts: [
    { key: "name", label: "Account name" },
    { key: "type", label: "Type" },
    { key: "industry", label: "Industry" },
    { key: "website", label: "Website" },
    { key: "country", label: "Country" },
    { key: "region", label: "Region" },
  ],
  contacts: [
    { key: "firstName", label: "First name" },
    { key: "lastName", label: "Last name" },
    { key: "name", label: "Full name" },
    { key: "company", label: "Company" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "title", label: "Designation" },
    { key: "linkedin", label: "LinkedIn" },
    { key: "source", label: "Lead source" },
    { key: "website", label: "Website" },
    { key: "industry", label: "Industry" },
    { key: "country", label: "Country" },
  ],
};

export function CsvImportForm({ kind }: { kind: "accounts" | "contacts" }) {
  const [state, action, pending] = useActionState(importRecords, null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");

  return (
    <form action={action} className="card stack">
      <input type="hidden" name="kind" value={kind} />
      {state?.error ? <p className="warn">{state.error}</p> : null}
      <label className="field">
        <span>CSV file *</span>
        <input
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setFileName(file.name);
            const rows = parseCsv(await file.text());
            setHeaders(rows[0] ?? []);
          }}
        />
      </label>
      {fileName ? <p className="muted">{fileName}</p> : null}
      {headers.length ? (
        <div className="form-grid">
          {FIELDS[kind].map((field) => (
            <label key={field.key} className="field">
              <span>{field.label}</span>
              <select name={`map_${field.key}`} defaultValue={headers.find((header) => header.toLowerCase().replace(/[^a-z]/g, "").includes(field.key.toLowerCase().replace(/[^a-z]/g, ""))) ?? ""}>
                <option value="">Skip</option>
                {headers.map((header) => (
                  <option key={header} value={header}>{header}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <p className="muted">Upload a CSV exported from Excel. Duplicate {kind === "accounts" ? "accounts are skipped by name or website domain" : "contacts are skipped by email"}.</p>
      )}
      <button className="btn-primary" disabled={pending || !headers.length} type="submit">
        {pending ? "Importing…" : "Import"}
      </button>
    </form>
  );
}
