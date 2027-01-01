export type ProcessingContext = {
  taxonomy: Array<{ id: string; name: string; subgenres: Array<{ id: string; name: string }> }>;
  books: Array<{
    id: string;
    title: string;
    author: string;
    publisher: string;
    genreId: string;
    subgenreId: string;
    genre: string;
    sub: string;
  }>;
};
export type ProcessingItem = { id: string; title: string; author: string; publisher: string; receipt: string };

export function normalizeTuple(item: Pick<ProcessingItem, "title" | "author" | "publisher">) {
  const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  return JSON.stringify([item.title, item.author, item.publisher].map(normalize));
}

export function buildProcessingPlan(context: ProcessingContext, items: ProcessingItem[]) {
  const existing = new Map<string, ProcessingContext["books"][number]>();
  const groups: Array<{ tuple: string; itemIds: string[]; item: ProcessingItem }> = [];

  for (const item of items) {
    const tuple = normalizeTuple(item);
    const match = context.books.find((book) => normalizeTuple(book) === tuple);
    if (match) {
      existing.set(item.id, match);
      continue;
    }
    const group = groups.find((candidate) => candidate.tuple === tuple);
    if (group) group.itemIds.push(item.id);
    else groups.push({ tuple, itemIds: [item.id], item });
  }

  return { existing, groups };
}
