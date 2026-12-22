create function public.book_match(text) returns text language sql immutable strict set search_path='' as $$ select lower(btrim(regexp_replace($1, '\s+', ' ', 'g'))) $$;
create unique index books_match_idx on public.books(library_id,public.book_match(title),public.book_match(author),public.book_match(publisher));
create table public.contribution_receipts (
 library_id uuid not null references public.libraries(id), receipt uuid not null,
 actor uuid not null references auth.users(id), book_id uuid references public.books(id) on delete set null,
 primary key(library_id,receipt)
);
create table public.catalog_history (
 id uuid primary key default gen_random_uuid(), library_id uuid not null references public.libraries(id),
 actor uuid not null references auth.users(id), action text not null, before_record jsonb, after_record jsonb,
 created_at timestamptz not null default now()
);
alter table public.contribution_receipts enable row level security;
alter table public.catalog_history enable row level security;
revoke all on public.contribution_receipts,public.catalog_history from public,anon,authenticated;
grant select on public.catalog_history to authenticated;
create policy history_member on public.catalog_history for select to authenticated using (exists(select 1 from public.library_members m where m.library_id=catalog_history.library_id and m.user_id=auth.uid()));
-- Serialize mutations per library: receipts, corrections and deletion share one
-- lock, so concurrent matching/merge/retry decisions see committed inventory.
create function public.mutate_catalog(p_library uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare old public.books; target public.books; saved public.books; operation text:=p_input->>'action';
 title_value text; author_value text; publisher_value text; genre_value uuid; sub_value uuid; copies_value integer; receipt_value uuid;
begin
 perform 1 from public.library_members where library_id=p_library and user_id=auth.uid() for share;
 if not found then raise exception 'Membership required' using errcode='42501'; end if;
 perform 1 from public.libraries where id=p_library for update;
 if operation='history' then
  return coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id) from (select * from public.catalog_history where library_id=p_library order by created_at desc,id limit 50) h),'[]'::jsonb);
 end if;
 if operation not in ('contribute','correct','delete') or operation is null then raise exception 'Invalid operation' using errcode='22023'; end if;
 if operation='contribute' then
  receipt_value:=(p_input->>'receipt')::uuid;
  if receipt_value is null then raise exception 'Receipt required' using errcode='22023'; end if;
  if exists(select 1 from public.contribution_receipts where library_id=p_library and receipt=receipt_value) then return jsonb_build_object('replayed',true); end if;
 else
  select * into old from public.books where library_id=p_library and id=(p_input->>'id')::uuid for update;
  if not found then raise exception 'Book no longer exists' using errcode='22023'; end if;
 end if;
 if operation='delete' then
  if p_input->>'confirmTitle' is distinct from old.title or (p_input->>'confirmCopies')::integer is distinct from old.copies then raise exception 'Confirm current title and Copies' using errcode='22023'; end if;
  delete from public.books where id=old.id;
 else
  title_value:=btrim(p_input->>'title'); author_value:=coalesce(p_input->>'author',''); publisher_value:=coalesce(p_input->>'publisher','');
  copies_value:=case when operation='contribute' then 1 else (p_input->>'copies')::integer end;
  if title_value is null or public.book_match(title_value)='' or copies_value is null or copies_value<1 then raise exception 'Title and positive integer Copies required' using errcode='22023'; end if;
  select s.genre_id,s.id into genre_value,sub_value from public.subgenres s join public.genres g on g.id=s.genre_id where s.library_id=p_library and g.name=p_input->>'genre' and s.name=p_input->>'sub';
  if sub_value is null then raise exception 'Choose a valid category' using errcode='22023'; end if;
  select * into target from public.books where library_id=p_library and public.book_match(title)=public.book_match(title_value) and public.book_match(author)=public.book_match(author_value) and public.book_match(publisher)=public.book_match(publisher_value) and (old.id is null or id<>old.id) for update;
  if found then
   update public.books set copies=copies+copies_value,updated_at=now() where id=target.id returning * into saved;
   if old.id is not null then
    update public.contribution_receipts set book_id=target.id where library_id=p_library and book_id=old.id;
    delete from public.books where id=old.id;
   end if;
  elsif operation='correct' then
   update public.books set title=title_value,author=author_value,publisher=publisher_value,copies=copies_value,genre_id=genre_value,subgenre_id=sub_value,updated_at=now() where id=old.id returning * into saved;
  else
   insert into public.books(library_id,title,author,publisher,copies,genre_id,subgenre_id) values(p_library,title_value,author_value,publisher_value,1,genre_value,sub_value) returning * into saved;
  end if;
  if operation='contribute' then insert into public.contribution_receipts values(p_library,receipt_value,auth.uid(),saved.id); end if;
 end if;
 insert into public.catalog_history(library_id,actor,action,before_record,after_record) values(p_library,auth.uid(),operation,to_jsonb(old),to_jsonb(saved));
 return jsonb_build_object('book',to_jsonb(saved),'replayed',false);
end $$;
revoke all on function public.mutate_catalog(uuid,jsonb) from public,anon;
grant execute on function public.mutate_catalog(uuid,jsonb) to authenticated;
