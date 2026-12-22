import { test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, seedAccounts, asUser, users, libraryId } from "../support/database.mjs";
test("Admin taxonomy preserves identities, rejects duplicates and reassigns occupied categories atomically", async () => {
 const db=await createDatabase();
 try {
  await seedAccounts(db);
  const mutate=(input,user=users.admin.id)=>asUser(db,user,"select public.mutate_taxonomy($1,$2)",[libraryId,input]);
  const genreId="00000000-0000-4000-8000-000000000010";
  const before=(await db.query("select * from public.books order by id")).rows;
  await assert.rejects(mutate({action:"renameGenre",genreId,name:"Denied"},users.staff.id),{code:"42501"});
  await mutate({action:"renameGenre",genreId,name:"Reference Renamed"});
  assert.deepEqual((await db.query("select * from public.books order by id")).rows,before);
  await assert.rejects(mutate({action:"addGenre",name:" reference renamed ",subName:"Duplicate"}),{code:"23505"});
  await mutate({action:"addGenre",name:"New Shelf",subName:"Only Child"});
  const added=(await db.query("select id from public.genres where name='New Shelf'")).rows[0].id;
  await assert.rejects(mutate({action:"deleteSub",genreId:added,subName:"Only Child"}),{code:"22023"});
  await mutate({action:"addSub",genreId:added,name:"Second"});
  const childId=(await db.query("select id from public.subgenres where genre_id=$1 and name='Second'",[added])).rows[0].id;
  await mutate({action:"renameSub",genreId:added,subName:"Second",name:"Renamed Child"});
  assert.equal((await db.query("select id from public.subgenres where genre_id=$1 and name='Renamed Child'",[added])).rows[0].id,childId);
  await assert.rejects(mutate({action:"addSub",genreId:added,name:" renamed child "}),{code:"23505"});
  await mutate({action:"moveGenre",genreId:added});
  assert.equal((await db.query("select id from public.genres order by position,id limit 1")).rows[0].id,added);
  await mutate({action:"moveSub",genreId:added,subName:"Renamed Child"});
  assert.equal((await db.query("select id from public.subgenres where genre_id=$1 order by position,id limit 1",[added])).rows[0].id,childId);
  await assert.rejects(mutate({action:"deleteSub",genreId,subName:"Education, Science, Arts & Literature"}),{code:"22023"});
  assert.deepEqual((await db.query("select * from public.books order by id")).rows,before);
  await mutate({action:"deleteSub",genreId,subName:"Education, Science, Arts & Literature",replacementGenreId:added,replacementSub:"Only Child"});
  assert.equal((await db.query("select genre_id,copies from public.books where title='Shared Atlas'")).rows[0].genre_id,added);
  // Restore the occupied primary genre to exercise its independent deletion path.
  await db.query("update public.books set genre_id=$1,subgenre_id='00000000-0000-4000-8000-000000000011' where title='Shared Atlas'",[genreId]);
  await assert.rejects(mutate({action:"deleteGenre",genreId}),{code:"22023"});
  assert.equal((await db.query("select copies from public.books where genre_id=$1",[genreId])).rows[0].copies,3);
  await mutate({action:"deleteGenre",genreId,replacementGenreId:added,replacementSub:"Renamed Child"});
  assert.equal((await db.query("select genre_id,copies from public.books where title='Shared Atlas'")).rows[0].genre_id,added);
  assert.equal((await db.query("select sum(copies)::int as total from public.books")).rows[0].total,5);
  assert.equal((await asUser(db,users.staff.id,"select * from public.genres")).rows.length,3);
  await assert.rejects(asUser(db,users.admin.id,"delete from public.genres"),{code:"42501"});
 } finally {await db.close();}
});
