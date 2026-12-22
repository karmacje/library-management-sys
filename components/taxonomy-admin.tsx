"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { Taxonomy } from "@/lib/prototype";
export function TaxonomyAdmin({ taxonomy, onSaved }: { taxonomy: Taxonomy; onSaved: () => void }) {
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true);
    try {
      const response = await fetch("/api/taxonomy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      const result = await response.json(); setMessage(response.ok ? "Taxonomy saved." : result.error);
      if (response.ok) onSaved();
    } catch { setMessage("Taxonomy save could not be confirmed. Refresh before retrying."); }
    finally { setBusy(false); }
  }
  return <section className="section-card" aria-label="Taxonomy settings"><h2>Taxonomy settings</h2><p>Admin changes persist. Renames keep assignments. Occupied deletion requires a replacement. No AI calls occur.</p>
    <form className="edit-form" onSubmit={(event) => void save(event)}>
      <label>Taxonomy action<select name="action"><option value="addGenre">Add primary genre</option><option value="renameGenre">Rename primary genre</option><option value="moveGenre">Move primary genre first</option><option value="deleteGenre">Delete primary genre</option><option value="addSub">Add sub-genre</option><option value="renameSub">Rename sub-genre</option><option value="moveSub">Move sub-genre first</option><option value="deleteSub">Delete sub-genre</option></select></label>
      <label>Target genre<select name="genreId">{taxonomy.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>Target or initial sub-genre<input name="subName" maxLength={120} /></label>
      <label>New category name<input name="name" maxLength={120} /></label>
      <label>Replacement genre<select name="replacementGenreId"><option value="">Choose replacement</option>{taxonomy.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>Replacement sub-genre<input name="replacementSub" maxLength={120} /></label>
      <Button type="submit" disabled={busy}>Save taxonomy change</Button>
    </form>{message && <p role="status">{message}</p>}
  </section>;
}
