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
import { TaxonomySettings } from "./taxonomy-settings";
import {
  type Book,
  type Taxonomy,
  initialBooks,
  initialTaxonomy,
  keyOf,
  mergeBooks,
  csvOf,
  textOf,
  download,
} from "@/lib/prototype";

type View = "library" | "scan" | "attention" | "import" | "settings";
type QueueItem = {
  id: string;
  label: string;
  preview?: string;
  book: Book;
  status: "queued" | "extracting" | "classifying" | "saved" | "attention";
  issue?: string;
};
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
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function LibraryPrototype() {
  const [view, setView] = useState<View>("library");
  const [books, setBooks] = useState<Book[]>(initialBooks);
  const [taxonomy, setTaxonomy] = useState<Taxonomy>(initialTaxonomy);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [genre, setGenre] = useState("All Books"),
    [sub, setSub] = useState(""),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("title"),
    [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Book | null>(null),
    [editQueueId, setEditQueueId] = useState<string | null>(null),
    [deleteConfirm, setDeleteConfirm] = useState(false),
    [formError, setFormError] = useState("");
  const [running, setRunning] = useState(false),
    [stage, setStage] = useState(""),
    [progress, setProgress] = useState(0),
    [total, setTotal] = useState(0),
    [toast, setToast] = useState(""),
    [mobileMenu, setMobileMenu] = useState(false);
  const [login, setLogin] = useState(false),
    [signedIn, setSignedIn] = useState(true),
    [loginEmail, setLoginEmail] = useState("admin@lkks.demo");
  const [camera, setCamera] = useState(false),
    [cameraReady, setCameraReady] = useState(false),
    [cameraError, setCameraError] = useState("");
  const stop = useRef(false),
    cameraAttempt = useRef(0),
    stream = useRef<MediaStream | null>(null),
    video = useRef<HTMLVideoElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    seen = useRef(new Set<string>()),
    importedSources = useRef(new Set<string>()),
    urls = useRef(new Set<string>()),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const booksRef = useRef(books);
  const taxonomyRef = useRef(taxonomy);
  const queueRef = useRef(queue);
  useEffect(() => {
    booksRef.current = books;
  }, [books]);
  useEffect(() => {
    taxonomyRef.current = taxonomy;
  }, [taxonomy]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);
  const [history, setHistory] = useState<string[]>([]);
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
  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (queueRef.current.some((q) => q.status !== "saved"))
        e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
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
  async function addFiles(files: FileList | File[]) {
    const accepted = Array.from(files).filter((f) =>
      ["image/jpeg", "image/png", "image/webp"].includes(f.type),
    );
    if (!accepted.length) {
      notify("Choose JPG, PNG, or WebP cover images.");
      return;
    }
    for (const file of accepted) {
      if (file.size > 25 * 1024 * 1024) {
        notify(`${file.name} exceeds the 25 MB prototype limit.`);
        continue;
      }
      try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas
          .getContext("2d")
          ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const blob = await new Promise<Blob | null>((r) =>
          canvas.toBlob(r, "image/jpeg", 0.82),
        );
        if (!blob) throw new Error("Cannot prepare image");
        const url = URL.createObjectURL(blob);
        urls.current.add(url);
        const id = crypto.randomUUID();
        setQueue((q) => [
          ...q,
          {
            id,
            label: file.name,
            preview: url,
            book: {
              ...sample(0, id),
              title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]/g, " "),
              author: "",
              publisher: "",
            },
            status: "queued",
          },
        ]);
      } catch {
        notify(`Could not prepare ${file.name}. Try another image.`);
      }
    }
    if (accepted.length)
      notify(
        "Covers prepared locally. Uploaded images receive filename-based mock results, not real OCR.",
      );
  }
  function setStatuses(ids: string[], status: QueueItem["status"]) {
    setQueue((q) =>
      q.map((item) => (ids.includes(item.id) ? { ...item, status } : item)),
    );
  }
  async function process() {
    if (running || !pending.length) return;
    const batch = pending.map((q) => ({ ...q }));
    const snapshot = taxonomy.map((g) => ({ ...g, children: [...g.children] }));
    stop.current = false;
    setRunning(true);
    setProgress(0);
    setTotal(batch.length);
    try {
      for (let offset = 0; offset < batch.length; offset += 6) {
        if (stop.current) break;
        const chunk = batch.slice(offset, offset + 6),
          ids = chunk.map((q) => q.id),
          chunkNumber = Math.floor(offset / 6) + 1;
        setStage(
          `Chunk ${chunkNumber} of ${Math.ceil(batch.length / 6)} · Extracting cover text`,
        );
        setStatuses(ids, "extracting");
        await wait(950);
        const valid = chunk.filter((q) => !q.issue);
        setStatuses(
          chunk.filter((q) => q.issue).map((q) => q.id),
          "attention",
        );
        setStage(
          `Chunk ${chunkNumber} of ${Math.ceil(batch.length / 6)} · Categorizing new titles`,
        );
        setStatuses(
          valid.map((q) => q.id),
          "classifying",
        );
        await wait(850);
        const incoming: Book[] = [];
        for (const item of valid) {
          if (seen.current.has(item.id)) continue;
          const book = { ...item.book };
          const match = booksRef.current.find((b) => keyOf(b) === keyOf(book));
          if (!match) {
            const original =
              snapshot.find((g) => g.name === book.genre) || snapshot[0];
            if (!original) {
              setQueue((q) =>
                q.map((x) =>
                  x.id === item.id
                    ? {
                        ...x,
                        status: "attention",
                        issue: "Add a genre and sub-genre before saving.",
                      }
                    : x,
                ),
              );
              continue;
            }
            book.genre = original.name;
            book.sub = original.children.includes(book.sub)
              ? book.sub
              : original.children[0];
            const active = taxonomyRef.current.find(
              (g) => g.id === original.id,
            );
            if (!active || !active.children.includes(book.sub)) {
              setQueue((q) =>
                q.map((x) =>
                  x.id === item.id
                    ? {
                        ...x,
                        status: "attention",
                        issue:
                          "The selected category changed. Choose an active category.",
                      }
                    : x,
                ),
              );
              continue;
            }
            book.genre = active.name;
          }
          seen.current.add(item.id);
          incoming.push(book);
          release(item.id);
          setQueue((q) =>
            q.map((x) =>
              x.id === item.id
                ? { ...x, book, status: "saved", preview: undefined }
                : x,
            ),
          );
        }
        if (incoming.length) {
          setBooks((current) => mergeBooks(current, incoming));
          setHistory((h) => [
            `Saved ${incoming.length} simulated scans · ${new Date().toLocaleTimeString()}`,
            ...h,
          ]);
        }
        setProgress(Math.min(offset + 6, batch.length));
      }
      setStage(
        stop.current
          ? "Stopped after the current chunk. Remaining covers are still queued."
          : "Batch complete. Successful records are in your library.",
      );
      notify(
        stop.current
          ? "Processing stopped safely."
          : "Simulated batch complete. No Gemini requests were made.",
      );
    } finally {
      setRunning(false);
    }
  }
  function openBook(book: Book, queueId: string | null = null) {
    setEditing({ ...book });
    setEditQueueId(queueId);
    setFormError("");
    setDeleteConfirm(false);
  }
  function saveEdit() {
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
      if (seen.current.has(editQueueId)) return;
      seen.current.add(editQueueId);
      release(editQueueId);
      setBooks((b) => mergeBooks(b, [updated]));
      setQueue((q) =>
        q.map((item) =>
          item.id === editQueueId
            ? {
                ...item,
                book: updated,
                status: "saved",
                issue: undefined,
                preview: undefined,
              }
            : item,
        ),
      );
      notify(
        "Correction saved with simulated classification. No image was reprocessed.",
      );
    } else {
      setBooks((b) =>
        mergeBooks(
          b.filter((x) => x.id !== updated.id),
          [updated],
        ),
      );
      notify("Book updated. Matching records were combined automatically.");
    }
    setHistory((h) => [
      `Admin corrected “${updated.title}” · ${new Date().toLocaleTimeString()}`,
      ...h,
    ]);
    setEditing(null);
  }
  async function startCamera() {
    const attempt = ++cameraAttempt.current;
    setCamera(true);
    setCameraError("");
    setCameraReady(false);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (cameraAttempt.current !== attempt) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      if (video.current) {
        video.current.srcObject = next;
        await video.current.play();
        setCameraReady(true);
      }
    } catch {
      setCameraError(
        "Camera access is unavailable. Check browser permissions or upload images instead.",
      );
    }
  }
  function closeCamera() {
    cameraAttempt.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
    setCameraReady(false);
  }
  async function capture() {
    if (!video.current?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.current.videoWidth;
    canvas.height = video.current.videoHeight;
    canvas.getContext("2d")?.drawImage(video.current, 0, 0);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", 0.9),
    );
    if (blob)
      await addFiles([
        new File([blob], `Camera cover ${queue.length + 1}.jpg`, {
          type: "image/jpeg",
        }),
      ]);
  }
  async function copyResults() {
    try {
      await navigator.clipboard.writeText(
        textOf(queue.filter((q) => q.status === "saved").map((q) => q.book)),
      );
      notify("Batch results copied.");
    } catch {
      notify("Clipboard unavailable. Use Download .txt instead.");
    }
  }
  const resultBooks = queue
    .filter((q) => q.status === "saved")
    .map((q) => q.book);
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
                    <input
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
                      <select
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
                <Button variant="outline" onClick={addSamples}>
                  <Sparkles size={16} />
                  Load 8 demo covers
                </Button>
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
                    {running ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          stop.current = true;
                          notify("Stopping after this chunk finishes.");
                        }}
                      >
                        <Square size={14} />
                        Stop after chunk
                      </Button>
                    ) : (
                      <Button
                        disabled={!pending.length}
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
                  <div className="processing-status">
                    <div>
                      <span>
                        {running ? (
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
                                {item.status === "attention"
                                  ? "Unclear title"
                                  : item.book.title}
                              </strong>
                              <small>{item.book.author}</small>
                            </div>
                          )}
                          <span className="cover-index">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {item.status === "queued" && (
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
                          {item.status === "attention" && (
                            <button
                              onClick={() =>
                                openBook({ ...item.book, title: "" }, item.id)
                              }
                            >
                              Correct result <ArrowRight size={12} />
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
                      {resultBooks.length} covers processed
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
                            openBook({ ...item.book, title: "" }, item.id)
                          }
                        >
                          Correct result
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
                setBooks((b) => mergeBooks(b, items));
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
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title={editQueueId ? "Correct extraction" : "Book details"}
        description={
          editQueueId
            ? "Correct the uncertain text. Classification will be simulated using the selected category."
            : "Changes apply to this catalog record and its copies. Prototype changes are session-only."
        }
      >
        {editing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveEdit();
            }}
            className="edit-form"
          >
            <label>
              Book title
              <input
                autoFocus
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
                  value={editing.author}
                  onChange={(e) =>
                    setEditing({ ...editing, author: e.target.value })
                  }
                />
              </label>
              <label>
                Publisher
                <input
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
                value={editing.copies}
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
              <Button type="submit">
                {editQueueId ? "Correct & save" : "Save changes"}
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
        title="Capture a cover"
        description="Frame one book cover at a time. Images are prepared locally and never sent to AI in this prototype."
      >
        <div className="camera-view">
          <video ref={video} playsInline muted autoPlay />
          {cameraError && <p role="alert">{cameraError}</p>}
        </div>
        <div className="dialog-actions">
          <Button variant="outline" onClick={closeCamera}>
            Done
          </Button>
          <Button disabled={!cameraReady} onClick={() => void capture()}>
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
