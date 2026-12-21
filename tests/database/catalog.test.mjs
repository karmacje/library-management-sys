import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, seedAccounts, asUser, users } from "../support/database.mjs";

test("a clean schema seeds the approved taxonomy and only library members can read Books", async () => {
  const db = await createDatabase();
  try {
    assert.equal((await db.query("select * from public.genres")).rows.length, 3);
    assert.equal((await db.query("select * from public.subgenres")).rows.length, 11);
    assert.equal((await db.query("select * from public.books")).rows.length, 0, "production seed must not fabricate Books");
    assert.equal((await db.query("select * from public.library_members")).rows.length, 0, "migration must not create accounts or grant automatic membership");
    await seedAccounts(db);
    assert.equal((await asUser(db, users.admin.id, "select * from public.books")).rows.length, 2);
    assert.equal((await asUser(db, users.staff.id, "select * from public.books")).rows.length, 2);
    assert.equal((await asUser(db, users.outsider.id, "select * from public.books")).rows.length, 0);
    await assert.rejects(asUser(db, null, "select * from public.books"), { code: "42501" });
    await assert.rejects(asUser(db, users.staff.id, "update public.library_members set role = 'admin'"), { code: "42501" });
  } finally { await db.close(); }
});

test("the bounded Catalog read returns the same shared Books for Admin and Staff and rejects nonmembers", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    const args = ["00000000-0000-4000-8000-000000000001", "All Books", "", "", "title", 1];
    const sql = "select public.read_catalog($1,$2,$3,$4,$5,$6) as catalog";
    const admin = (await asUser(db, users.admin.id, sql, args)).rows[0].catalog;
    const staff = (await asUser(db, users.staff.id, sql, args)).rows[0].catalog;
    assert.deepEqual(staff.books, admin.books);
    assert.equal(admin.totalTitles, 2);
    assert.equal(admin.totalCopies, 5);
    assert.deepEqual(admin.books.map((book) => book.title), ["Shared Atlas", "Shared Story"]);
    assert.equal(admin.books[0].author, "");
    assert.equal(admin.taxonomy.length, 3);
    assert.equal(admin.taxonomy.flatMap((genre) => genre.children).length, 11);
    await assert.rejects(asUser(db, users.outsider.id, sql, args), { code: "42501" });
    await db.query("delete from public.library_members where user_id=$1", [users.staff.id]);
    await assert.rejects(asUser(db, users.staff.id, sql, args), { code: "42501" });
  } finally { await db.close(); }
});

import fs from "node:fs/promises";
test("first-Admin bootstrap requires an existing Auth user and cannot silently replace the owner", async () => {
  const db = await createDatabase();
  try {
    const template = await fs.readFile(new URL("../../supabase/bootstrap-admin.sql.example", import.meta.url), "utf8");
    const bootstrap = template.replace("REPLACE_WITH_EXISTING_ADMIN_EMAIL", users.admin.email);
    await assert.rejects(db.exec(bootstrap), /Create exactly one/);
    await db.query("insert into auth.users(id,email) values ($1,$2),($3,$4)", [users.admin.id, users.admin.email, users.staff.id, users.staff.email]);
    await db.exec(bootstrap);
    await db.exec(bootstrap);
    const members = (await db.query("select user_id,role from public.library_members")).rows;
    assert.deepEqual(members, [{ user_id: users.admin.id, role: "admin" }]);
    await assert.rejects(db.exec(template.replace("REPLACE_WITH_EXISTING_ADMIN_EMAIL", users.staff.email)), /Admin already exists/);
  } finally { await db.close(); }
});

test("RLS protects every application table and the schema rejects invalid Book assignments", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    for (const table of ["libraries", "library_members", "genres", "subgenres", "books"]) {
      await assert.rejects(asUser(db, null, `select * from public.${table}`), { code: "42501" });
      assert.equal((await asUser(db, users.outsider.id, `select * from public.${table}`)).rows.length, 0);
      await assert.rejects(asUser(db, users.admin.id, `delete from public.${table}`), { code: "42501" });
    }
    assert.equal((await asUser(db, users.staff.id, "select * from public.library_members")).rows.length, 1, "members cannot enumerate other memberships");
    await assert.rejects(db.exec("update public.books set copies=0"), { code: "23514" });
    await assert.rejects(db.exec("update public.books set title='  '"), { code: "23514" });
    await assert.rejects(db.exec("update public.books set subgenre_id='00000000-0000-4000-8000-000000000031'"), { code: "23503" });
  } finally { await db.close(); }
});

test("Catalog reads remain bounded and filters retain truthful counts", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    await db.exec(`insert into public.books(library_id,title,copies,genre_id,subgenre_id)
      select '00000000-0000-4000-8000-000000000001', 'Series ' || lpad(n::text,2,'0'),1,
      '00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000021' from generate_series(1,12) n`);
    const read = async (genre, search, page) => (await asUser(db, users.staff.id,
      "select public.read_catalog($1,$2,'',$3,'title',$4) as catalog", ["00000000-0000-4000-8000-000000000001",genre,search,page])).rows[0].catalog;
    const first = await read("All Books", "", 1);
    const second = await read("All Books", "", 2);
    assert.equal(first.books.length, 8);
    assert.equal(second.books.length, 6);
    assert.equal(first.totalTitles, 14);
    assert.equal(first.totalCopies, 17);
    const filtered = await read("Fiction", "Story", 1);
    assert.equal(filtered.matchedTitles, 1);
    assert.equal(filtered.matchedCopies, 2);
    assert.equal(filtered.books[0].title, "Shared Story");
    await assert.rejects(read("All Books", "", 0), { code: "22023" });
  } finally { await db.close(); }
});
