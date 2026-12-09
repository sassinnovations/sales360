"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RANGE_COOKIE, RANGE_PRESETS, resolveRange } from "@/lib/date-range";

export function DateRangeFilter({ value, timeZone }: { value?: string; timeZone: string }) {
  const router = useRouter();
  const current = resolveRange(value, new Date(), timeZone);
  const saved = value?.startsWith("custom:") ? decodeURIComponent(value).slice("custom:".length).split(":") : [];
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(saved[0] ?? "");
  const [to, setTo] = useState(saved[1] ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBusy(false);
  }, [value]);

  function apply(next: string) {
    document.cookie = `${RANGE_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setBusy(true);
    setOpen(false);
    setError("");
    router.refresh();
  }

  function applyCustom() {
    if (!from || !to || from > to) {
      setError("Choose a start date on or before the end date.");
      return;
    }
    apply(`custom:${from}:${to}`);
  }

  return (
    <div className="range">
      <button type="button" className="range-chip" aria-expanded={open} aria-busy={busy} aria-haspopup="dialog" onClick={() => setOpen((openNow) => !openNow)}>
        {busy ? "Updating…" : current.label}
      </button>
      {open ? (
        <div className="range-menu" role="dialog" aria-label="Date range">
          {RANGE_PRESETS.map((preset) => (
            <button key={preset.id} type="button" aria-current={current.id === preset.id ? "true" : undefined} onClick={() => apply(preset.id)}>
              {preset.label}
            </button>
          ))}
          <div className="range-custom">
            <strong>Custom range</strong>
            <label>
              From
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
            {error ? <p className="warn">{error}</p> : null}
            <button type="button" className="btn-primary" onClick={applyCustom}>Apply</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
