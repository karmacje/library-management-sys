"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "./ui/button";

export function AcceptInvitation() {
  const [invitation, setInvitation] = useState("");
  const [newAccount, setNewAccount] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [problem, setProblem] = useState("");
  const token = useRef("");
  const initialized = useRef(false);
  const submitting = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    if (initialized.current) return () => request.current?.abort();
    initialized.current = true;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("invitation") || "";
    setInvitation(id);
    token.current = new URLSearchParams(url.hash.slice(1)).get("token_hash") || "";
    const setup = !!token.current || url.searchParams.get("setup") === "1";
    setNewAccount(setup);
    // Retain only nonsecret navigation context, so a verified limited session
    // can retry password setup after reload. The email token stays in memory.
    window.history.replaceState(null, "", `/auth/accept?${new URLSearchParams({ invitation: id, ...(setup ? { setup: "1" } : {}) })}`);
    setReady(true);
    return () => request.current?.abort();
  }, []);
  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setProblem("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") || "");
    if (newAccount && password !== fields.get("confirmation")) {
      setProblem("The passwords do not match."); setBusy(false); submitting.current = false; return;
    }
    form.reset();
    const controller = new AbortController(); request.current = controller;
    const channel = new BroadcastChannel("lkks-session");
    channel.postMessage("changing");
    try {
      const response = await fetch("/api/auth/accept", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitation, tokenHash: token.current || undefined, setPassword: newAccount, email: String(fields.get("email") || ""), password }), signal: controller.signal });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok) {
        token.current = ""; setSuccess(true);
      } else {
        if (result.code === "password-rejected") token.current = "";
        setProblem(result.error);
      }
    } catch { if (!controller.signal.aborted) setProblem("Acceptance could not be confirmed. Try signing in to the Catalog before asking your Admin for a new invitation."); }
    finally {
      channel.postMessage("changed"); channel.close();
      submitting.current = false; if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <main className="main-content connected-sign-in"><section className="section-card">
    <h1>Accept Staff invitation</h1>
    {success ? <><p role="status">Invitation accepted. You now have Staff access.</p><Link className="button button-primary" href="/catalog">Open shared Catalog</Link></> : <>
      <p>{newAccount ? "Choose your password to accept library access. This link does not grant access until you submit." : "Sign in with the invited account's existing password to accept access."}</p>
      {problem && <p role="alert" className="error-text">{problem}</p>}
      {ready && !invitation ? <p role="alert">Open the complete invitation link from your email or Admin.</p> : <form className="edit-form" onSubmit={accept}>
        {!newAccount && <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy} /></label>}
        <label>{newAccount ? "New password" : "Password"}<input name="password" type="password" autoComplete={newAccount ? "new-password" : "current-password"} minLength={newAccount ? 12 : 1} maxLength={1024} required disabled={busy} /></label>
        {newAccount && <label>Confirm password<input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={1024} required disabled={busy} /></label>}
        <Button type="submit" disabled={busy || !ready || !invitation}>{busy ? "Accepting invitation…" : "Accept invitation"}</Button>
      </form>}
      <p><Link href="/catalog">Back to shared Catalog</Link></p>
    </>}
  </section></main>;
}
