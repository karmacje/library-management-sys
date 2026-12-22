create function public.mutate_taxonomy(p_library uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g uuid; s uuid; replacement public.subgenres; op text:=p_input->>'action'; n text:=btrim(p_input->>'name');
begin
 perform 1 from public.library_members where library_id=p_library and user_id=auth.uid() and role='admin' for share;
 if not found then raise exception 'Admin required' using errcode='42501'; end if;
 perform 1 from public.libraries where id=p_library for update;
 g:=(p_input->>'genreId')::uuid;
 if op='addGenre' then
  insert into public.genres(library_id,name,position) values(p_library,n,(select coalesce(max(position),-1)+1 from public.genres where library_id=p_library)) returning id into g;
  insert into public.subgenres(library_id,genre_id,name,position) values(p_library,g,btrim(p_input->>'subName'),0);
 else
  perform 1 from public.genres where id=g and library_id=p_library;
  if not found then raise exception 'Genre missing' using errcode='22023'; end if;
  select id into s from public.subgenres where library_id=p_library and genre_id=g and name=p_input->>'subName';
  if op='renameGenre' then update public.genres set name=n where id=g;
  elsif op='addSub' then insert into public.subgenres(library_id,genre_id,name,position) values(p_library,g,n,(select coalesce(max(position),-1)+1 from public.subgenres where genre_id=g));
  elsif op in ('renameSub','moveSub','deleteSub') then
   if s is null then raise exception 'Sub-genre missing' using errcode='22023'; end if;
   if op='renameSub' then update public.subgenres set name=n where id=s;
   elsif op='moveSub' then
    update public.subgenres set position=position+1 where genre_id=g;
    update public.subgenres set position=0 where id=s;
   else
    if (select count(*) from public.subgenres where genre_id=g)<=1 then raise exception 'Keep one sub-genre' using errcode='22023'; end if;
    if exists(select 1 from public.books where subgenre_id=s) then
     select * into replacement from public.subgenres where library_id=p_library and genre_id=(p_input->>'replacementGenreId')::uuid and name=p_input->>'replacementSub' and id<>s;
     if not found then raise exception 'Replacement required' using errcode='22023'; end if;
     update public.books set genre_id=replacement.genre_id,subgenre_id=replacement.id,updated_at=now() where subgenre_id=s;
    end if;
    delete from public.subgenres where id=s;
   end if;
  elsif op='moveGenre' then
   update public.genres set position=position+1 where library_id=p_library;
   update public.genres set position=0 where id=g;
  elsif op='deleteGenre' then
   if exists(select 1 from public.books where genre_id=g) then
    select * into replacement from public.subgenres where library_id=p_library and genre_id=(p_input->>'replacementGenreId')::uuid and name=p_input->>'replacementSub' and genre_id<>g;
    if not found then raise exception 'Replacement required' using errcode='22023'; end if;
    update public.books set genre_id=replacement.genre_id,subgenre_id=replacement.id,updated_at=now() where genre_id=g;
   end if;
   delete from public.subgenres where genre_id=g;
   delete from public.genres where id=g;
  else raise exception 'Invalid taxonomy operation' using errcode='22023';
  end if;
 end if;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.mutate_taxonomy(uuid,jsonb) from public,anon;
grant execute on function public.mutate_taxonomy(uuid,jsonb) to authenticated;
