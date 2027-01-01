-- Only the Books matching this chunk's tuples are returned, so the payload does
-- not grow with the Catalog and the database stays the matching authority.
create function public.read_processing_context(p_library uuid,p_items jsonb default '[]'::jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'taxonomy', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'subgenres', coalesce((
          select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.position, s.id)
          from public.subgenres s
          where s.library_id=p_library and s.genre_id=g.id
        ), '[]'::jsonb)
      ) order by g.position, g.id)
      from public.genres g
      where g.library_id=p_library
    ), '[]'::jsonb),
    'books', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'title', b.title,
        'author', b.author,
        'publisher', b.publisher,
        'genreId', g.id,
        'subgenreId', s.id,
        'genre', g.name,
        'sub', s.name
      ) order by lower(b.title), b.id)
      from public.books b
      join public.genres g on g.id=b.genre_id and g.library_id=b.library_id
      join public.subgenres s on s.id=b.subgenre_id and s.library_id=b.library_id and s.genre_id=b.genre_id
      where b.library_id=p_library and exists (
        select 1 from jsonb_array_elements(p_items) i
        where public.book_match(b.title)=public.book_match(i->>'title')
          and public.book_match(b.author)=public.book_match(i->>'author')
          and public.book_match(b.publisher)=public.book_match(i->>'publisher')
      )
    ), '[]'::jsonb)
  )
  where exists (
    select 1 from public.library_members
    where library_id=p_library and user_id=(select auth.uid())
  );
$$;

revoke all on function public.read_processing_context(uuid,jsonb) from public, anon;
grant execute on function public.read_processing_context(uuid,jsonb) to authenticated;

-- Classification chooses a stable sub-genre identifier; names are resolved only
-- here, under the same library lock that taxonomy changes take, so a rename made
-- while Gemini was working is preserved and a deletion is reported, never
-- replaced with another destination.
create function public.contribute_scan(p_library uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare genre_name text; sub_name text;
begin
 perform 1 from public.library_members where library_id=p_library and user_id=auth.uid() for share;
 if not found then raise exception 'Membership required' using errcode='42501'; end if;
 perform 1 from public.libraries where id=p_library for update;
 -- A matching Book keeps its current category.
 select g.name,s.name into genre_name,sub_name from public.books b
  join public.genres g on g.id=b.genre_id join public.subgenres s on s.id=b.subgenre_id
  where b.library_id=p_library and public.book_match(b.title)=public.book_match(p_input->>'title')
   and public.book_match(b.author)=public.book_match(coalesce(p_input->>'author',''))
   and public.book_match(b.publisher)=public.book_match(coalesce(p_input->>'publisher',''));
 if not found then
  select g.name,s.name into genre_name,sub_name from public.subgenres s join public.genres g on g.id=s.genre_id
   where s.library_id=p_library and s.id=(p_input->>'subgenreId')::uuid;
  if not found and not exists(select 1 from public.contribution_receipts where library_id=p_library and receipt=(p_input->>'receipt')::uuid) then
   raise exception 'Category no longer exists' using errcode='LK001';
  end if;
 end if;
 return public.mutate_catalog(p_library,p_input || jsonb_build_object('action','contribute','genre',genre_name,'sub',sub_name));
end $$;
revoke all on function public.contribute_scan(uuid,jsonb) from public,anon;
grant execute on function public.contribute_scan(uuid,jsonb) to authenticated;
