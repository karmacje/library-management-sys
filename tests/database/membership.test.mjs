import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, seedAccounts, asUser, users, libraryId } from "../support/database.mjs";

const prepare = (db, actor, email) => asUser(db, actor, "select public.prepare_staff_invitation($1,$2) as invitation", [libraryId, email]);
const accept = (db, actor, invitation) => asUser(db, actor, "select public.accept_staff_invitation($1,$2)", [libraryId, invitation]);

test("only Admins prepare invitations or enumerate access; direct RLS writes and Staff taxonomy administration fail", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    for (const actor of [null, users.staff.id, users.outsider.id]) {
      await assert.rejects(prepare(db, actor, "recipient@lkks.test"), { code: "42501" });
      await assert.rejects(asUser(db, actor, "select public.read_membership_admin($1)", [libraryId]), { code: "42501" });
    }
    const invite = (await prepare(db, users.admin.id, "Recipient@lkks.test")).rows[0].invitation;
    assert.equal(invite.existingAccount, false);
    assert.equal((await asUser(db, users.staff.id, "select * from public.staff_invitations")).rows.length, 0);
    assert.equal((await asUser(db, users.admin.id, "select * from public.staff_invitations")).rows[0].email, "recipient@lkks.test");
    const access = (await asUser(db, users.admin.id, "select public.read_membership_admin($1) as data", [libraryId])).rows[0].data;
    assert.equal(access.members.length, 2);
    assert.equal(access.invitations[0].email, "recipient@lkks.test");
    for (const table of ["staff_invitations", "library_members", "genres", "subgenres"]) {
      await assert.rejects(asUser(db, users.staff.id, `delete from public.${table}`), { code: "42501" });
    }
    await assert.rejects(asUser(db, users.staff.id, "select public.finish_invitation_delivery($1,$2,'sent')", [libraryId, invite.id]), { code: "42501" });
    await assert.rejects(asUser(db, users.staff.id, "select public.remove_staff_member($1,$2)", [libraryId, users.admin.id]), { code: "42501" });
    await assert.rejects(asUser(db, users.staff.id, "select public.cancel_staff_invitation($1,$2)", [libraryId, invite.id]), { code: "42501" });
    const rights = (await asUser(db, users.staff.id, "select public.has_library_role($1,array['admin','staff']) as edit, public.has_library_role($1,array['admin']) as administer", [libraryId])).rows[0];
    assert.deepEqual(rights, { edit: true, administer: false });
  } finally { await db.close(); }
});

test("acceptance binds a confirmed email, grants only Staff atomically, and revoked invitations cannot restore access", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    const invite = (await prepare(db, users.admin.id, users.outsider.email)).rows[0].invitation;
    assert.equal(invite.existingAccount, true);
    await assert.rejects(accept(db, users.staff.id, invite.id), { code: "42501" });
    await assert.rejects(prepare(db, users.admin.id, users.outsider.email.toUpperCase()), { code: "23505" });
    await accept(db, users.outsider.id, invite.id);
    assert.equal((await asUser(db, users.outsider.id, "select * from public.books")).rows.length, 2);
    assert.equal((await db.query("select role from public.library_members where user_id=$1", [users.outsider.id])).rows[0].role, "staff");
    assert.equal((await db.query("select status from public.staff_invitations where id=$1", [invite.id])).rows[0].status, "accepted");
    const access = (await asUser(db, users.admin.id, "select public.read_membership_admin($1) as data", [libraryId])).rows[0].data;
    assert.equal(access.members.find((member) => member.id === users.outsider.id).role, "staff");
    assert.equal(access.invitations[0].status, "accepted");
    await asUser(db, users.admin.id, "select public.remove_staff_member($1,$2)", [libraryId, users.outsider.id]);
    await assert.rejects(accept(db, users.outsider.id, invite.id), { code: "42501" });
    assert.equal((await asUser(db, users.outsider.id, "select * from public.books")).rows.length, 0);
    await assert.rejects(asUser(db, users.admin.id, "select public.remove_staff_member($1,$2)", [libraryId, users.admin.id]), { code: "22023" });
    assert.equal((await db.query("select role from public.library_members where user_id=$1", [users.admin.id])).rows[0].role, "admin");
  } finally { await db.close(); }
});

test("cancelled, expired, failed, unconfirmed, foreign-library, and owner-revoked invitations cannot grant membership", async () => {
  const db = await createDatabase();
  try {
    await seedAccounts(db);
    const invite = (await prepare(db, users.admin.id, users.outsider.email)).rows[0].invitation;
    await asUser(db, users.admin.id, "select public.cancel_staff_invitation($1,$2)", [libraryId, invite.id]);
    await assert.rejects(accept(db, users.outsider.id, invite.id), { code: "42501" });
    const next = (await prepare(db, users.admin.id, users.outsider.email)).rows[0].invitation;
    await db.query("update public.staff_invitations set expires_at=now()-interval '1 day' where id=$1", [next.id]);
    await assert.rejects(accept(db, users.outsider.id, next.id), { code: "42501" });
    await db.query("update public.staff_invitations set expires_at=now()+interval '1 day',delivery='failed' where id=$1", [next.id]);
    await assert.rejects(accept(db, users.outsider.id, next.id), { code: "42501" });
    await db.query("update public.staff_invitations set delivery='sent' where id=$1", [next.id]);
    await db.query("update auth.users set email_confirmed_at=null where id=$1", [users.outsider.id]);
    await assert.rejects(accept(db, users.outsider.id, next.id), { code: "42501" });
    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [users.outsider.id]);
    await assert.rejects(asUser(db, users.outsider.id, "select public.accept_staff_invitation($1,$2)", ["99999999-0000-4000-8000-000000000001", next.id]), { code: "42501" });
    await db.query("delete from public.library_members where user_id=$1", [users.admin.id]);
    await assert.rejects(accept(db, users.outsider.id, next.id), { code: "42501" });
    assert.equal((await db.query("select * from public.library_members where user_id=$1", [users.outsider.id])).rows.length, 0);
  } finally { await db.close(); }
});
