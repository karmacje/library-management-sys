import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import Module from "node:module";
import { fileURLToPath } from "node:url";
const filename = fileURLToPath(new URL("../lib/prototype.ts", import.meta.url));
const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const domain = new Module(filename);
domain._compile(compiled, filename);
const { normalize, keyOf, mergeBooks, initialBooks, csvOf } = domain.exports;
const dune = initialBooks[0];

test("normalization collapses whitespace and case without deleting accents or punctuation", () => {
  assert.equal(normalize("  THE   Book  "), "the book");
  assert.notEqual(normalize("Café"), normalize("Cafe"));
  assert.notEqual(normalize("A-B"), normalize("AB"));
});
test("same-book copies combine within a batch and preserve the existing category", () => {
  const incoming = {
    ...dune,
    id: "scan-a",
    copies: 1,
    title: "  DUNE ",
    genre: "Other",
  };
  const result = mergeBooks([dune], [incoming, { ...incoming, id: "scan-b" }]);
  assert.equal(result.length, 1);
  assert.equal(result[0].copies, dune.copies + 2);
  assert.equal(result[0].genre, dune.genre);
  assert.equal(dune.copies, 5, "source catalog must not be mutated");
});
test("blank metadata is an exact value, not a wildcard", () => {
  const blank = { ...dune, author: "", publisher: "", copies: 1 };
  assert.notEqual(keyOf(blank), keyOf(dune));
  assert.equal(mergeBooks([dune], [blank]).length, 2);
  assert.equal(mergeBooks([blank], [{ ...blank, id: "scan-b" }])[0].copies, 2);
});
test("corrected records can merge quantities into an existing target", () => {
  const corrected = { ...dune, id: "corrected", copies: 3 };
  assert.equal(mergeBooks([dune], [corrected])[0].copies, 8);
});
test("CSV exports retain blank fields and escape punctuation", () => {
  const b = { ...dune, title: 'One, "Two"', author: "", publisher: "" };
  const csv = csvOf([b]);
  assert.ok(
    csv.startsWith(
      '\uFEFF"title","author","publisher","copies","genre","sub_genre"\r\n',
    ),
  );
  assert.ok(
    csv.endsWith('"One, ""Two""","","","5","Fiction","Speculative Fiction"'),
  );
});
