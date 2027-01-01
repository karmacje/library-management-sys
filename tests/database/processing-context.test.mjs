import { test } from "node:test";
import assert from "node:assert/strict";
import { asUser, createDatabase, libraryId, seedAccounts, users } from "../support/database.mjs";

const speculative = "00000000-0000-4000-8000-000000000021";
const scan = (n, extra = {}) => ({ receipt: `40000000-0000-4000-8000-00000000000${n}`, title: "Scanned Book", author: "", publisher: "", subgenreId: speculative, ...extra });

test("processing context is member-only and returns only matching Books", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    const read = (user, items) => asUser(db, user, "select public.read_processing_context($1,$2) as context", [libraryId, JSON.stringify(items)]);
    const member = (await read(users.staff.id, [{ title: "  SHARED   atlas ", author: "", publisher: "" }])).rows[0].context;
    assert.equal(member.taxonomy.length, 3);
    assert.deepEqual(member.books.map((book) => book.title), ["Shared Atlas"]);
    assert.equal((await read(users.outsider.id, [])).rows[0].context, null);
  } finally {
    await db.close();
  }
});

test("scan contributions keep renamed destinations, refuse deleted ones, and replay once", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    const contribute = async (input, user = users.staff.id) => (await asUser(db, user, "select public.contribute_scan($1,$2) as result", [libraryId, input])).rows[0].result;
    await assert.rejects(contribute(scan(1), users.outsider.id), { code: "42501" });
    await db.query("update public.subgenres set name='Renamed Shelf' where id=$1", [speculative]);
    const saved = await contribute(scan(1));
    assert.equal(saved.book.subgenre_id, speculative);
    // A matching Book keeps its category even when the offered one is unknown.
    const again = await contribute(scan(2, { subgenreId: "00000000-0000-4000-8000-000000000999" }));
    assert.deepEqual([again.book.copies, again.book.subgenre_id], [2, speculative]);
    await assert.rejects(contribute(scan(3, { title: "Elsewhere", subgenreId: "00000000-0000-4000-8000-000000000999" })), { code: "LK001" });
    await db.query("delete from public.books where id=$1", [saved.book.id]);
    await db.query("delete from public.subgenres where id=$1", [speculative]).catch(() => {});
    assert.equal((await contribute(scan(1, { subgenreId: "00000000-0000-4000-8000-000000000999" }))).replayed, true);
    assert.equal((await db.query("select count(*)::integer as n from public.books where title='Elsewhere' or title='Scanned Book'")).rows[0].n, 0);
  } finally {
    await db.close();
  }
});
