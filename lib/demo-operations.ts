import { type Book, type Taxonomy, keyOf, mergeBooks } from "./prototype";

export type CoverScenario = "normal" | "low-confidence" | "unreadable" | "non-book" | "category-error";

// Demo application operations only. These have no credentials, network calls, or
// durable receipts; later slices replace them with authorized server operations.
// Keep operations pure: React may replay state updaters in development.
export function createDemoOperations() {
  return {
    extract(book: Book, scenario: CoverScenario = "normal"): { book: Book; issue?: string; review?: "text" | "category" } {
      if (scenario === "non-book") return { book: { ...book, title: "" }, issue: "This image is not a book. Replace it with a readable cover or discard it.", review: "text" };
      if (scenario === "unreadable" || !book.title.trim()) return { book: { ...book, title: "" }, issue: "No readable title. Correct the text or retake this cover.", review: "text" };
      if (scenario === "low-confidence") return { book, issue: "Extraction confidence 74% is below the 75% review threshold. Check the text before continuing.", review: "text" };
      return { book };
    },
    saveScans(books: Book[], incoming: Book[]) {
      return mergeBooks(books, incoming);
    },
    correctBook(books: Book[], updated: Book) {
      return mergeBooks(books.filter((book) => book.id !== updated.id), [updated]);
    },
    importFixture(books: Book[], incoming: Book[]) {
      return mergeBooks(books, incoming);
    },
    categorize(book: Book, books: Book[], snapshot: Taxonomy, taxonomy: Taxonomy):
      { book: Book; issue?: undefined } | { issue: string; book?: undefined } {
      const match = books.find((existing) => keyOf(existing) === keyOf(book));
      if (match) return { book: { ...book, genre: match.genre, sub: match.sub } };
      const original = snapshot.find((genre) => genre.name === book.genre) || snapshot[0];
      if (!original) return { issue: "Add a genre and sub-genre before saving." };
      const sub = original.children.includes(book.sub) ? book.sub : original.children[0];
      const active = taxonomy.find((genre) => genre.id === original.id);
      if (!active || !active.children.includes(sub)) {
        return { issue: "The selected category changed. Choose an active category." };
      }
      return { book: { ...book, genre: active.name, sub } };
    },
  };
}
