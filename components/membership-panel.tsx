"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { MembershipData } from "@/lib/membership-types";

export function MembershipPanel({ onAccessChanged, onBusyChange }: { onAccessChanged: () => void; onBusyChange: (active: boolean) => void }) {
  const [data, setData] = useState<MembershipData | null>(null);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  const active = useRef(true);
  const pending = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; controller.current?.abort(); onBusyChange(false); };
  }, [onBusyChange]);
  useEffect(() => {
    const request = new AbortController();
    void fetch("/api/members", { cache: "no-store", signal: request.signal }).then(async (response) => {
      const result = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok) {
        setData(null); setProblem(result.error);
        if ([401, 403].includes(response.status)) onAccessChanged();
      } else { setNow(Date.now()); setData(result); }
    }).catch(() => { if (!request.signal.aborted) { setData(null); setProblem("Membership list could not be reached. Refresh the Catalog to retry."); } });
    return () => request.abort();
  }, [revision, onAccessChanged]);

  async function change(input: { action: "invite" | "cancel" | "remove"; email?: string; id?: string }) {
    if (pending.current) return;
    onBusyChange(true);
    pending.current = true; setBusy(true); setMessage(""); setProblem("");
    const request = new AbortController(); controller.current = request;
    try {
      const response = await fetch("/api/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: request.signal });
      const result = await response.json();
      if (!active.current || request.signal.aborted) return;
      if (response.ok) setMessage(result.message);
      else { setProblem(result.error); if ([401, 403].includes(response.status)) { setData(null); onAccessChanged(); } }
      setRevision((value) => value + 1);
    } catch { if (active.current && !request.signal.aborted) { setProblem("The change could not be confirmed. Refresh the Catalog before trying again."); setData(null); } }
    finally { pending.current = false; onBusyChange(false); if (active.current) setBusy(false); }
  }
  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") || "");
    form.reset(); void change({ action: "invite", email });
  }
  return <section className="section-card membership-panel" aria-label="Manage library access">
    <h2>Manage library access</h2>
    <p>Invite Staff into this shared library. Access starts only after acceptance. Admin accounts are protected from removal here.</p>
    <form className="button-row" onSubmit={invite}>
      <label>Staff email<input name="email" type="email" required maxLength={254} disabled={busy} /></label>
      <Button type="submit" disabled={busy}>{busy ? "Updating access…" : "Invite Staff"}</Button>
    </form>
    {message && <p role="status">{message}</p>}
    {problem && <p role="alert" className="error-text">{problem}</p>}
    {!data && !problem && <p role="status">Loading library access…</p>}
    {data && <>
      <h3>Members</h3>
      <ul className="membership-list">{data.members.map((member) => <li key={member.id}>
        <span>{member.email} · {member.role === "admin" ? "Admin" : "Staff"}</span>
        {member.role === "staff" && <Button variant="destructive" disabled={busy} onClick={() => {
          // Native confirmation dialogs may dispatch window focus before they
          // return. Preserve this panel until the mutation result is visible.
          onBusyChange(true);
          let confirmed = false;
          try { confirmed = window.confirm(`Remove Staff access for ${member.email}? Their next protected request will be denied.`); }
          finally { if (!confirmed) onBusyChange(false); }
          if (confirmed) void change({ action: "remove", id: member.id });
        }}>Remove access for {member.email}</Button>}
      </li>)}</ul>
      <h3>Invitations</h3>
      {data.invitations.length === 0 && <p>No invitations yet.</p>}
      <ul className="membership-list">{data.invitations.map((invitation) => {
        const expired = Date.parse(invitation.expires_at) <= now;
        const status = invitation.status !== "pending" ? invitation.status : expired ? "expired" :
          invitation.delivery === "sent" ? "pending acceptance · email sent" : invitation.delivery === "failed" ? "email failed · no access granted" :
          invitation.delivery === "existing-account" ? "pending · existing account · no email sent" : "delivery unconfirmed · pending acceptance";
        return <li key={invitation.id}><div><strong>{invitation.email}</strong><p>{status}</p>
          {invitation.status === "pending" && !expired && invitation.delivery === "existing-account" && <p>Share this link with the recipient: <a href={`/auth/accept?invitation=${invitation.id}`}>Acceptance link for {invitation.email}</a></p>}
        </div>{invitation.status === "pending" && <Button variant="outline" disabled={busy} onClick={() => void change({ action: "cancel", id: invitation.id })}>Cancel invitation for {invitation.email}</Button>}</li>;
      })}</ul>
    </>}
  </section>;
}
