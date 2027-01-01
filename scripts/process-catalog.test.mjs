import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import Module from "node:module";
import { fileURLToPath } from "node:url";

const filename = fileURLToPath(new URL("../lib/process-catalog.ts", import.meta.url));
const mod = new Module(filename);
mod.paths = Module._nodeModulePaths(fileURLToPath(new URL("../lib", import.meta.url)));
mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2020,
}).outputText, filename);
const { buildProcessingPlan, normalizeTuple } = mod.exports;

const taxonomy = [
  { id: "genre-a", name: "Fiction", subgenres: [{ id: "sub-a", name: "Literary" }] },
];
const context = {
  taxonomy,
  books: [{ id: "book-a", title: "Shared", author: "Writer", publisher: "Press", genreId: "genre-a", subgenreId: "sub-a", genre: "Fiction", sub: "Literary" }],
};

test("normalizes tuples and groups distinct new tuples once", () => {
  assert.equal(normalizeTuple({ title: "  Café   Atlas ", author: " Writer ", publisher: "" }), JSON.stringify(["café atlas", "writer", ""]));
  const plan = buildProcessingPlan(context, [
    { id: "a", title: "New", author: "A", publisher: "P", receipt: "00000000-0000-4000-8000-000000000001" },
    { id: "b", title: " NEW ", author: "a", publisher: "p", receipt: "00000000-0000-4000-8000-000000000002" },
  ]);
  assert.equal(plan.groups.length, 1);
  assert.deepEqual(plan.groups[0].itemIds, ["a", "b"]);
});

test("separator characters cannot merge different tuples", () => {
  assert.notEqual(normalizeTuple({ title: "a|b", author: "c", publisher: "" }), normalizeTuple({ title: "a", author: "b|c", publisher: "" }));
});

test("existing matches preserve category and are excluded from classification", () => {
  const plan = buildProcessingPlan(context, [
    { id: "a", title: " Shared ", author: "writer", publisher: "press", receipt: "00000000-0000-4000-8000-000000000001" },
  ]);
  assert.equal(plan.groups.length, 0);
  assert.deepEqual(plan.existing.get("a"), context.books[0]);
});
