import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import EmbeddedPostgres from 'embedded-postgres';
import { seedAccounts, users, libraryId } from '../tests/support/database.mjs';

test('independent PostgreSQL sessions serialize receipts and matching contributions', { timeout: 120000 }, async () => {
 const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lkks-concurrency-'));
 const cluster = new EmbeddedPostgres({ databaseDir: directory, user: 'postgres', password: 'isolated-test-only', port: 55439, persistent: true, autoRehydrateSymlinks: true, initdbFlags: ['--encoding=UTF8'] });
 const clients = [];
 try {
  await cluster.initialise(); await cluster.start();
  for(let i=0;i<3;i++){const c=cluster.getPgClient(); await c.connect(); clients.push(c);await c.query("set statement_timeout='15s'; set lock_timeout='10s'");}
  const [a,b,observer]=clients;
  const pids=await Promise.all(clients.map(async c=>(await c.query('select pg_backend_pid() as pid')).rows[0].pid));
  assert.equal(new Set(pids).size,3);
  assert.equal((await observer.query('show listen_addresses')).rows[0].listen_addresses,'localhost');
  console.log('Independent backend PIDs:',pids,'server:',(await observer.query('show server_version')).rows[0].server_version);
  await a.query(`create role anon nologin; create role authenticated nologin; create schema auth;
   create table auth.users(id uuid primary key,email text unique not null,email_confirmed_at timestamptz default now());
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await fs.readdir(migrations)).filter(n=>n.endsWith('.sql')).sort()) await a.query(await fs.readFile(new URL(name,migrations),'utf8'));
  await seedAccounts({query:(...args)=>a.query(...args),exec:sql=>a.query(sql)});
  const input={action:'contribute',title:'Concurrent Book',author:'',publisher:'',genre:'Fiction',sub:'Speculative Fiction',receipt:'30000000-0000-4000-8000-000000000090'};
  async function begin(c){await c.query('begin');await c.query('set local role authenticated');await c.query("select set_config('request.jwt.claim.sub',$1,true)",[users.staff.id]);}
  const mutate=(c,value)=>c.query('select public.mutate_catalog($1,$2) as result',[libraryId,value]);
  async function contention(first,second,rollback=false){
   await begin(a);await mutate(a,first); await begin(b);
   const pending=mutate(b,second);
   let waiting=false;
   for(let i=0;i<100;i++){
    const row=(await observer.query('select wait_event_type,pg_blocking_pids(pid) as blockers from pg_stat_activity where pid=$1',[pids[1]])).rows[0];
    if(row?.wait_event_type==='Lock'&&row.blockers.includes(pids[0])){waiting=true;break;}
    await new Promise(resolve=>setTimeout(resolve,20));
   }
   assert.equal(waiting,true,'second backend must be observed blocked by first backend');
   console.log('Observed backend',pids[1],'blocked by',pids[0],rollback?'before rollback':'before commit');
   await a.query(rollback?'rollback':'commit');await pending;await b.query('commit');
  }
  await contention(input,input);
  assert.equal((await observer.query("select copies from public.books where title='Concurrent Book'")).rows[0].copies,1);
  await contention({...input,receipt:'30000000-0000-4000-8000-000000000091'},{...input,receipt:'30000000-0000-4000-8000-000000000092'});
  assert.equal((await observer.query("select copies from public.books where title='Concurrent Book'")).rows[0].copies,3);
  await contention({...input,receipt:'30000000-0000-4000-8000-000000000093'},{...input,receipt:'30000000-0000-4000-8000-000000000093'},true);
  assert.equal((await observer.query("select copies from public.books where title='Concurrent Book'")).rows[0].copies,4);
  // A different client retries after the original committed response is discarded.
  await begin(b);assert.equal((await mutate(b,input)).rows[0].result.replayed,true);await b.query('commit');
  assert.equal((await observer.query('select count(*)::integer as count from public.contribution_receipts')).rows[0].count,4);
  await observer.query(`create function public.fail_test_history() returns trigger language plpgsql as $$ begin raise exception 'injected history failure'; end $$;
   create trigger fail_history before insert on public.catalog_history for each row execute function public.fail_test_history()`);
  await begin(a);
  await assert.rejects(mutate(a,{...input,receipt:'30000000-0000-4000-8000-000000000094'}),/injected history failure/);
  await a.query('rollback');
  assert.equal((await observer.query("select copies from public.books where title='Concurrent Book'")).rows[0].copies,4);
  assert.equal((await observer.query('select count(*)::integer as count from public.contribution_receipts')).rows[0].count,4);
 // A scan save waits for an in-flight category rename and then lands in the
  // renamed destination; waiting on a deletion reports it instead.
  await observer.query('drop trigger fail_history on public.catalog_history');
  const admin=c=>c.query("select set_config('request.jwt.claim.sub',$1,true)",[users.admin.id]);
  const subgenre='00000000-0000-4000-8000-000000000023';
  const scan=(receipt,title)=>b.query('select public.contribute_scan($1,$2) as result',[libraryId,{receipt,title,author:'',publisher:'',subgenreId:subgenre}]);
  async function race(change,receipt,title){
   await begin(a);await admin(a);await a.query('select public.mutate_taxonomy($1,$2)',[libraryId,{genreId:'00000000-0000-4000-8000-000000000020',...change}]);
   await begin(b);const pending=scan(receipt,title).then(r=>r.rows[0].result,error=>error);
   let waiting=false;
   for(let i=0;i<100&&!waiting;i++){waiting=(await observer.query('select pg_blocking_pids($1) as blockers',[pids[1]])).rows[0].blockers.includes(pids[0]);if(!waiting)await new Promise(resolve=>setTimeout(resolve,20));}
   assert.equal(waiting,true,'scan save must wait for the taxonomy change');
   await a.query('commit');const outcome=await pending;await b.query(outcome instanceof Error?'rollback':'commit');return outcome;
  }
  const renamed=await race({action:'renameSub',subName:'Genre Fiction',name:'Renamed Genre Fiction'},'30000000-0000-4000-8000-000000000095','Renamed Race');
  assert.equal(renamed.book.subgenre_id,subgenre);
  const deleted=await race({action:'deleteSub',subName:'Renamed Genre Fiction',replacementGenreId:'00000000-0000-4000-8000-000000000020',replacementSub:'Manga'},'30000000-0000-4000-8000-000000000096','Deleted Race');
  assert.equal(deleted.code,'LK001');
  assert.equal((await observer.query("select count(*)::integer as count from public.books where title='Deleted Race'")).rows[0].count,0);
 } finally {
  await Promise.allSettled(clients.map(c=>c.query('rollback')));
  await Promise.allSettled(clients.map(c=>c.end()));
  if(cluster.process){
   const binary=path.join(path.dirname(cluster.process.spawnfile),process.platform==='win32'?'pg_ctl.exe':'pg_ctl');
   await promisify(execFile)(binary,['-D',directory,'stop','-m','fast','-w']);
   cluster.process=undefined;
  }
  const resolved=path.resolve(directory);
  assert.equal(path.dirname(resolved),path.resolve(os.tmpdir()));
  assert.ok(path.basename(resolved).startsWith('lkks-concurrency-'));
  await fs.rm(resolved,{recursive:true,force:true});
 }
});
