import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import Module from "node:module";
import { fileURLToPath } from "node:url";

const filename = fileURLToPath(new URL("../lib/gemini-classification.ts", import.meta.url));
const mod = new Module(filename);
mod.paths = Module._nodeModulePaths(fileURLToPath(new URL("../lib", import.meta.url)));
mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2020,
}).outputText, filename);
const { classifyBooks } = mod.exports;

const taxonomy = [
  { id: "genre-a", name: "Fiction", subgenres: [{ id: "sub-a", name: "Literary Fiction" }] },
];
const item = (id) => ({ id, title: "Café", author: "Author", publisher: "Press" });
const options = (rows) => ({
  apiKey: "fixture",
  model: "gemini-3.5-flash-lite",
  taxonomy,
  generateContent: async () => ({ text: JSON.stringify({ items: rows }), usageMetadata: { totalTokenCount: 42 } }),
});

test("validates exact stable IDs, confidence and duplicate-free results", async () => {
  const result = await classifyBooks([item("a"), item("b")], options([
    { id: "b", primaryId: "genre-a", subgenreId: "sub-a", confidence: 0.75 },
    { id: "a", primaryId: "genre-a", subgenreId: "sub-a", confidence: 0.95 },
  ]));
  assert.deepEqual(result.items.map((row) => [row.id, row.status]), [["a", "ready"], ["b", "ready"]]);
  assert.deepEqual(result.usage, { totalTokenCount: 42 });
});

test("rejects malformed, unknown, duplicate or mismatched taxonomy destinations", async () => {
  const cases = [
    [[{ id: "a", primaryId: "missing", subgenreId: "sub-a", confidence: 0.95 }], "needs-attention"],
    [[{ id: "a", primaryId: "genre-a", subgenreId: "missing", confidence: 0.95 }], "needs-attention"],
    [[
      { id: "a", primaryId: "genre-a", subgenreId: "sub-a", confidence: 0.95 },
      { id: "a", primaryId: "genre-a", subgenreId: "sub-a", confidence: 0.95 },
    ], "error"],
    [[{ id: "a", primaryId: "genre-a", subgenreId: "sub-a", confidence: 1.01 }], "error"],
  ];
  for (const [rows, status] of cases) {
    const result = await classifyBooks([item("a")], options(rows));
    assert.equal(result.items[0].status, status);
  }
});

test("75 percent threshold routes uncertain classification to attention", async () => {
  const result = await classifyBooks([item("a")], options([
    { id: "a", primaryId: "genre-a", subgenreId: "sub-a", confidence: 0.749 },
  ]));
  assert.equal(result.items[0].status, "needs-attention");
});
