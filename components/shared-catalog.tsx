"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpen, LogOut, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { CatalogPanel } from "./catalog-panel";
import { MembershipPanel } from "./membership-panel";
import { CatalogMutations } from "./catalog-mutations";
import { TaxonomyAdmin } from "./taxonomy-admin";
import { ConnectedExtraction } from "./connected-extraction";
import { defaultCatalogFilters, type CatalogFilters, type SharedCatalogData } from "@/lib/catalog-types";
import type { Book } from "@/lib/prototype";

type AccessProblem = { code: string; error: string };
export function SharedCatalog() {
  const [extractionIdentity,setExtractionIdentity]=useState<string|null>(null);
  const [data, setData] = useState<SharedCatalogData | null>(null);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [phase, setPhase] = useState<"loading" | "signed-out" | "ready" | "error">("loading");
  const [filters, setFilters] = useState<CatalogFilters>(defaultCatalogFilters);
  const [revision, setRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [canSignOut, setCanSignOut] = useState(false);
  const [selected, setSelected] = useState<Book | null>(null);
  const generation = useRef(0);
  const readRequest = useRef<AbortController | null>(null);
  const authRequest = useRef<AbortController | null>(null);
  const authBusy = useRef(false);
  const membershipBusy = useRef(false);
  const sessionChannel = useRef<BroadcastChannel | null>(null);
  const onMembershipBusy = useCallback((active: boolean) => {
    const wasBusy = membershipBusy.current;
    membershipBusy.current = active;
    // Revalidate after the operation without unmounting its result message.
    if (wasBusy && !active) setRevision((value) => value + 1);
  }, []);
  const invalidate = useCallback((reload = true) => {
    if(!reload)setExtractionIdentity(null);
    generation.current++;
    readRequest.current?.abort();
    setData(null); setSelected(null); setProblem(null); setPhase("loading"); setRefreshing(true);
    if (reload) setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    if (authBusy.current) return;
    const request = new AbortController();
    readRequest.current = request;
    const version = ++generation.current;
    async function read() {
      try {
        const query = new URLSearchParams({ genre: filters.genre, sub: filters.sub, search: filters.search, sort: filters.sort, page: String(filters.page) });
        const response = await fetch(`/api/catalog?${query}`, { cache: "no-store", signal: request.signal });
        const result = await response.json();
        if (version !== generation.current || request.signal.aborted) return;
        if (response.ok) {
          setData(result); setExtractionIdentity(result.member.id); setProblem(null); setPhase("ready"); setCanSignOut(true);
        } else {
          setData(null); setSelected(null);
          setPhase(response.status === 401 ? "signed-out" : "error");
          setProblem(response.status === 401 ? null : result);
          if (response.status === 401 || result.code === "not-configured") setCanSignOut(false);
          else if (response.status === 403) setCanSignOut(true);
        }
      } catch {
        if (version !== generation.current || request.signal.aborted) return;
        setData(null); setSelected(null); setExtractionIdentity(null); setPhase("error");
        setProblem({ code: "unavailable", error: "The shared Catalog could not be reached. Try again." });
      } finally { if (version === generation.current) setRefreshing(false); }
    }
    void read();
    return () => request.abort();
  }, [filters, revision]);
  useEffect(() => {
    const checkAccess = () => { if (!authBusy.current && !membershipBusy.current) invalidate(); };
    const visibility = () => { if (document.visibilityState === "visible") checkAccess(); };
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && !authBusy.current) setRevision((value) => value + 1);
    }, 30_000);
    const channel = new BroadcastChannel("lkks-session");
    sessionChannel.current = channel;
    channel.onmessage = ({ data: event }) => {
      if (event === "changing") { invalidate(false); setPhase("signed-out"); setCanSignOut(false); }
      else if (event === "changed") { setFilters(defaultCatalogFilters); invalidate(); }
    };
    window.addEventListener("focus", checkAccess);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.clearInterval(interval); channel.close();
      window.removeEventListener("focus", checkAccess);
      document.removeEventListener("visibilitychange", visibility);
      authRequest.current?.abort();
    };
  }, [invalidate]);

  async function authenticate(action: "sign-in" | "sign-out", credentials?: { email: string; password: string }) {
    if (authBusy.current) return;
    authBusy.current = true; setBusy(true); setExtractionIdentity(null); invalidate(false);
    sessionChannel.current?.postMessage("changing");
    const version = generation.current;
    const request = new AbortController(); authRequest.current = request;
    try {
      const response = await fetch(`/api/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials || {}), signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]) });
      const result = await response.json();
      if (version !== generation.current || request.signal.aborted) return;
      if (!response.ok) {
        setProblem(result); setPhase("error");
        if (action === "sign-in") setCanSignOut(false);
      } else if (action === "sign-out") {
        setCanSignOut(false); setPhase("signed-out"); setFilters(defaultCatalogFilters);
      } else { setFilters(defaultCatalogFilters); setRevision((value) => value + 1); }
    } catch {
      if (version !== generation.current || request.signal.aborted) return;
      setPhase("error");
      setProblem({ code: "unavailable", error: action === "sign-out" ? "Could not end your session. Shared data is hidden; try Sign out again." : "Sign-in could not be reached. Try again." });
    } finally {
      authBusy.current = false;
      sessionChannel.current?.postMessage("changed");
      if (!request.signal.aborted) { setBusy(false); setRefreshing(false); }
    }
  }
  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const credentials = { email: String(values.get("email") || ""), password: String(values.get("password") || "") };
    form.reset();
    void authenticate("sign-in", credentials);
  }
  function changeFilters(next: CatalogFilters) { setSelected(null); setRefreshing(true); setFilters(next); }
  const notConfigured = problem?.code === "not-configured";
  return <div className="connected-shell">
    <header className="topbar">
      <div className="breadcrumb"><BookOpen size={18} /><strong>{data?.libraryName || "LKKS Library"}</strong></div>
      <div className="button-row">
        {data && <span className="pill">Connected · {data.member.role === "admin" ? "Admin" : "Staff"}</span>}
        <Link className="button button-outline" href="/">Open demo</Link>
        {canSignOut && <Button variant="outline" disabled={busy} onClick={() => void authenticate("sign-out")}><LogOut size={16} />Sign out</Button>}
      </div>
    </header>
    <main className="main-content">
      <div className="page-heading"><div><div className="eyebrow">SHARED LIBRARY</div><h1>Shared Catalog</h1><p>{data ? `Signed in as ${data.member.email}.` : "Invitation-only email/password access for your library."}</p></div>
        {data && <Button variant="outline" disabled={refreshing} onClick={() => invalidate()}><RefreshCw size={16} />Refresh Catalog</Button>}
      </div>
      {extractionIdentity && <ConnectedExtraction key={extractionIdentity} onSaved={() => setRevision((value) => value + 1)} />}
      {problem && <p className="error-text" role="alert">{problem.error}</p>}
      {phase === "loading" && <p role="status">{busy ? "Updating your session…" : "Checking shared Catalog access…"}</p>}
      {data && phase === "ready" ? <>
        <p className="info-note">These records come from the shared database. Corrections, labelled sample contributions, Admin taxonomy changes, and automatically saved cover scans persist. Legacy imports follow in a later ticket.</p>
        <CatalogMutations taxonomy={data.taxonomy} onSaved={() => setRevision((value) => value + 1)} />
        {data.member.role === "admin" && <TaxonomyAdmin taxonomy={data.taxonomy} onSaved={() => { setFilters(defaultCatalogFilters); setRevision((value) => value + 1); }} />}
        <section className="catalog-summary" aria-label="Catalog totals">
          <div><strong>{data.totalTitles.toLocaleString()}</strong><span>catalog titles</span></div><span className="summary-divider" />
          <div><strong>{data.totalCopies.toLocaleString()}</strong><span>physical copies</span></div>
        </section>
        {refreshing && <p role="status">Updating Catalog view…</p>}
        <CatalogPanel connected data={data} taxonomy={data.taxonomy} filters={filters} onFilters={changeFilters} onBook={setSelected} />
        {data.member.role === "admin" && <MembershipPanel key={`${data.member.libraryId}:${data.member.id}`} onAccessChanged={invalidate} onBusyChange={onMembershipBusy} />}
        <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }} title="Book details" description="Correct the shared Catalog record or confirm whole-record deletion.">
          {selected && <CatalogMutations key={selected.id} book={selected} taxonomy={data.taxonomy} onSaved={() => { setSelected(null); setRevision((value) => value + 1); }} />}
          {selected && <dl className="book-details"><dt>Title</dt><dd>{selected.title}</dd><dt>Author</dt><dd>{selected.author}</dd><dt>Publisher</dt><dd>{selected.publisher}</dd><dt>Copies</dt><dd>{selected.copies}</dd><dt>Genre</dt><dd>{selected.genre}</dd><dt>Sub-genre</dt><dd>{selected.sub}</dd></dl>}
        </Dialog>
      </> : phase !== "loading" && <section className="section-card connected-sign-in">
        <h2>Sign in</h2><p>Use the account provided by your library administrator.</p>
        <form className="edit-form" onSubmit={signIn}>
          <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy || notConfigured} /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={1024} disabled={busy || notConfigured} /></label>
          <Button type="submit" disabled={busy || notConfigured}>Sign in</Button>
        </form>
        {phase === "error" && <Button variant="outline" onClick={() => invalidate()}>Retry connection</Button>}
      </section>}
    </main>
  </div>;
}
