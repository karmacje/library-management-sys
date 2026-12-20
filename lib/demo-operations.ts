import { type Book, type Taxonomy, keyOf, mergeBooks } from "./prototype";

// Demo application operations only. These have no credentials, network calls, or
// durable receipts; later slices replace them with authorized server operations.
// Keep operations pure: React may replay state updaters in development.
export function createDemoOperations() {
  return {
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
      if (books.some((existing) => keyOf(existing) === keyOf(book))) return { book: { ...book } };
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
