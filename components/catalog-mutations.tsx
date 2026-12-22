"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { Book, Taxonomy } from "@/lib/prototype";

export function CatalogMutations({ book, taxonomy, onSaved }: { book?: Book; taxonomy: Taxonomy; onSaved: () => void }) {
  const [receipt, setReceipt] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<string>("");
  async function submit(event: FormEvent<HTMLFormElement>, action: string) {
    event.preventDefault(); if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/catalog/mutate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...fields, action, id: book?.id, receipt }) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error); return; }
      if (action === "history") { setHistory(JSON.stringify(result, null, 2)); return; }
      setMessage(result.replayed ? "Already saved. Copies unchanged." : "Saved to shared Catalog.");
      onSaved();
    } catch { setMessage("Save could not be confirmed. Retry with the same contribution receipt."); }
    finally { setBusy(false); }
  }
  return <section className="section-card">
    <h2>{book ? "Correct Book" : "Connected capture · sample contribution"}</h2>
    {!book && <p>Explicit fixture input: manually enter sample bibliographic text. No image extraction or Gemini call occurs. Each receipt adds one physical copy; Retry reuses that receipt.</p>}
    <form className="edit-form" onSubmit={(event) => void submit(event, book ? "correct" : "contribute")}>
      <label>Title<input name="title" required maxLength={1000} defaultValue={book?.title} /></label>
      <label>Author<input name="author" maxLength={1000} defaultValue={book?.author} /></label>
      <label>Publisher<input name="publisher" maxLength={1000} defaultValue={book?.publisher} /></label>
      {book && <label>Copies<input name="copies" type="number" min={1} step={1} required defaultValue={book.copies} /></label>}
      <label>Genre<select name="genre" defaultValue={book?.genre}>{taxonomy.map((genre) => <option key={genre.id}>{genre.name}</option>)}</select></label>
      <label>Sub-genre<select name="sub" defaultValue={book?.sub}>{taxonomy.flatMap((genre) => genre.children.map((sub) => <option key={`${genre.id}:${sub}`}>{sub}</option>))}</select></label>
      <Button disabled={busy} type="submit">{book ? "Save correction" : "Save / retry sample contribution"}</Button>
    </form>
    {!book && <Button disabled={busy} onClick={() => { setReceipt(crypto.randomUUID()); setMessage("New physical copy ready. Save to contribute once."); }}>Start another physical copy</Button>}
    {book && <form className="edit-form" onSubmit={(event) => void submit(event, "delete")}>
      <p>Delete whole record: {book.title} · {book.copies} Copies. To reduce quantity, edit Copies above.</p>
      <label>Confirm title<input name="confirmTitle" required /></label>
      <label>Confirm Copies<input name="confirmCopies" type="number" required min={1} step={1} /></label>
      <Button disabled={busy} type="submit">Delete whole record</Button>
    </form>}
    <form onSubmit={(event) => void submit(event, "history")}><Button disabled={busy} type="submit">View attributed Catalog history</Button></form>
    {message && <p role="status">{message}</p>}{history && <pre aria-label="Catalog history">{history}</pre>}
  </section>;
}
