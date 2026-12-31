"use client";

import { useActionState, useState } from "react";
import { importRecords, previewImportHeaders } from "@/lib/actions/ops";
import { parseCsv } from "@/lib/csv";

const FIELDS: Record<"accounts" | "contacts", { key: string; label: string }[]> = {
  accounts: [
    { key: "name", label: "Account name" },
    { key: "type", label: "Type" },
    { key: "industry", label: "Industry" },
    { key: "website", label: "Website" },
    { key: "linkedin", label: "LinkedIn URL" },
    { key: "revenue", label: "Revenue" },
    { key: "country", label: "Country" },
    { key: "region", label: "Region" },
    { key: "address", label: "Address" },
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
    { key: "stage", label: "Stage" },
    { key: "website", label: "Website" },
    { key: "industry", label: "Industry" },
    { key: "country", label: "Country" },
    { key: "ownerEmail", label: "Assigned owner email" },
    { key: "consent", label: "Consent (Yes / No / DNC)" },
  ],
};

function guessHeader(headers: string[], key: string) {
  const needle = key.toLowerCase().replace(/[^a-z]/g, "");
  return headers.find((header) => header.toLowerCase().replace(/[^a-z]/g, "").includes(needle)) ?? "";
}

export function CsvImportForm({ kind }: { kind: "accounts" | "contacts" }) {
  const [state, action, pending] = useActionState(importRecords, null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [previewError, setPreviewError] = useState("");

  return (
    <form action={action} className="card stack">
      <input type="hidden" name="kind" value={kind} />
      {state?.error ? <p className="warn">{state.error}</p> : null}
      {previewError ? <p className="warn">{previewError}</p> : null}
      <label className="field">
        <span>CSV or Excel file *</span>
        <input
          name="file"
          type="file"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setFileName(file.name);
            setPreviewError("");
            if (file.name.toLowerCase().endsWith(".csv")) {
              setHeaders(parseCsv(await file.text())[0] ?? []);
              return;
            }
            const data = new FormData();
            data.set("file", file);
            const preview = await previewImportHeaders(data);
            if (preview.error) {
              setHeaders([]);
              setPreviewError(preview.error);
              return;
            }
            setHeaders(preview.headers ?? []);
          }}
        />
      </label>
      {fileName ? <p className="muted">{fileName}</p> : null}
      {headers.length ? (
        <div className="form-grid">
          {FIELDS[kind].map((field) => (
            <label key={field.key} className="field">
              <span>{field.label}</span>
              <select name={`map_${field.key}`} defaultValue={guessHeader(headers, field.key)}>
                <option value="">Skip</option>
                {headers.map((header) => (
                  <option key={header} value={header}>{header}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <p className="muted">
          Upload a CSV or Excel file. Duplicate {kind === "accounts" ? "accounts are skipped by name or website domain" : "contacts are skipped by email"}.
        </p>
      )}
      <button className="btn-primary" disabled={pending || !headers.length} type="submit">
        {pending ? "Importing…" : "Import"}
      </button>
    </form>
  );
}
