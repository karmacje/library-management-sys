"use client";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { type Book, type Taxonomy, normalize } from "@/lib/prototype";

export function TaxonomySettings({
  taxonomy,
  books,
  onChange,
  history,
  notify,
}: {
  taxonomy: Taxonomy;
  books: Book[];
  onChange: (t: Taxonomy, b?: Book[]) => void;
  history: string[];
  notify: (s: string) => void;
}) {
  const [tab, setTab] = useState("taxonomy"),
    [name, setName] = useState(""),
    [parent, setParent] = useState(""),
    [kind, setKind] = useState<"genre" | "sub">("genre"),
    [adding, setAdding] = useState(false),
    [error, setError] = useState("");
  const [renaming, setRenaming] = useState<{
      genre: string;
      sub?: string;
      name: string;
    } | null>(null),
    [removing, setRemoving] = useState<{ genre: string; sub?: string } | null>(
      null,
    ),
    [target, setTarget] = useState(""),
    [invite, setInvite] = useState(""),
    [invitations, setInvitations] = useState<string[]>([]);
  const matches = removing
    ? books.filter(
        (b) =>
          b.genre === removing.genre &&
          (!removing.sub || b.sub === removing.sub),
      )
    : [];
  const destinations = taxonomy
    .flatMap((g) => g.children.map((s) => ({ genre: g.name, sub: s })))
    .filter(
      (x) =>
        !removing ||
        x.genre !== removing.genre ||
        (!!removing.sub && x.sub !== removing.sub),
    );
  const exists = (s: string) =>
    taxonomy.some(
      (g) =>
        normalize(g.name) === normalize(s) ||
        g.children.some((c) => normalize(c) === normalize(s)),
    );
  function add() {
    if (!name.trim()) {
      setError("Enter a category name.");
      return;
    }
    if (exists(name)) {
      setError("Category names must be unique, ignoring case.");
      return;
    }
    if (kind === "genre" && exists("General " + name.trim())) {
      setError(
        "The automatic General sub-genre would duplicate an existing category. Choose another genre name.",
      );
      return;
    }
    if (kind === "genre")
      onChange([
        ...taxonomy,
        {
          id: crypto.randomUUID(),
          name: name.trim(),
          children: ["General " + name.trim()],
        },
      ]);
    else
      onChange(
        taxonomy.map((g) =>
          g.id === parent
            ? { ...g, children: [...g.children, name.trim()] }
            : g,
        ),
      );
    setAdding(false);
    setName("");
    notify("Category added. Existing books were not reclassified.");
  }
  function rename() {
    if (!renaming) return;
    const original = renaming.sub || renaming.genre;
    if (
      !renaming.name.trim() ||
      (normalize(renaming.name) !== normalize(original) &&
        exists(renaming.name))
    ) {
      setError("Enter a unique, non-empty category name.");
      return;
    }
    const next = renaming.name.trim();
    onChange(
      taxonomy.map((g) =>
        g.name === renaming.genre
          ? renaming.sub
            ? {
                ...g,
                children: g.children.map((s) =>
                  s === renaming.sub ? next : s,
                ),
              }
            : { ...g, name: next }
          : g,
      ),
      books.map((b) =>
        b.genre === renaming.genre && (!renaming.sub || b.sub === renaming.sub)
          ? { ...b, ...(renaming.sub ? { sub: next } : { genre: next }) }
          : b,
      ),
    );
    setRenaming(null);
    notify("Category renamed without an AI call.");
  }
  function remove() {
    if (!removing) return;
    if (matches.length && !target) {
      setError("Choose where affected books should go.");
      return;
    }
    const old = taxonomy.find((g) => g.name === removing.genre);
    if (removing.sub && old?.children.length === 1) {
      setError("Keep at least one sub-genre per primary genre.");
      return;
    }
    if (!removing.sub && taxonomy.length === 1) {
      setError("Keep at least one primary genre.");
      return;
    }
    const [genre, sub] = target.split("|||");
    onChange(
      removing.sub
        ? taxonomy.map((g) =>
            g.name === removing.genre
              ? { ...g, children: g.children.filter((s) => s !== removing.sub) }
              : g,
          )
        : taxonomy.filter((g) => g.name !== removing.genre),
      books.map((b) =>
        matches.some((m) => m.id === b.id) ? { ...b, genre, sub } : b,
      ),
    );
    setRemoving(null);
    notify("Category removed. Affected books were reassigned.");
  }
  function reorder(index: number, delta: number) {
    const next = [...taxonomy],
      swap = index + delta;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    onChange(next);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A LIBRARY THAT FITS YOUR SHELVES</div>
          <h1>
            Settings<span className="heading-dot">.</span>
          </h1>
          <p>Shape your categories and keep the workspace in order.</p>
        </div>
        <span className="pill">
          <ShieldCheck size={13} />
          Admin preview
        </span>
      </div>
      <div className="settings-tabs">
        {[
          { id: "taxonomy", label: "Genres & sub-genres", icon: Settings2 },
          { id: "members", label: "Library staff", icon: Users },
          { id: "activity", label: "Activity", icon: Check },
        ].map((t) => (
          <button
            key={t.id}
            aria-pressed={tab === t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={16} />
            {t.label}
          </button>
        ))}
      </div>
      {tab === "taxonomy" && (
        <>
          <div className="section-heading standalone">
            <div>
              <h2>Your taxonomy</h2>
              <p>
                Categories guide AI classification and your library navigation.
              </p>
            </div>
            <Button
              onClick={() => {
                setKind("genre");
                setName("");
                setError("");
                setAdding(true);
              }}
            >
              <Plus size={16} />
              Add genre
            </Button>
          </div>
          <div className="taxonomy-grid">
            {taxonomy.map((g, index) => (
              <section className="section-card taxonomy-card" key={g.id}>
                <div className="taxonomy-heading">
                  <div>
                    <span className="eyebrow">PRIMARY GENRE</span>
                    <button
                      className="taxonomy-name"
                      onClick={() => {
                        setRenaming({ genre: g.name, name: g.name });
                        setError("");
                      }}
                    >
                      {g.name}
                    </button>
                    <small>
                      {books.filter((b) => b.genre === g.name).length} titles ·{" "}
                      {g.children.length} sub-genres
                    </small>
                  </div>
                  <div className="tiny-actions">
                    <button
                      aria-label={`Move ${g.name} up`}
                      disabled={index === 0}
                      onClick={() => reorder(index, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      aria-label={`Move ${g.name} down`}
                      disabled={index === taxonomy.length - 1}
                      onClick={() => reorder(index, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      aria-label={`Delete ${g.name}`}
                      onClick={() => {
                        setRemoving({ genre: g.name });
                        setTarget("");
                        setError("");
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="taxonomy-children">
                  {g.children.map((s, i) => (
                    <div key={s}>
                      <span className="child-index">{i + 1}</span>
                      <button
                        className="child-name"
                        onClick={() => {
                          setRenaming({ genre: g.name, sub: s, name: s });
                          setError("");
                        }}
                      >
                        {s}
                      </button>
                      <span className="child-count">
                        {
                          books.filter((b) => b.genre === g.name && b.sub === s)
                            .length
                        }
                      </span>
                      <div className="tiny-actions">
                        <button
                          aria-label={`Move ${s} up`}
                          disabled={i === 0}
                          onClick={() => {
                            const children = [...g.children];
                            [children[i - 1], children[i]] = [
                              children[i],
                              children[i - 1],
                            ];
                            onChange(
                              taxonomy.map((item) =>
                                item.id === g.id ? { ...item, children } : item,
                              ),
                            );
                          }}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          aria-label={`Move ${s} down`}
                          disabled={i === g.children.length - 1}
                          onClick={() => {
                            const children = [...g.children];
                            [children[i + 1], children[i]] = [
                              children[i],
                              children[i + 1],
                            ];
                            onChange(
                              taxonomy.map((item) =>
                                item.id === g.id ? { ...item, children } : item,
                              ),
                            );
                          }}
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>
                      <button
                        className="child-remove"
                        aria-label={`Delete ${s}`}
                        onClick={() => {
                          setRemoving({ genre: g.name, sub: s });
                          setTarget("");
                          setError("");
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setKind("sub");
                    setParent(g.id);
                    setName("");
                    setError("");
                    setAdding(true);
                  }}
                >
                  <Plus size={14} />
                  Add sub-genre
                </Button>
              </section>
            ))}
          </div>
          <p className="quiet-warning">
            Click a category name to rename it. Deleting an occupied category
            requires reassignment. Changes never automatically reclassify
            existing books.
          </p>
        </>
      )}
      {tab === "members" && (
        <section className="section-card">
          <div className="section-heading">
            <div>
              <h2>One library. Your people.</h2>
              <p>
                Invitation-only access. These account controls are previews, not
                real invitations.
              </p>
            </div>
            <span className="pill">Supabase not connected</span>
          </div>
          <div className="staff-row">
            <span className="avatar">AL</span>
            <div>
              <strong>Admin Librarian</strong>
              <p>admin@lkks.demo</p>
            </div>
            <span className="status-pill green">Admin</span>
          </div>
          {invitations.map((email) => (
            <div className="staff-row" key={email}>
              <span className="avatar">ST</span>
              <div>
                <strong>{email}</strong>
                <p>Preview invitation — not sent</p>
              </div>
              <span className="status-pill muted">Staff</span>
            </div>
          ))}
          <form
            className="invite-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (invitations.includes(invite)) {
                notify("This email already has a preview invitation.");
                return;
              }
              setInvitations((v) => [...v, invite]);
              setInvite("");
              notify("Preview invitation added. No email was sent.");
            }}
          >
            <label>
              Staff email
              <input
                type="email"
                required
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                placeholder="librarian@school.edu"
              />
            </label>
            <Button type="submit">
              <Plus size={15} />
              Preview invitation
            </Button>
          </form>
        </section>
      )}
      {tab === "activity" && (
        <section className="section-card">
          <div className="section-heading">
            <div>
              <h2>Session activity</h2>
              <p>Preview of attributed corrections and processing events.</p>
            </div>
          </div>
          {!history.length ? (
            <p className="note">
              No activity yet. Process a demo batch or correct a catalog record
              to see events here.
            </p>
          ) : (
            <ul className="activity-list">
              {history.map((h, i) => (
                <li key={`${h}-${i}`}>
                  <Check size={15} />
                  {h}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <Dialog
        open={adding}
        onOpenChange={setAdding}
        title={`Add ${kind === "genre" ? "genre" : "sub-genre"}`}
        description={
          kind === "genre"
            ? "A new genre starts with a General sub-genre, so classification always has a valid destination."
            : "Add a specific category under this primary genre."
        }
      >
        <form
          className="edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label>
            Category name
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button type="submit">
              Add category
              <Plus size={15} />
            </Button>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={!!renaming}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
        title="Rename category"
        description="Linked books will show the new name; their assignment stays the same."
      >
        {renaming && (
          <form
            className="edit-form"
            onSubmit={(e) => {
              e.preventDefault();
              rename();
            }}
          >
            <label>
              Category name
              <input
                autoFocus
                value={renaming.name}
                onChange={(e) =>
                  setRenaming({ ...renaming, name: e.target.value })
                }
                required
              />
            </label>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <Button type="submit">
                Save name
                <Check size={15} />
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove category"
        description={`${matches.length} catalog titles use “${removing?.sub || removing?.genre || ""}”. Reassign affected books before removing it.`}
      >
        {matches.length > 0 && (
          <label className="field-label">
            Move affected books to
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose a replacement…</option>
              {destinations.map((d) => (
                <option
                  key={`${d.genre}-${d.sub}`}
                  value={`${d.genre}|||${d.sub}`}
                >
                  {d.genre} / {d.sub}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={remove}>
            <Trash2 size={15} />
            Remove category
          </Button>
        </div>
      </Dialog>
    </>
  );
}
