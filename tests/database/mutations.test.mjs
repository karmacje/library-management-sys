import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, seedAccounts, asUser, users, libraryId } from '../support/database.mjs';
const sample = { action:'contribute',receipt:'30000000-0000-4000-8000-000000000001',title:' New   BOOK ',author:'',publisher:'',genre:'Fiction',sub:'Speculative Fiction' };
test('contributions commit once, preserve matching/category, corrections merge and deletion leaves receipts safe', async () => {
 const db=await createDatabase(); try {
  await seedAccounts(db);
  const mutate=(input,user=users.staff.id)=>asUser(db,user,'select public.mutate_catalog($1,$2) as result',[libraryId,input]);
  await assert.rejects(mutate(sample,users.outsider.id),{code:'42501'});
  await assert.rejects(mutate(sample,null),{code:'42501'});
  await Promise.all([mutate(sample),mutate(sample)]);
  let books=(await db.query("select * from public.books where public.book_match(title)='new book'")).rows;
  assert.equal(books.length,1); assert.equal(books[0].copies,1);
  await mutate({...sample,receipt:'30000000-0000-4000-8000-000000000002',title:'new book'});
  books=(await db.query("select * from public.books where public.book_match(title)='new book'")).rows;
  assert.equal(books[0].copies,2);
  await mutate({...sample,action:'correct',id:books[0].id,title:'Shared Atlas',copies:2,genre:'Fiction',sub:'Manga'});
  const target=(await db.query("select * from public.books where title='Shared Atlas'")).rows[0];
  assert.equal(target.copies,5); assert.equal(target.genre_id,'00000000-0000-4000-8000-000000000010');
  await mutate(sample); assert.equal((await db.query('select copies from public.books where id=$1',[target.id])).rows[0].copies,5);
  await assert.rejects(mutate({action:'delete',id:target.id,confirmTitle:target.title,confirmCopies:4}),{code:'22023'});
  await mutate({action:'delete',id:target.id,confirmTitle:target.title,confirmCopies:5});
  await mutate(sample); assert.equal((await db.query("select * from public.books where title='Shared Atlas'")).rows.length,0);
  assert.equal((await db.query('select * from public.contribution_receipts')).rows.length,2);
  assert.equal((await db.query('select * from public.catalog_history')).rows.length,4);
  await assert.rejects(mutate({...sample,receipt:'30000000-0000-4000-8000-000000000003',sub:'missing'}),{code:'22023'});
  assert.equal((await db.query('select * from public.contribution_receipts')).rows.length,2);
  await assert.rejects(asUser(db,users.staff.id,'delete from public.books'),{code:'42501'});
 } finally {await db.close();}
});
test('matching preserves punctuation, accents and exact blanks', async()=>{
 const db=await createDatabase();try {
  assert.deepEqual((await db.query("select public.book_match('  A   B ') as value")).rows,[{value:'a b'}]);
  assert.equal((await db.query("select public.book_match('é')<>public.book_match('e') and public.book_match('a!')<>public.book_match('a') and public.book_match('')<>public.book_match('author') as valid")).rows[0].valid,true);
 }finally{await db.close();}
});
