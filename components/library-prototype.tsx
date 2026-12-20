"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Copy,
  FileSpreadsheet,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  Library,
  LoaderCircle,
  LogOut,
  Menu,
  MoreHorizontal,
  Plus,
  ScanLine,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  TriangleAlert,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { ImportPreview } from "./import-preview";
import { createDemoOperations } from "@/lib/demo-operations";
import { useDemoProcessing } from "./use-demo-processing";
import { useCoverCamera } from "./use-cover-camera";
import { TaxonomySettings } from "./taxonomy-settings";
import {
  type Book,
  type Taxonomy,
  initialBooks,
  initialTaxonomy,
  mergeBooks,
  csvOf,
  textOf,
  download,
} from "@/lib/prototype";

type View = "library" | "scan" | "attention" | "import" | "settings";
const navigation = [
  { id: "scan" as const, label: "Scan books", icon: ScanLine },
  { id: "library" as const, label: "Library", icon: Library },
  { id: "attention" as const, label: "Needs Attention", icon: TriangleAlert },
  { id: "import" as const, label: "Import books", icon: FileSpreadsheet },
  { id: "settings" as const, label: "Settings", icon: Settings2 },
];
const sample = (index: number, id: string): Book => ({
  ...initialBooks[index % initialBooks.length],
  id,
  copies: 1,
});

export function LibraryPrototype() {
  const [operations] = useState(createDemoOperations);
  const [view, setView] = useState<View>("library");
  const [books, setBooks] = useState<Book[]>(initialBooks);
  const [taxonomy, setTaxonomy] = useState<Taxonomy>(initialTaxonomy);
  const [history, setHistory] = useState<string[]>([]);
  const processing = useDemoProcessing({
    books, taxonomy, onBooks: setBooks, release, notify,
    onSaved: (count) => setHistory((h) => [`Saved ${count} simulated scans · ${new Date().toLocaleTimeString()}`, ...h]),
  });
  const { queue, setQueue, queueRef, running, paused, stage, progress, total, process } = processing;
  const { camera, cameraReady, cameraError, cameraReplacement, capturing, video, startCamera, closeCamera, capture } =
    useCoverCamera(addFiles, queue.length + 1);
  const [genre, setGenre] = useState("All Books"),
    [sub, setSub] = useState(""),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("title"),
    [page, setPage] = useState(1);
  const [preparingImages, setPreparingImages] = useState(0);
  const [editMode, setEditMode] = useState<"text" | "category">("text");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null),
    [editQueueId, setEditQueueId] = useState<string | null>(null),
    [deleteConfirm, setDeleteConfirm] = useState(false),
    [formError, setFormError] = useState("");
  const [toast, setToast] = useState(""),
    [mobileMenu, setMobileMenu] = useState(false);
  const [login, setLogin] = useState(false),
    [signedIn, setSignedIn] = useState(true),
    [loginEmail, setLoginEmail] = useState("admin@lkks.demo");
  const fileInput = useRef<HTMLInputElement>(null),
    replacementInput = useRef<HTMLInputElement>(null),
    replacementTarget = useRef<string | null>(null),
    importedSources = useRef(new Set<string>()),
    urls = useRef(new Set<string>()),
    mounted = useRef(true),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attention = queue.filter((q) => q.status === "attention");
  const pending = queue.filter((q) => q.status === "queued");
  const filtered = books
    .filter(
      (b) =>
        (genre === "All Books" || b.genre === genre) &&
        (!sub || b.sub === sub) &&
        [b.title, b.author, b.publisher].some((v) =>
          v.toLowerCase().includes(search.toLowerCase()),
        ),
    )
    .sort((a, b) =>
      sort === "copies" ? b.copies - a.copies : a.title.localeCompare(b.title),
    );
  const maxPages = Math.max(1, Math.ceil(filtered.length / 8)),
    safePage = Math.min(page, maxPages),
    visible = filtered.slice((safePage - 1) * 8, safePage * 8);
  const copies = books.reduce((s, b) => s + b.copies, 0);
  function notify(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }
  function navigate(next: View) {
    setView(next);
    setMobileMenu(false);
  }
  useEffect(() => {
    mounted.current = true;
    const imageURLs = urls.current;
    return () => {
      mounted.current = false;
      imageURLs.forEach((url) => URL.revokeObjectURL(url));
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (preparingImages > 0 || queueRef.current.some((q) => q.status !== "saved"))
        e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [queueRef, preparingImages]);
  function release(id: string) {
    const item = queueRef.current.find((q) => q.id === id);
    if (item?.preview) {
      URL.revokeObjectURL(item.preview);
      urls.current.delete(item.preview);
    }
  }
  function addSamples() {
    const now = crypto.randomUUID();
    const indexes = [0, 0, 6, 9, 3, 5, 2, 8];
    setQueue((q) => [
      ...q,
      ...indexes.map((n, i) => {
        const id = `${now}-${i}`;
        return {
          id,
          label:
            i === 5
              ? "Unclear cover · correction example"
              : i === 7
                ? "The Secret Garden"
                : initialBooks[n].title,
          book:
            i === 7
              ? {
                  ...sample(n, id),
                  title: "The Secret Garden",
                  author: "Frances Hodgson Burnett",
                  publisher: "Puffin",
                  sub: "Children’s Fiction",
                }
              : sample(n, id),
          status: "queued" as const,
          ...(i === 5
            ? {
                issue:
                  "Title could not be read confidently. Correct it to continue.",
              }
            : {}),
        };
      }),
    ]);
    notify(
      "8 sample covers added. Two copies of Dune demonstrate automatic merging.",
    );
  }
  function addExceptionSamples() {
    const fixtures = [
      { title: "Café Astronomy", preset: "low-confidence" as const },
      { title: "Unreadable cover", preset: "unreadable" as const },
      { title: "Desk photo", preset: "non-book" as const },
      { title: "Island Stories", preset: "category-error" as const },
      { title: "Blank Metadata Book", preset: "normal" as const },
    ];
    setQueue((items) => [...items, ...fixtures.map((fixture) => {
      const id = crypto.randomUUID();
      return { id, label: fixture.title, preset: fixture.preset, book: { ...sample(0, id), title: fixture.title, author: "", publisher: "" }, status: "queued" as const };
    })]);
    notify("5 exception-demo covers added. Scenarios are simulated, not measured AI results.");
  }
  function canReplace(id: string) {
    const item = queueRef.current.find((entry) => entry.id === id);
    return !!item && (item.status === "attention" || (item.status === "queued" && !processing.isActive(id)));
  }
  function replaceCover(id: string, cameraInput = false) {
    if (!canReplace(id)) return;
    if (cameraInput) {
      void startCamera(id);
    } else {
      replacementTarget.current = id;
      replacementInput.current?.click();
    }
  }
  async function addFiles(files: FileList | File[], replaceId?: string, isCurrent: () => boolean = () => true) {
    if (replaceId && !canReplace(replaceId)) return;
    const accepted = Array.from(files).filter((f) =>
      ["image/jpeg", "image/png", "image/webp"].includes(f.type),
    );
    if (!accepted.length) {
      notify("Choose JPG, PNG, or WebP cover images.");
      return;
    }
    setPreparingImages((count) => count + 1);
    try {
      let prepared = 0;
      for (const file of replaceId ? accepted.slice(0, 1) : accepted) {
        if (file.size > 25 * 1024 * 1024) {
          notify(`${file.name} exceeds the 25 MB prototype limit.`);
          continue;
        }
        try {
          const bitmap = await createImageBitmap(file);
          if (!mounted.current || !isCurrent()) { bitmap.close(); return; }
          const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          try {
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Cannot prepare image");
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          } finally { bitmap.close(); }
          const blob = await new Promise<Blob | null>((r) =>
            canvas.toBlob(r, "image/jpeg", 0.82),
          );
          if (!mounted.current || !isCurrent()) return;
          if (!blob) throw new Error("Cannot prepare image");
          if (replaceId && !canReplace(replaceId)) {
            notify("That cover is already processing or was removed. Its replacement was not staged.");
            return;
          }
          const url = URL.createObjectURL(blob);
          urls.current.add(url);
          const id = crypto.randomUUID();
          const item = {
            id, label: file.name, preview: url,
            book: { ...sample(0, id), title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " "), author: "", publisher: "" },
            status: "queued" as const,
          };
          if (replaceId) {
            release(replaceId);
            setQueue((q) => q.map((previous) => previous.id === replaceId ? item : previous));
          } else setQueue((q) => [...q, item]);
          prepared++;
        } catch {
          if (mounted.current) notify(`Could not prepare ${file.name}. Try another image.`);
        }
      }
      if (prepared) {
        notify(replaceId
          ? "Only the selected cover was replaced. Start Processing to extract its new image."
          : "Covers prepared locally. Uploaded images receive filename-based mock results, not real OCR.");
        if (replaceId && cameraReplacement === replaceId) closeCamera();
      }
    } finally {
      if (mounted.current) setPreparingImages((count) => count - 1);
    }
  }
  function openBook(book: Book, queueId: string | null = null, mode: "text" | "category" = "text") {
    setEditMode(mode);
    setEditing({ ...book });
    setEditQueueId(queueId);
    setFormError("");
    setDeleteConfirm(false);
  }
  async function saveEdit() {
    if (savingEdit) return;
    if (!editing) return;
    if (!editing.title.trim()) {
      setFormError("A title is required.");
      return;
    }
    if (!Number.isInteger(editing.copies) || editing.copies < 1) {
      setFormError("Copies must be a whole number of at least 1.");
      return;
    }
    const g = taxonomy.find((g) => g.name === editing.genre);
    if (!g?.children.includes(editing.sub)) {
      setFormError("Choose an active genre and sub-genre.");
      return;
    }
    const updated = {
      ...editing,
      title: editing.title.trim(),
      author: editing.author.trim(),
      publisher: editing.publisher.trim(),
    };
    if (editQueueId) {
      setSavingEdit(true);
      try {
        const saved = await processing.correctItem(editQueueId, updated, editMode === "category");
        if (!saved) return;
      } finally { setSavingEdit(false); }
    } else {
      setBooks((b) => operations.correctBook(b, updated));
      notify("Book updated. Matching records were combined automatically.");
    }
    setHistory((h) => [
      `Admin corrected “${updated.title}” · ${new Date().toLocaleTimeString()}`,
      ...h,
    ]);
    setEditing((current) => current?.id === updated.id ? null : current);
  }
  async function copyResults() {
    try {
      await navigator.clipboard.writeText(
        textOf(resultBooks),
      );
      notify("Batch results copied.");
    } catch {
      notify("Clipboard unavailable. Use Download .txt instead.");
    }
  }
  const savedCovers = queue.filter((q) => q.status === "saved");
  const resultBooks = mergeBooks([], savedCovers.map((q) => q.book));
  const processedCovers = queue.filter((q) => q.processed).length;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "is-open" : ""}`}>
        <button
          className="brand"
          onClick={() => navigate("library")}
          aria-label="LKKS Library home"
        >
          <span className="brand-mark">
            <BookOpen size={23} />
          </span>
          <span>
            LKKS<span className="brand-caption">LIBRARY WORKSPACE</span>
          </span>
        </button>
        <div className="sidebar-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map((n) => (
            <button
              key={n.id}
              className={`nav-item ${view === n.id ? "selected" : ""}`}
              onClick={() => navigate(n.id)}
            >
              <n.icon size={19} />
              {n.label}
              {n.id === "attention" && attention.length > 0 && (
                <span className="nav-count">{attention.length}</span>
              )}
              {n.id === "scan" && pending.length > 0 && (
                <span className="nav-count neutral">{pending.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="prototype-card">
            <span className="mini-dot" /> INTERFACE PROTOTYPE
            <p>
              A little order.
              <br />A world of stories.
            </p>
            <span>Mock data · no AI charges</span>
          </div>
          <button className="profile" onClick={() => setLogin(true)}>
            <span className="avatar">AL</span>
            <span>
              <strong>
                {signedIn ? "Admin Librarian" : "Preview session"}
              </strong>
              <small>School library</small>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>
      <div className="workspace-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              aria-label="Toggle navigation"
              onClick={() => setMobileMenu((v) => !v)}
            >
              <Menu size={20} />
            </button>
            <span>School library</span>
            <ChevronRight size={13} />
            <strong>{navigation.find((n) => n.id === view)?.label}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-badge">
              <span /> Prototype
            </span>
            <button
              className="icon-button"
              aria-label="About this prototype"
              onClick={() =>
                notify(
                  "Interface prototype: catalog changes are session-only. AI, accounts, and cloud persistence are simulated.",
                )
              }
            >
              <CircleHelp size={18} />
            </button>
            <button
              className="avatar small"
              aria-label="Account settings"
              onClick={() => setLogin(true)}
            >
              AL
            </button>
          </div>
        </header>
        <main className="main-content">
          <div className="prototype-banner">
            <Sparkles size={15} />
            <span>
              You’re exploring the interface prototype. AI processing and cloud
              saves are simulated.
            </span>
            <span className="banner-tag">NO API KEY NEEDED</span>
          </div>
          {view === "library" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">YOUR COLLECTION, ORGANIZED</div>
                  <h1>
                    Library<span className="heading-dot">.</span>
                  </h1>
                  <p>Every book in its place. Every story easy to find.</p>
                </div>
                <div className="heading-actions">
                  <Button variant="outline" onClick={() => navigate("import")}>
                    <Upload size={16} />
                    Import books
                  </Button>
                  <Button onClick={() => navigate("scan")}>
                    <Plus size={17} />
                    Scan books
                  </Button>
                </div>
              </div>
              <div className="catalog-summary">
                <div>
                  <span className="summary-icon">
                    <BookOpen size={18} />
                  </span>
                  <strong>{books.length.toLocaleString()}</strong>
                  <span>catalog titles</span>
                </div>
                <span className="summary-divider" />
                <div>
                  <strong>{copies.toLocaleString()}</strong>
                  <span>physical copies</span>
                </div>
                <span className="summary-note">
                  <ShieldCheck size={14} />
                  Shared library catalog{" "}
                  <span className="mock-label">PREVIEW</span>
                </span>
              </div>
              <section className="catalog-panel">
                <div className="genre-tabs" aria-label="Primary genres">
                  {["All Books", ...taxonomy.map((g) => g.name)].map((g) => (
                    <button
                      key={g}
                      aria-pressed={genre === g}
                      className={genre === g ? "active" : ""}
                      onClick={() => {
                        setGenre(g);
                        setSub("");
                        setPage(1);
                      }}
                    >
                      {g === "All Books" && <LayoutGrid size={15} />}
                      <span>{g}</span>
                      <b>
                        {
                          books.filter(
                            (b) => g === "All Books" || b.genre === g,
                          ).length
                        }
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
                          setSub(s);
                          setPage(1);
                        }}
                      >
                        {s || `All ${genre}`}
                        <small>
                          {
                            books.filter(
                              (b) => b.genre === genre && (!s || b.sub === s),
                            ).length
                          }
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
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                    {search && (
                      <button
                        aria-label="Clear search"
                        onClick={() => setSearch("")}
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
                          setSort(e.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="title">Title A–Z</option>
                        <option value="copies">Most copies</option>
                      </select>
                    </label>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        download(
                          "lkks-library.csv",
                          csvOf(filtered),
                          "text/csv;charset=utf-8",
                        );
                        notify(`Exported ${filtered.length} filtered titles.`);
                      }}
                    >
                      <ArrowDownToLine size={15} />
                      Export CSV
                    </Button>
                  </div>
                </div>
                <div className="results-label">
                  <span>
                    {genre}
                    {sub && ` / ${sub}`}
                    <span className="result-separator">/</span>
                    <strong>{filtered.length} titles</strong>
                  </span>
                  <span>
                    {filtered.reduce((s, b) => s + b.copies, 0)} copies in this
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
                      {visible.map((b, i) => (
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
                              onClick={() => openBook(b)}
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
                              aria-label={`Edit ${b.title}`}
                              onClick={() => openBook(b)}
                            >
                              <MoreHorizontal size={17} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filtered.length && (
                  <div className="empty-state">
                    <Search size={28} />
                    <h3>No books found</h3>
                    <p>Try another search or choose a different category.</p>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearch("");
                        setGenre("All Books");
                        setSub("");
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                )}
                <div className="table-footer">
                  <span>
                    {filtered.length
                      ? `Showing ${(safePage - 1) * 8 + 1}–${Math.min(safePage * 8, filtered.length)} of ${filtered.length} titles`
                      : "0 titles"}
                    <span className="footer-note"> · Sample catalog</span>
                  </span>
                  <div className="pagination">
                    <button
                      aria-label="Previous page"
                      disabled={safePage === 1}
                      onClick={() => setPage(safePage - 1)}
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <span>
                      {safePage} / {maxPages}
                    </span>
                    <button
                      aria-label="Next page"
                      disabled={safePage === maxPages}
                      onClick={() => setPage(safePage + 1)}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>
              </section>
              <div className="bottom-note">
                <span>
                  <span className="mini-dot" /> All changes stay in this preview
                  session.
                </span>
                <span>Built for the books you already have.</span>
              </div>
            </>
          )}
          {view === "scan" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">FROM COVER TO CATALOG</div>
                  <h1>
                    Scan books<span className="heading-dot">.</span>
                  </h1>
                  <p>Capture now. Organize a whole batch in one go.</p>
                </div>
                <div className="button-row">
                  <Button variant="outline" onClick={addSamples}>
                    <Sparkles size={16} /> Load 8 demo covers
                  </Button>
                  <Button variant="outline" onClick={addExceptionSamples}>Load exception demo</Button>
                </div>
              </div>
              <div className="demo-controls section-card">
                <label>
                  Demo request scenario
                  <select value={processing.scenario} disabled={running || paused}
                    onChange={(e) => processing.setScenario(e.target.value as "normal" | "service" | "quota")}>
                    <option value="normal">Normal processing</option>
                    <option value="service">Service failure after extraction</option>
                    <option value="quota">Free-tier quota pause after extraction</option>
                  </select>
                </label>
                <p>Simulate a new-title categorization pause on chunk two, or on the only chunk. Existing Books save without classification. Retry waits two seconds; no provider is contacted.</p>
              </div>
              <div className="scan-grid">
                <section
                  className="upload-zone"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void addFiles(e.dataTransfer.files);
                  }}
                >
                  <span className="large-icon">
                    <ScanLine size={34} />
                  </span>
                  <h2>A new chapter for your books</h2>
                  <p>
                    Drop cover images here, or capture them with your camera.
                  </p>
                  <div className="button-row">
                    <Button onClick={() => fileInput.current?.click()}>
                      <ImagePlus size={17} />
                      Upload covers
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void startCamera()}
                    >
                      <Camera size={17} />
                      Open camera
                    </Button>
                  </div>
                  <small>
                    JPG, PNG, WebP · compressed locally · images stay in memory
                  </small>
                  {preparingImages > 0 && <p role="status" aria-label="Image preparation">Preparing images locally…</p>}
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files) void addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </section>
                <section className="flow-card">
                  <span className="eyebrow">HOW IT WORKS</span>
                  <h3>Two stages. One simple flow.</h3>
                  <div>
                    <span>01</span>
                    <section>
                      <strong>Extract cover text</strong>
                      <p>Up to 6 covers in each chunk.</p>
                    </section>
                  </div>
                  <div>
                    <span>02</span>
                    <section>
                      <strong>Organize automatically</strong>
                      <p>New titles get a genre and sub-genre.</p>
                    </section>
                  </div>
                  <div>
                    <Check size={16} />
                    <section>
                      <strong>Save to your library</strong>
                      <p>Matching books increase copies.</p>
                    </section>
                  </div>
                  <p className="simulation-note">
                    Demo covers have preset results. Uploaded covers use their
                    filenames. Real Gemini OCR comes in the integration
                    milestone.
                  </p>
                </section>
              </div>
              <section className="section-card queue-section">
                <div className="section-heading">
                  <div>
                    <h2>
                      Staging queue{" "}
                      <span className="pill">{pending.length} waiting</span>
                    </h2>
                    <p>
                      {running
                        ? "New covers will wait for your next batch."
                        : "Review your covers, then start the simulated batch."}
                    </p>
                  </div>
                  <div className="button-row">
                    {running || paused ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          processing.stopProcessing();
                        }}
                      >
                        <Square size={14} />
                        {paused ? "Stop batch" : "Stop after chunk"}
                      </Button>
                    ) : (
                      <Button
                        disabled={!pending.length || preparingImages > 0}
                        onClick={() => void process()}
                      >
                        <Sparkles size={16} />
                        Start Processing{" "}
                        {pending.length > 0 && `(${pending.length})`}
                      </Button>
                    )}
                  </div>
                </div>
                {(running || stage) && (
                  <div className="processing-status" role="status" aria-label="Batch status">
                    <div>
                      <span>
                        {running || paused ? (
                          <LoaderCircle className="spin" size={16} />
                        ) : (
                          <CheckCheck size={16} />
                        )}{" "}
                        {stage}
                      </span>
                      <strong>
                        {progress} / {total}
                      </strong>
                    </div>
                    <progress value={progress} max={total || 1} />
                    <small>Simulated processing · no API requests</small>
                    {paused && (
                      <Button disabled={!processing.retryReady} onClick={processing.retry}>
                        Retry categorization
                      </Button>
                    )}
                  </div>
                )}
                {!queue.length ? (
                  <div className="queue-empty">
                    <FolderOpen size={25} />
                    <p>Your next batch starts here.</p>
                    <span>
                      Upload covers or load the demo to explore processing.
                    </span>
                  </div>
                ) : (
                  <div className="cover-grid">
                    {queue.map((item, index) => (
                      <article
                        className={`cover-card status-${item.status}`}
                        key={item.id}
                      >
                        <div className="cover-visual">
                          {item.preview ? (
                            <Image
                              unoptimized
                              width={1280}
                              height={1280}
                              src={item.preview}
                              alt={`Cover ${index + 1}: ${item.label}`}
                            />
                          ) : (
                            <div
                              className={`mock-cover mock-cover-${index % 4}`}
                            >
                              <BookOpen size={21} />
                              <strong>
                                {item.book.title || "Unreadable title"}
                              </strong>
                              <small>{item.book.author}</small>
                            </div>
                          )}
                          <span className="cover-index">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {item.status === "queued" && !processing.isActive(item.id) && (
                            <button
                              className="cover-remove"
                              aria-label={`Remove cover ${index + 1}`}
                              onClick={() => {
                                release(item.id);
                                setQueue((q) =>
                                  q.filter((x) => x.id !== item.id),
                                );
                              }}
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                        <div className="cover-caption">
                          <strong>{item.label}</strong>
                          <span>
                            {item.status === "saved" ? (
                              <>
                                <Check size={12} />
                                Saved to library
                              </>
                            ) : item.status === "attention" ? (
                              <>
                                <TriangleAlert size={12} />
                                Needs Attention
                              </>
                            ) : item.status === "paused" ? (
                              "Paused · extracted text retained"
                            ) : item.status === "queued" ? (
                              "Ready to process"
                            ) : (
                              <>
                                <LoaderCircle size={12} className="spin" />
                                {item.status === "extracting"
                                  ? "Extracting text"
                                  : "Categorizing"}
                              </>
                            )}
                          </span>
                          {item.status === "queued" && !processing.isActive(item.id) && (
                            <button onClick={() => replaceCover(item.id)}>Replace cover</button>
                          )}
                          {item.status === "attention" && (
                            <button
                              onClick={() =>
                                openBook(item.book, item.id, item.review === "category" ? "category" : "text")
                              }
                            >
                              {item.review === "category" ? "Choose category" : "Correct result"} <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {resultBooks.length > 0 && (
                  <div className="batch-exports">
                    <span>
                      <CheckCheck size={16} />
                      {processedCovers} covers processed · {savedCovers.length} saved · {attention.length} Needs Attention
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void copyResults()}
                    >
                      <Copy size={14} />
                      Copy Text
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        download("lkks-batch.txt", textOf(resultBooks))
                      }
                    >
                      Download .txt
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        download(
                          "lkks-batch.md",
                          "# Processed books\n\n" + textOf(resultBooks),
                        )
                      }
                    >
                      Download .md
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate("library")}
                    >
                      Open library
                      <ArrowUpRight size={14} />
                    </Button>
                  </div>
                )}
              </section>
              <p className="quiet-warning">
                <TriangleAlert size={14} />
                Refreshing loses unprocessed cover images. Successful demo
                records stay only for this session.
              </p>
            </>
          )}
          {view === "attention" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">A LITTLE HUMAN HELP</div>
                  <h1>
                    Needs Attention<span className="heading-dot">.</span>
                  </h1>
                  <p>
                    Correct just the exceptions. The rest of your batch keeps
                    moving.
                  </p>
                </div>
                <Button variant="outline" onClick={() => navigate("scan")}>
                  <ScanLine size={16} />
                  Back to scanning
                </Button>
              </div>
              {!attention.length ? (
                <section className="section-card all-clear">
                  <span className="large-icon">
                    <CheckCheck size={31} />
                  </span>
                  <h2>You’re all caught up.</h2>
                  <p>
                    No books need correction. Load demo covers to explore an
                    unclear-title example.
                  </p>
                  <Button
                    onClick={() => {
                      addSamples();
                      navigate("scan");
                    }}
                  >
                    Try the demo batch
                    <ArrowRight size={16} />
                  </Button>
                </section>
              ) : (
                <div className="attention-list">
                  {attention.map((item) => (
                    <article
                      className="section-card attention-item"
                      key={item.id}
                      aria-label={item.label}
                    >
                      <div className="attention-icon">
                        <TriangleAlert size={22} />
                      </div>
                      <div>
                        <span className="eyebrow">EXTRACTION NEEDS REVIEW</span>
                        <h3>{item.label}</h3>
                        <p>{item.issue}</p>
                        <small>
                          Only this item is held. Other books were processed
                          normally.
                        </small>
                      </div>
                      <div className="button-row">
                        <Button variant="outline" onClick={() => replaceCover(item.id)}>Replace cover</Button>
                        <Button variant="outline" onClick={() => replaceCover(item.id, true)}>Retake cover</Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            release(item.id);
                            setQueue((q) => q.filter((x) => x.id !== item.id));
                          }}
                        >
                          Discard
                        </Button>
                        <Button
                          onClick={() =>
                            openBook(item.book, item.id, item.review === "category" ? "category" : "text")
                          }
                        >
                          {item.review === "category" ? "Choose category" : "Correct result"}
                          <ArrowRight size={15} />
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          {view === "import" && (
            <ImportPreview
              taxonomy={taxonomy}
              books={books}
              isImported={(source) => importedSources.current.has(source)}
              onImport={(source, items) => {
                if (importedSources.current.has(source)) return;
                importedSources.current.add(source);
                setBooks((b) => operations.importFixture(b, items));
                notify(
                  "Preview rows added to the session catalog. No cloud import was performed.",
                );
              }}
              notify={notify}
            />
          )}
          {view === "settings" && (
            <TaxonomySettings
              taxonomy={taxonomy}
              books={books}
              onChange={(next, updated) => {
                setTaxonomy(next);
                if (updated) setBooks(updated);
                if (
                  genre !== "All Books" &&
                  !next.some((g) => g.name === genre)
                ) {
                  setGenre("All Books");
                  setSub("");
                }
              }}
              history={history}
              notify={notify}
            />
          )}
          <footer className="workspace-footer">
            <span>LKKS Library Workspace</span>
            <span>
              Interface prototype <span>·</span> December 2026
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{toast}</span>
          <button
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <input ref={replacementInput} type="file" accept="image/jpeg,image/png,image/webp" hidden
        aria-label="Replace selected cover"
        onChange={(e) => {
          const id = replacementTarget.current;
          replacementTarget.current = null;
          if (id && e.target.files?.length) void addFiles(e.target.files, id);
          e.target.value = "";
        }} />
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title={editQueueId ? (editMode === "category" ? "Correct category" : "Correct extraction") : "Book details"}
        description={
          editQueueId
            ? (editMode === "category" ? "Choose a category and save directly without another AI stage." : "Correct the uncertain text to resume simulated categorization without image extraction.")
            : "Changes apply to this catalog record and its copies. Prototype changes are session-only."
        }
      >
        {editing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveEdit();
            }}
            className="edit-form"
          >
            <label>
              Book title
              <input
                autoFocus
                disabled={savingEdit || (!!editQueueId && editMode === "category")}
                value={editing.title}
                onChange={(e) =>
                  setEditing({ ...editing, title: e.target.value })
                }
                placeholder="Enter the recognized title"
                required
              />
            </label>
            <div className="form-grid">
              <label>
                Author
                <input
                  disabled={savingEdit || (!!editQueueId && editMode === "category")}
                  value={editing.author}
                  onChange={(e) =>
                    setEditing({ ...editing, author: e.target.value })
                  }
                />
              </label>
              <label>
                Publisher
                <input
                  disabled={savingEdit || (!!editQueueId && editMode === "category")}
                  value={editing.publisher}
                  onChange={(e) =>
                    setEditing({ ...editing, publisher: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="form-grid">
              <label>
                Genre
                <select
                  aria-label="Genre"
                  value={editing.genre}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      genre: e.target.value,
                      sub:
                        taxonomy.find((g) => g.name === e.target.value)
                          ?.children[0] || "",
                    })
                  }
                >
                  {taxonomy.map((g) => (
                    <option key={g.id}>{g.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Sub-genre
                <select
                  aria-label="Sub-genre"
                  value={editing.sub}
                  onChange={(e) =>
                    setEditing({ ...editing, sub: e.target.value })
                  }
                >
                  {taxonomy
                    .find((g) => g.name === editing.genre)
                    ?.children.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
            </div>
            <label>
              Copies
              <input
                type="number"
                min={1}
                step={1}
                disabled={!!editQueueId || savingEdit}
                value={editQueueId ? 1 : editing.copies}
                onChange={(e) =>
                  setEditing({ ...editing, copies: Number(e.target.value) })
                }
                required
              />
            </label>
            {formError && (
              <p className="error-text" role="alert">
                {formError}
              </p>
            )}
            {deleteConfirm && (
              <div className="delete-warning">
                Delete “{editing.title}” and all {editing.copies} copies? This
                removes the entire record.
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setBooks((b) => b.filter((x) => x.id !== editing.id));
                    setEditing(null);
                    notify("Record removed from this preview.");
                  }}
                >
                  Confirm deletion
                </Button>
              </div>
            )}
            <div className="dialog-actions">
              {!editQueueId && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDeleteConfirm(true)}
                >
                  <Trash2 size={15} />
                  Delete record
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Categorizing corrected text…" : editQueueId ? (editMode === "category" ? "Save category" : "Correct & save") : "Save changes"}
                <Check size={15} />
              </Button>
            </div>
          </form>
        )}
      </Dialog>
      <Dialog
        open={camera}
        onOpenChange={(open) => {
          if (!open) closeCamera();
        }}
        title={cameraReplacement ? "Retake cover" : "Capture a cover"}
        description="Frame one book cover at a time. Images are prepared locally and never sent to AI in this prototype."
      >
        {preparingImages > 0 && <p role="status" aria-label="Image preparation">Preparing images locally…</p>}
        <div className="camera-view">
          <video ref={video} playsInline muted autoPlay />
          {cameraError && <p role="alert">{cameraError}</p>}
        </div>
        <div className="dialog-actions">
          <Button variant="outline" onClick={closeCamera}>
            Done
          </Button>
          <Button disabled={!cameraReady || capturing} onClick={() => void capture()}>
            <Camera size={16} />
            Capture cover
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={login}
        onOpenChange={setLogin}
        title={signedIn ? "Admin account" : "Welcome to your library"}
        description="Account interface preview. No credentials are sent or stored; authentication is not connected."
      >
        {signedIn ? (
          <>
            <div className="account-card">
              <span className="avatar">AL</span>
              <div>
                <strong>Admin Librarian</strong>
                <p>admin@lkks.demo</p>
                <span className="pill">
                  <ShieldCheck size={12} />
                  Admin
                </span>
              </div>
            </div>
            <p className="note">
              One shared library. Invite-only access. Account management will
              use Supabase during integration.
            </p>
            <div className="dialog-actions">
              <Button
                variant="outline"
                onClick={() => {
                  setSignedIn(false);
                  notify(
                    "Demo signed-out state. Catalog navigation remains available for preview.",
                  );
                }}
              >
                <LogOut size={15} />
                Preview sign out
              </Button>
              <Button
                onClick={() => {
                  setLogin(false);
                  navigate("settings");
                }}
              >
                <Users size={15} />
                Manage staff preview
              </Button>
            </div>
          </>
        ) : (
          <form
            className="edit-form"
            onSubmit={(e) => {
              e.preventDefault();
              setSignedIn(true);
              setLogin(false);
              notify(
                "Demo sign-in complete. No authentication request was made.",
              );
            }}
          >
            <label>
              Email
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                placeholder="Demo only — use any text"
                minLength={1}
                required
              />
            </label>
            <div className="dialog-actions">
              <Button type="submit">
                Enter demo workspace
                <ArrowRight size={16} />
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
