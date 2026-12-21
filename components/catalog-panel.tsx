"use client";

import { ArrowDownToLine, ChevronLeft, ChevronRight, FolderOpen, LayoutGrid, MoreHorizontal, Search, X } from "lucide-react";
import { Button } from "./ui/button";
import type { Book, Taxonomy } from "@/lib/prototype";
import type { CatalogFilters, CatalogPageData } from "@/lib/catalog-types";

// The approved navigation/table is shared by the demo and connected reader.
// Mutation/export controls are supplied only by the mode implementing them.
export function CatalogPanel({ data, taxonomy, filters, onFilters, onBook, onExport, connected = false }: {
  data: CatalogPageData; taxonomy: Taxonomy; filters: CatalogFilters;
  onFilters: (filters: CatalogFilters) => void;
  onBook: (book: Book) => void; onExport?: () => void; connected?: boolean;
}) {
  const { genre, sub, search, sort } = filters;
  const safePage = data.page, maxPages = data.maxPages;
  function update(next: Partial<CatalogFilters>) { onFilters({ ...filters, ...next, page: next.page ?? 1 }); }
  return (
              <section className="catalog-panel">
                <div className="genre-tabs" aria-label="Primary genres">
                  {["All Books", ...taxonomy.map((g) => g.name)].map((g) => (
                    <button
                      key={g}
                      aria-pressed={genre === g}
                      className={genre === g ? "active" : ""}
                      onClick={() => {
                        update({ genre: g, sub: "" });
                      }}
                    >
                      {g === "All Books" && <LayoutGrid size={15} />}
                      <span>{g}</span>
                      <b>
                        {g === "All Books" ? data.totalTitles : data.genreCounts[g] || 0}
                      </b>
                    </button>
                  ))}
                </div>
                <div className="subgenre-tabs" aria-label="Sub-genres">
                  {genre === "All Books" ? (
                    <span>
                      <FolderOpen size={14} /> All genres{" "}
                      <ChevronRight size={12} /> All sub-genres
                    </span>
                  ) : (
                    [
                      "",
                      ...(taxonomy.find((g) => g.name === genre)?.children ||
                        []),
                    ].map((s) => (
                      <button
                        key={s}
                        aria-pressed={sub === s}
                        className={sub === s ? "active" : ""}
                        onClick={() => {
                          update({ sub: s });
                        }}
                      >
                        {s || `All ${genre}`}
                        <small>
                          {s ? data.subCounts[s] || 0 : data.genreCounts[genre] || 0}
                        </small>
                      </button>
                    ))
                  )}
                </div>
                <div className="catalog-toolbar">
                  <label className="search-field">
                    <Search size={17} />
                    {/* iOS Chrome autofill adds __gCrUniqueID before hydration. */}
                    <input
                      suppressHydrationWarning
                      aria-label="Search catalog"
                      placeholder="Search title, author, or publisher…"
                      value={search}
                      onChange={(e) => {
                        update({ search: e.target.value });
                      }}
                    />
                    {search && (
                      <button
                        aria-label="Clear search"
                        onClick={() => update({ search: "" })}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </label>
                  <div className="toolbar-right">
                    <label className="sort-label">
                      Sort by{" "}
                      {/* Same browser-injected attribute as the search input. */}
                      <select
                        suppressHydrationWarning
                        aria-label="Sort books"
                        value={sort}
                        onChange={(e) => {
                          update({ sort: e.target.value });
                        }}
                      >
                        <option value="title">Title A–Z</option>
                        <option value="copies">Most copies</option>
                      </select>
                    </label>
                    {onExport && <Button variant="outline" size="sm" onClick={onExport}>
                      <ArrowDownToLine size={15} /> Export CSV
                    </Button>}
                  </div>
                </div>
                <div className="results-label">
                  <span>
                    {genre}
                    {sub && ` / ${sub}`}
                    <span className="result-separator">/</span>
                    <strong>{data.matchedTitles} titles</strong>
                  </span>
                  <span>
                    {data.matchedCopies} copies in this
                    view
                  </span>
                </div>
                <div className="table-scroll">
                  <table className="book-table">
                    <thead>
                      <tr>
                        <th className="row-number">#</th>
                        <th>BOOK TITLE / AUTHOR</th>
                        <th>PUBLISHER</th>
                        <th className="number">COPIES</th>
                        <th>GENRE / SUB-GENRE</th>
                        <th>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.books.map((b, i) => (
                        <tr key={b.id}>
                          <td className="row-number">
                            {String((safePage - 1) * 8 + i + 1).padStart(
                              2,
                              "0",
                            )}
                          </td>
                          <td>
                            <button
                              className="book-link"
                              onClick={() => onBook(b)}
                            >
                              {b.title}
                            </button>
                            <span className="author">{b.author}</span>
                          </td>
                          <td className="publisher">{b.publisher}</td>
                          <td className="number">
                            <span className="copy-count">{b.copies}</span>
                          </td>
                          <td>
                            <span
                              className={`genre-label genre-${taxonomy.findIndex((g) => g.name === b.genre) % 3}`}
                            >
                              {b.genre}
                            </span>
                            <span className="subcategory">{b.sub}</span>
                          </td>
                          <td>
                            <button
                              className="icon-button"
                              aria-label={`${connected ? "View" : "Edit"} ${b.title}`}
                              onClick={() => onBook(b)}
                            >
                              <MoreHorizontal size={17} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!data.matchedTitles && (
                  <div className="empty-state">
                    <Search size={28} />
                    <h3>No books found</h3>
                    <p>Try another search or choose a different category.</p>
                    <Button
                      variant="outline"
                      onClick={() => {
                        update({ search: "", genre: "All Books", sub: "" });
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                )}
                <div className="table-footer">
                  <span>
                    {data.matchedTitles
                      ? `Showing ${(safePage - 1) * 8 + 1}–${Math.min(safePage * 8, data.matchedTitles)} of ${data.matchedTitles} titles`
                      : "0 titles"}
                    <span className="footer-note"> · {connected ? "Shared Catalog" : "Sample catalog"}</span>
                  </span>
                  <div className="pagination">
                    <button
                      aria-label="Previous page"
                      disabled={safePage === 1}
                      onClick={() => update({ page: safePage - 1 })}
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <span>
                      {safePage} / {maxPages}
                    </span>
                    <button
                      aria-label="Next page"
                      disabled={safePage === maxPages}
                      onClick={() => update({ page: safePage + 1 })}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </section>
  );
}
