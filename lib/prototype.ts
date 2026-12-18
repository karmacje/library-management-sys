export type Book = {
  id: string;
  title: string;
  author: string;
  publisher: string;
  copies: number;
  genre: string;
  sub: string;
};
export type Taxonomy = { id: string; name: string; children: string[] }[];
export const initialTaxonomy: Taxonomy = [
  {
    id: "nf",
    name: "Non-Fiction",
    children: [
      "Biography, History & Society",
      "Self-Help, Lifestyle & Practical",
      "Education, Science, Arts & Literature",
    ],
  },
  {
    id: "fic",
    name: "Fiction",
    children: [
      "Speculative Fiction",
      "Literary & Historical Fiction",
      "Genre Fiction",
      "Manga",
      "Graphics",
    ],
  },
  {
    id: "kids",
    name: "Children’s Books",
    children: [
      "Early Children’s Books",
      "Children’s Fiction",
      "Children’s Non-Fiction",
    ],
  },
];
export const initialBooks: Book[] = [
  ["Dune", "Frank Herbert", "Ace", 5, "Fiction", "Speculative Fiction"],
  [
    "The Hobbit",
    "J. R. R. Tolkien",
    "HarperCollins",
    7,
    "Fiction",
    "Speculative Fiction",
  ],
  [
    "Sapiens",
    "Yuval Noah Harari",
    "Harper",
    3,
    "Non-Fiction",
    "Biography, History & Society",
  ],
  [
    "A Brief History of Time",
    "Stephen Hawking",
    "Bantam",
    4,
    "Non-Fiction",
    "Education, Science, Arts & Literature",
  ],
  [
    "The Diary of a Young Girl",
    "Anne Frank",
    "Penguin",
    6,
    "Non-Fiction",
    "Biography, History & Society",
  ],
  [
    "Atomic Habits",
    "James Clear",
    "Avery",
    8,
    "Non-Fiction",
    "Self-Help, Lifestyle & Practical",
  ],
  [
    "Pride and Prejudice",
    "Jane Austen",
    "Penguin",
    3,
    "Fiction",
    "Literary & Historical Fiction",
  ],
  ["Watchmen", "Alan Moore", "DC Comics", 2, "Fiction", "Graphics"],
  [
    "The Very Hungry Caterpillar",
    "Eric Carle",
    "Puffin",
    8,
    "Children’s Books",
    "Early Children’s Books",
  ],
  [
    "Charlotte’s Web",
    "E. B. White",
    "HarperCollins",
    6,
    "Children’s Books",
    "Children’s Fiction",
  ],
  [
    "Our Amazing Ocean",
    "",
    "",
    2,
    "Children’s Books",
    "Children’s Non-Fiction",
  ],
  [
    "The Thursday Murder Club",
    "Richard Osman",
    "Penguin",
    4,
    "Fiction",
    "Genre Fiction",
  ],
].map((r, i) => ({
  id: `seed-${i}`,
  title: String(r[0]),
  author: String(r[1]),
  publisher: String(r[2]),
  copies: Number(r[3]),
  genre: String(r[4]),
  sub: String(r[5]),
}));
export const normalize = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLocaleLowerCase();
export const keyOf = (b: Pick<Book, "title" | "author" | "publisher">) =>
  JSON.stringify([b.title, b.author, b.publisher].map(normalize));
export function mergeBooks(existing: Book[], incoming: Book[]): Book[] {
  const result = existing.map((b) => ({ ...b }));
  incoming.forEach((book) => {
    const match = result.find((b) => keyOf(b) === keyOf(book));
    if (match) match.copies += book.copies;
    else result.push({ ...book });
  });
  return result;
}
export const sampleImport = [
  {
    title: "Dune",
    author: "Frank Herbert",
    publisher: "Ace",
    copies: "2",
    genre: "Fiction",
    sub: "Speculative Fiction",
    source: "4 GENRE FICTION · A3:E3",
  },
  {
    title: "The Little Prince",
    author: "Antoine de Saint-Exupéry",
    publisher: "",
    copies: "",
    genre: "Children’s Books",
    sub: "Children’s Fiction",
    source: "3 GENRE CHILDRENS BOOK · G3:K3",
  },
  {
    title: "World History",
    author: "",
    publisher: "DK",
    copies: "3",
    genre: "Non-Fiction",
    sub: "Biography, History & Society",
    source: "3 GENRE NON FICTION · A3:E3",
  },
  {
    title: "",
    author: "",
    publisher: "",
    copies: "",
    genre: "Children’s Books",
    sub: "Children’s Fiction",
    source: "ID-only placeholder · G1708:K1708",
  },
  {
    title: "Illustrated Science",
    author: "Jane Parker",
    publisher: "",
    copies: "1",
    genre: "Non-Fiction",
    sub: "Education, Science, Arts & Literature",
    source: "3 GENRE NON FICTION · M3:Q3",
  },
];
export type ImportRow = (typeof sampleImport)[number];
export function download(
  name: string,
  content: string,
  type = "text/plain;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const csvOf = (books: Book[]) =>
  "\uFEFF" +
  [
    ["title", "author", "publisher", "copies", "genre", "sub_genre"],
    ...books.map((b) => [
      b.title,
      b.author,
      b.publisher,
      b.copies,
      b.genre,
      b.sub,
    ]),
  ]
    .map((r) =>
      r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(","),
    )
    .join("\r\n");
export const textOf = (books: Book[]) =>
  books
    .map(
      (b) =>
        `${b.title}${b.author ? " by " + b.author : ""}${b.publisher ? ", Published by " + b.publisher : ""}, Copies ${b.copies} — ${b.genre} / ${b.sub}`,
    )
    .join("\n");
