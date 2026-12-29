"use client";

import { useActionState, useState } from "react";
import { saveWebsiteEnquiry } from "@/lib/actions/ops";

export function EnquiryForm({ slug, pageUrl }: { slug: string; pageUrl: string }) {
  const [state, action, pending] = useActionState(saveWebsiteEnquiry, null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [message, setMessage] = useState("");
  const done = Boolean(state?.warning);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="pageUrl" value={pageUrl} />
      {state?.error ? <p className="warn">{state.error}</p> : null}
      {state?.warning ? <p className="banner">{state.warning}</p> : null}
      {done ? null : (
        <>
          <label className="field">
            <span>Name *</span>
            <input name="name" value={name} onChange={(event) => setName(event.target.value)} required />
            {state?.fieldErrors?.name ? <p className="err">{state.fieldErrors.name}</p> : null}
          </label>
          <label className="field">
            <span>Email *</span>
            <input name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            {state?.fieldErrors?.email ? <p className="err">{state.fieldErrors.email}</p> : null}
          </label>
          <label className="field">
            <span>Company</span>
            <input name="company" value={company} onChange={(event) => setCompany(event.target.value)} />
          </label>
          <label className="field">
            <span>How can we help?</span>
            <textarea name="message" value={message} onChange={(event) => setMessage(event.target.value)} />
          </label>
          <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send enquiry"}</button>
        </>
      )}
    </form>
  );
}
