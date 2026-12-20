"use client";

import { useEffect, useRef, useState } from "react";
import { type Book, type Taxonomy, keyOf } from "@/lib/prototype";
import { createDemoOperations, type CoverScenario } from "@/lib/demo-operations";

export type QueueItem = {
  id: string;
  label: string;
  preview?: string;
  book: Book;
  status: "queued" | "extracting" | "classifying" | "saved" | "attention" | "paused";
  issue?: string;
  extracted?: boolean;
  processed?: boolean;
  preset?: CoverScenario;
  review?: "text" | "category";
};
type RequestScenario = "normal" | "service" | "quota";
type Batch = {
  ids: string[];
  taxonomy: Taxonomy;
  offset: number;
  scenario: RequestScenario;
  failed: boolean;
};
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const operations = createDemoOperations();

// This controller is deliberately session-only. Pauses retain extracted text;
// no real API, quota, cloud save, or reload recovery is implied.
export function useDemoProcessing({ books, taxonomy, onBooks, onSaved, release, notify }: {
  books: Book[];
  taxonomy: Taxonomy;
  onBooks: (books: Book[]) => void;
  onSaved: (count: number) => void;
  release: (id: string) => void;
  notify: (message: string) => void;
}) {
  const [queue, renderQueue] = useState<QueueItem[]>([]);
  const queueRef = useRef(queue);
  const booksRef = useRef(books);
  const taxonomyRef = useRef(taxonomy);
  const batch = useRef<Batch | null>(null);
  const busy = useRef(false);
  const stopped = useRef(false);
  const disposed = useRef(false);
  const receipts = useRef(new Set<string>());
  const corrections = useRef(new Set<string>());
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [retryReady, setRetryReady] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);
  const [scenario, setScenario] = useState<RequestScenario>("normal");
  useEffect(() => { booksRef.current = books; }, [books]);
  useEffect(() => { taxonomyRef.current = taxonomy; }, [taxonomy]);
  useEffect(() => {
    disposed.current = false;
    return () => { disposed.current = true; };
  }, []);
  useEffect(() => {
    if (!paused) return;
    const timer = setTimeout(() => setRetryReady(true), 2000);
    return () => clearTimeout(timer);
  }, [paused]);

  function setQueue(next: QueueItem[] | ((current: QueueItem[]) => QueueItem[])) {
    const value = typeof next === "function" ? next(queueRef.current) : next;
    queueRef.current = value;
    renderQueue(value);
  }
  function patch(ids: string[], update: Partial<QueueItem>) {
    setQueue((current) => current.map((item) => ids.includes(item.id) ? { ...item, ...update } : item));
  }
  function save(items: QueueItem[]) {
    const fresh = items.filter((item) => !receipts.current.has(item.id));
    if (!fresh.length) return;
    const nextBooks = operations.saveScans(booksRef.current, fresh.map((item) => ({ ...item.book, copies: 1 })));
    booksRef.current = nextBooks;
    onBooks(nextBooks);
    for (const item of fresh) {
      receipts.current.add(item.id);
      release(item.id);
      patch([item.id], { book: { ...item.book, copies: 1 }, status: "saved", processed: true, issue: undefined, preview: undefined });
    }
    onSaved(fresh.length);
  }
  async function run() {
    const active = batch.current;
    if (!active || busy.current) return;
    busy.current = true;
    setRunning(true);
    setPaused(false);
    setRetryReady(false);
    try {
      while (active.offset < active.ids.length) {
        if (stopped.current || disposed.current) break;
        const ids = active.ids.slice(active.offset, active.offset + 6);
        const prefix = `Chunk ${Math.floor(active.offset / 6) + 1} of ${Math.ceil(active.ids.length / 6)}`;
        const chunkItems = () => queueRef.current.filter((item) => ids.includes(item.id));
        const imageItems = chunkItems().filter((item) => !item.extracted && item.status !== "saved" && item.status !== "attention");
        if (imageItems.length) {
          setStage(`${prefix} · Extracting cover text`);
          patch(imageItems.map((item) => item.id), { status: "extracting" });
          await delay(950);
          if (disposed.current) return;
          for (const item of imageItems) {
            const result = operations.extract(item.book, item.preset);
            const issue = result.issue || item.issue;
            patch([item.id], { book: result.book, extracted: true,
              ...(issue ? { issue, review: result.review || "text", status: "attention", processed: true } : {}),
            });
          }
        }
        const valid = chunkItems().filter((item) => item.status !== "saved" && item.status !== "attention");
        const known = new Map(booksRef.current.map((book) => [keyOf(book), book]));
        // Existing Books need no classification request and are not affected by
        // simulated classifier outages or invalid-category results.
        save(valid.filter((item) => known.has(keyOf(item.book))).map((item) => {
          const match = known.get(keyOf(item.book))!;
          return { ...item, book: { ...item.book, genre: match.genre, sub: match.sub } };
        }));
        const newItems = valid.filter((item) => !known.has(keyOf(item.book)));
        if (newItems.length) {
          setStage(`${prefix} · Categorizing new titles`);
          patch(newItems.map((item) => item.id), { status: "classifying" });
          await delay(850);
          if (disposed.current) return;
          // A deterministic one-shot outage on chunk two (or the only chunk).
          if (active.scenario !== "normal" && !active.failed &&
              (active.offset > 0 || active.ids.length <= 6)) {
            active.failed = true;
            patch(newItems.map((item) => item.id), { status: "paused" });
            setStage(active.scenario === "quota"
              ? "Paused · Simulated free-tier quota exhausted. Extracted text is ready. Retry categorization after the demo retry delay; the same simulated model will be used."
              : "Paused · Simulated service failure. Extracted text is ready. Retry categorization after the demo retry delay.");
            setPaused(true);
            return;
          }
          const classified = new Map<string, ReturnType<typeof operations.categorize>>();
          const accepted: QueueItem[] = [];
          for (const item of newItems) {
            const key = keyOf(item.book);
            const result = classified.get(key) || (item.preset === "category-error"
              ? { issue: "The simulated classifier returned an invalid category. Choose an active category." }
              : operations.categorize(item.book, booksRef.current, active.taxonomy, taxonomyRef.current));
            classified.set(key, result);
            if (!result.book) patch([item.id], { status: "attention", processed: true, review: "category", issue: result.issue });
            else accepted.push({ ...item, book: { ...result.book, id: item.id, copies: 1 } });
          }
          save(accepted);
        }
        active.offset += ids.length;
        setProgress(active.offset);
      }
      if (disposed.current) return;
      batch.current = null;
      setStage(stopped.current
        ? "Stopped after the current chunk. Remaining covers are still queued."
        : "Batch complete. Successful records are in your library.");
      notify(stopped.current ? "Processing stopped safely." : "Simulated batch complete. No Gemini requests were made.");
    } finally {
      busy.current = false;
      if (!disposed.current) setRunning(false);
    }
  }
  function process() {
    if (busy.current || batch.current) return;
    const pending = queueRef.current.filter((item) => item.status === "queued");
    if (!pending.length) return;
    batch.current = { ids: pending.map((item) => item.id), taxonomy: structuredClone(taxonomyRef.current), offset: 0, scenario, failed: false };
    stopped.current = false;
    setTotal(pending.length);
    setProgress(0);
    void run();
  }
  function stopProcessing() {
    stopped.current = true;
    if (paused) {
      const ids = batch.current?.ids || [];
      setQueue((items) => items.map((item) => ids.includes(item.id) && item.status === "paused" ? { ...item, status: "queued" } : item));
      batch.current = null;
      setPaused(false);
      setStage("Stopped. Extracted text is retained in this session; remaining covers are queued.");
    } else notify("Stopping after this chunk finishes.");
  }
  function retry() {
    if (!paused || !retryReady || busy.current) return;
    stopped.current = false;
    void run();
  }
  async function correctItem(id: string, book: Book, manualCategory: boolean) {
    const item = queueRef.current.find((entry) => entry.id === id);
    if (!item || item.status !== "attention" || receipts.current.has(id) || corrections.current.has(id)) return false;
    corrections.current.add(id);
    try {
      let corrected = { ...book, id, copies: 1 };
      if (!manualCategory) {
        patch([id], { status: "classifying", book: corrected, issue: undefined });
        await delay(650);
        if (disposed.current || !queueRef.current.some((entry) => entry.id === id)) return false;
        const result = operations.categorize(corrected, booksRef.current, taxonomyRef.current, taxonomyRef.current);
        if (!result.book) {
          patch([id], { status: "attention", review: "category", issue: result.issue });
          return false;
        }
        corrected = result.book;
      }
      save([{ ...item, book: corrected }]);
      notify(manualCategory ? "Category saved directly. No AI stage was run." : "Corrected text categorized and saved. No image extraction was repeated.");
      return true;
    } finally { corrections.current.delete(id); }
  }
  function isActive(id: string) { return !!batch.current?.ids.includes(id); }
  return { queue, setQueue, queueRef, running, paused, retryReady, stage, progress, total, scenario, setScenario, process, retry, stopProcessing, isActive, correctItem };
}
