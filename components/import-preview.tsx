"use client";
import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCheck,
  FileSpreadsheet,
  FolderOpen,
  Info,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  type Book,
  type Taxonomy,
  type ImportRow,
  sampleImport,
  keyOf,
  download,
} from "@/lib/prototype";

export function ImportPreview({
  taxonomy,
  books,
  onImport,
  isImported,
  notify,
}: {
  taxonomy: Taxonomy;
  books: Book[];
  onImport: (source: string, b: Book[]) => void;
  isImported: (source: string) => boolean;
  notify: (m: string) => void;
}) {
  const [rows, setRows] = useState<ImportRow[]>([]),
    [defaultCopies, setDefaultCopies] = useState(1),
    [approveMissing, setApproveMissing] = useState(false),
    [done, setDone] = useState(false);
  const source = "lkks-workbook-fixture";
  const fileName = "LKKS Library Books.xlsx · structure fixture";
  const validTitle = rows.filter((r) => r.title.trim());
  const missing = validTitle.filter((r) => !r.copies.trim());
  const placeholders = rows.filter(
    (r) => !r.title.trim() && !r.author.trim() && !r.publisher.trim(),
  );
  const invalid = rows.filter(
    (r) =>
      (!r.title.trim() &&
        (r.author.trim() || r.publisher.trim() || r.copies.trim())) ||
      (r.title.trim() &&
        r.copies.trim() &&
        (!Number.isInteger(Number(r.copies)) || Number(r.copies) < 1)),
  );
  const unmapped = validTitle.filter(
    (r) =>
      !taxonomy.some((g) => g.name === r.genre && g.children.includes(r.sub)),
  );
  const ready = validTitle.filter((r) => !invalid.includes(r));
  const matches = ready.filter((r) =>
    books.some((b) => keyOf(b) === keyOf(r)),
  ).length;
  const conflicts = ready.filter(
    (row) =>
      !books.some((book) => keyOf(book) === keyOf(row)) &&
      ready.some(
        (other) =>
          keyOf(other) === keyOf(row) &&
          (row.genre !== other.genre || row.sub !== other.sub),
      ),
  );
  const disabled =
    !ready.length ||
    !!invalid.length ||
    !!unmapped.length ||
    !!conflicts.length ||
    (missing.length > 0 && !approveMissing) ||
    !Number.isInteger(defaultCopies) ||
    defaultCopies < 1 ||
    done;
  const groups = [...new Set(rows.map((r) => r.genre + "|||" + r.sub))];
  function loadSample() {
    setRows(sampleImport.map((r) => ({ ...r })));
    setDone(isImported("lkks-workbook-fixture"));
    setApproveMissing(false);
  }
  function changeMapping(group: string, target: string) {
    const [oldGenre, oldSub] = group.split("|||");
    const [genre, sub] = target.split("|||");
    setRows((current) =>
      current.map((r) =>
        r.genre === oldGenre && r.sub === oldSub ? { ...r, genre, sub } : r,
      ),
    );
    setDone(isImported(source));
  }
  function commit() {
    if (disabled || isImported(source)) return;
    const items = ready.map((r, i) => ({
      id: `import-${crypto.randomUUID()}-${i}`,
      title: r.title.trim(),
      author: r.author.trim(),
      publisher: r.publisher.trim(),
      copies: r.copies.trim() ? Number(r.copies) : defaultCopies,
      genre: r.genre,
      sub: r.sub,
    }));
    onImport(source, items);
    setDone(true);
    notify(
      `Added ${items.length} valid source rows to this session. Repeating this import is blocked in the preview.`,
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MAKE ROOM FOR YOUR EXISTING COLLECTION</div>
          <h1>
            Import books<span className="heading-dot">.</span>
          </h1>
          <p>Bring your spreadsheets into one organized catalog.</p>
        </div>
        <span className="pill">
          <FileSpreadsheet size={13} />
          CSV / Excel preview
        </span>
      </div>
      <div className="import-steps">
        <span className={rows.length ? "complete" : "active"}>
          <b>{rows.length ? <Check size={13} /> : 1}</b>Choose source
        </span>
        <div />
        <span className={rows.length && !done ? "active" : ""}>
          <b>2</b>Review & map
        </span>
        <div />
        <span className={done ? "active" : ""}>
          <b>{done ? <Check size={13} /> : 3}</b>Add to catalog
        </span>
      </div>
      <section className="section-card import-source">
        <span className="large-icon">
          <FileSpreadsheet size={29} />
        </span>
        <div>
          <h2>Your books already have a story.</h2>
          <p>
            Preview the side-by-side category tables from your existing LKKS
            workbook.
          </p>
          <small>
            11 category blocks · 3 primary genres · ID-only placeholders skipped
          </small>
        </div>
        <div className="button-row">
          <Button onClick={loadSample}>
            <FolderOpen size={16} />
            Load workbook fixture
          </Button>
        </div>
      </section>
      <div className="info-note">
        <Info size={17} />
        <p>
          This prototype demonstrates category mapping with fixture rows only.
          Real CSV/Excel file parsing, 500-row commits, and cloud resume will be
          connected during integration. No source file is read or uploaded here.
        </p>
      </div>
      {!rows.length ? (
        <section className="section-card import-outline">
          <h3>Designed for your workbook</h3>
          <div className="workbook-blocks">
            {taxonomy.map((g) => (
              <div key={g.id}>
                <span className="genre-label">{g.name}</span>
                <strong>{g.children.length} category blocks</strong>
                <p>BOOK ID · BOOK TITLE · AUTHOR · PUBLISHER · COPIES</p>
              </div>
            ))}
          </div>
          <p className="note">
            Source ranges contain pre-numbered blank rows. The importer counts
            real book records, not spreadsheet row positions.
          </p>
        </section>
      ) : (
        <>
          <div className="import-file-line">
            <FileSpreadsheet size={17} />
            <strong>{fileName}</strong>
            <span>
              {rows.length.toLocaleString()} source rows in this preview
            </span>
          </div>
          <div className="import-stats">
            <div>
              <strong>{ready.length}</strong>
              <span>valid book rows</span>
            </div>
            <div>
              <strong>{placeholders.length}</strong>
              <span>empty / ID-only rows</span>
            </div>
            <div>
              <strong>{missing.length}</strong>
              <span>missing copies</span>
            </div>
            <div>
              <strong>{matches}</strong>
              <span>existing title matches</span>
            </div>
          </div>
          <section className="section-card">
            <div className="section-heading">
              <div>
                <h2>Map your categories</h2>
                <p>
                  Preserve the organization you already have. No AI
                  reclassification.
                </p>
              </div>
              <span className="pill">Admin review</span>
            </div>
            <div className="mapping-list">
              {groups.map((group) => {
                const [genre, sub] = group.split("|||");
                const valid = taxonomy.some(
                  (g) => g.name === genre && g.children.includes(sub),
                );
                return (
                  <div key={group}>
                    <div>
                      <strong>{sub || "No sub-genre supplied"}</strong>
                      <small>{genre || "No genre supplied"}</small>
                    </div>
                    <ArrowRight size={16} />
                    <select
                      aria-label={`Map ${sub || genre || "unmapped rows"}`}
                      value={valid ? group : ""}
                      onChange={(e) => changeMapping(group, e.target.value)}
                    >
                      <option value="" disabled>
                        Choose a destination…
                      </option>
                      {taxonomy.map((g) => (
                        <optgroup key={g.id} label={g.name}>
                          {g.children.map((s) => (
                            <option key={s} value={`${g.name}|||${s}`}>
                              {g.name} / {s}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>
          {missing.length > 0 && (
            <section className="missing-copies">
              <div>
                <h3>
                  {missing.length}{" "}
                  {missing.length === 1 ? "row has" : "rows have"} no copies
                  value
                </h3>
                <p>
                  We won’t invent inventory quantities. Choose a default and
                  explicitly approve it.
                </p>
              </div>
              <label className="default-quantity">
                Default copies
                <input
                  aria-label="Default copies for blank quantities"
                  type="number"
                  min={1}
                  step={1}
                  value={defaultCopies}
                  onChange={(e) => {
                    setDefaultCopies(Number(e.target.value));
                    setApproveMissing(false);
                  }}
                />
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={approveMissing}
                  onChange={(e) => setApproveMissing(e.target.checked)}
                />
                Apply {defaultCopies || "a valid quantity"} to these{" "}
                {missing.length} rows
              </label>
            </section>
          )}
          <section className="section-card import-table">
            <div className="section-heading">
              <div>
                <h2>Review source rows</h2>
                <p>
                  Blank optional metadata stays blank. Existing matches add
                  their supplied copies.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  download(
                    "import-review.csv",
                    "source,title,status\r\n" +
                      rows
                        .map((r) =>
                          [
                            r.source,
                            r.title,
                            !r.title
                              ? "Skipped / needs title"
                              : invalid.includes(r)
                                ? "Invalid copies"
                                : !r.copies
                                  ? "Needs copy default"
                                  : "Ready",
                          ]
                            .map((v) => '"' + v.replace(/"/g, '""') + '"')
                            .join(","),
                        )
                        .join("\r\n"),
                    "text/csv",
                  )
                }
              >
                <ArrowDownToLine size={14} />
                Review report
              </Button>
            </div>
            <div className="table-scroll">
              <table className="book-table">
                <thead>
                  <tr>
                    <th>TITLE / SOURCE</th>
                    <th>AUTHOR</th>
                    <th>PUBLISHER</th>
                    <th>COPIES</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 12).map((r, i) => (
                    <tr key={`${r.source}-${i}`}>
                      <td>
                        <strong>{r.title || "ID-only / empty row"}</strong>
                        <span className="author">{r.source}</span>
                      </td>
                      <td>{r.author}</td>
                      <td>{r.publisher}</td>
                      <td>
                        {r.copies ||
                          (!r.title
                            ? ""
                            : approveMissing
                              ? `${defaultCopies} (approved)`
                              : "—")}
                      </td>
                      <td>
                        <span
                          className={`status-pill ${!r.title ? "muted" : invalid.includes(r) ? "amber" : "green"}`}
                        >
                          {!r.title
                            ? "Skip"
                            : invalid.includes(r)
                              ? "Invalid count"
                              : !r.copies && !approveMissing
                                ? "Needs default"
                                : "Ready"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 12 && (
              <p className="note">
                Showing the first 12 source rows. Summary counts include all
                rows.
              </p>
            )}
          </section>
          {!!conflicts.length && (
            <p className="error-text" role="alert">
              {conflicts.length} new source rows match the same book but have
              conflicting categories. Map them to one destination before
              importing.
            </p>
          )}
          {!!invalid.length && (
            <p className="error-text" role="alert">
              {invalid.length} rows need a title or valid whole-number copy
              count. Correct the source file and reload before importing.
            </p>
          )}
          <div className="import-commit">
            <div>
              <strong>
                {done
                  ? "Preview import complete"
                  : `${ready.length} book rows ready for your catalog`}
              </strong>
              <p>
                {done
                  ? "These source rows cannot be counted twice in this preview session."
                  : "Empty rows are skipped. No Gemini tokens are used."}
              </p>
            </div>
            <Button disabled={disabled} onClick={commit}>
              {done ? <CheckCheck size={16} /> : <ArrowRight size={16} />}{" "}
              {done ? "Added to session catalog" : "Confirm preview import"}
            </Button>
          </div>
        </>
      )}
    </>
  );
}
