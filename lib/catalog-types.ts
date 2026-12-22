import type { Book, Taxonomy } from "./prototype";

export type CatalogFilters = { genre: string; sub: string; search: string; sort: string; page: number };
export const defaultCatalogFilters: CatalogFilters = { genre: "All Books", sub: "", search: "", sort: "title", page: 1 };
export type CatalogPageData = {
  books: Book[];
  totalTitles: number; totalCopies: number;
  matchedTitles: number; matchedCopies: number;
  page: number; maxPages: number;
  genreCounts: Record<string, number>; subCounts: Record<string, number>;
};
export type SharedCatalogData = CatalogPageData & {
  libraryName: string;
  taxonomy: Taxonomy;
  member: { id: string; libraryId: string; email: string; role: "admin" | "staff" };
};
