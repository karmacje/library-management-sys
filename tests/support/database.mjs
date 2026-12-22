import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs/promises";

export const libraryId = "00000000-0000-4000-8000-000000000001";
export const users = {
  admin: { id: "10000000-0000-4000-8000-000000000001", email: "admin@lkks.test", role: "admin" },
  staff: { id: "10000000-0000-4000-8000-000000000002", email: "staff@lkks.test", role: "staff" },
  outsider: { id: "10000000-0000-4000-8000-000000000003", email: "outsider@lkks.test", role: null },
};

export async function createDatabase() {
  const db = new PGlite();
  // Supabase owns these roles and auth.uid() in production. This isolated
  // PostgreSQL harness supplies their contract without creating cloud accounts.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text unique not null, email_confirmed_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  const directory = new URL("../../supabase/migrations/", import.meta.url);
  for (const name of (await fs.readdir(directory)).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(await fs.readFile(new URL(name, directory), "utf8"));
  }
  return db;
}
export async function seedAccounts(db) {
  for (const account of Object.values(users)) {
    await db.query("insert into auth.users(id,email) values ($1,$2)", [account.id, account.email]);
    if (account.role) await db.query("insert into public.library_members(library_id,user_id,role) values ($1,$2,$3)", [libraryId, account.id, account.role]);
  }
  await db.exec(`insert into public.books(id,library_id,title,author,publisher,copies,genre_id,subgenre_id) values
    ('20000000-0000-4000-8000-000000000001','${libraryId}','Shared Atlas','','',3,'00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000013'),
    ('20000000-0000-4000-8000-000000000002','${libraryId}','Shared Story','Library Staff','Library Press',2,'00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000021');`);
}
export async function asUser(db, userId, sql, params = []) {
  return db.transaction(async (transaction) => {
    await transaction.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    await transaction.query("select set_config('request.jwt.claim.sub', $1, true)", [userId || ""]);
    return transaction.query(sql, params);
  });
}
