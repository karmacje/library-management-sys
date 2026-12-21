-- One shared library. No application role may mutate the initial read-only
-- Catalog slice; later tickets add narrowly authorized write operations.
create table public.libraries (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check (singleton),
  name text not null check (length(btrim(name)) between 1 and 120)
);
create table public.library_members (
  library_id uuid not null references public.libraries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'staff')),
  primary key (library_id, user_id)
);
create index library_members_user_idx on public.library_members(user_id, library_id);
create table public.genres (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.libraries(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  position integer not null check (position >= 0),
  unique (library_id, id)
);
create unique index genres_name_idx on public.genres(library_id, lower(btrim(name)));
create table public.subgenres (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  genre_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  position integer not null check (position >= 0),
  foreign key (library_id, genre_id) references public.genres(library_id, id),
  unique (library_id, genre_id, id)
);
create unique index subgenres_name_idx on public.subgenres(library_id, genre_id, lower(btrim(name)));
create table public.books (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.libraries(id),
  title text not null check (length(btrim(title)) between 1 and 1000),
  author text not null default '' check (length(author) <= 1000),
  publisher text not null default '' check (length(publisher) <= 1000),
  copies integer not null check (copies > 0),
  genre_id uuid not null,
  subgenre_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (library_id, genre_id, subgenre_id)
    references public.subgenres(library_id, genre_id, id)
);
create index books_category_idx on public.books(library_id, genre_id, subgenre_id);

alter table public.libraries enable row level security;
alter table public.library_members enable row level security;
alter table public.genres enable row level security;
alter table public.subgenres enable row level security;
alter table public.books enable row level security;

-- The self-membership policy avoids recursive membership-policy lookups.
create policy membership_read_self on public.library_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy library_read_member on public.libraries for select to authenticated
  using (exists (select 1 from public.library_members m where m.library_id = libraries.id and m.user_id = (select auth.uid())));
create policy genre_read_member on public.genres for select to authenticated
  using (exists (select 1 from public.library_members m where m.library_id = genres.library_id and m.user_id = (select auth.uid())));
create policy subgenre_read_member on public.subgenres for select to authenticated
  using (exists (select 1 from public.library_members m where m.library_id = subgenres.library_id and m.user_id = (select auth.uid())));
create policy book_read_member on public.books for select to authenticated
  using (exists (select 1 from public.library_members m where m.library_id = books.library_id and m.user_id = (select auth.uid())));

-- Override platform default grants explicitly; knowing a publishable key must
-- never grant write access, membership, or anonymous Catalog access.
revoke all on public.libraries, public.library_members, public.genres, public.subgenres, public.books from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.libraries, public.library_members, public.genres, public.subgenres, public.books to authenticated;

insert into public.libraries(id, name) values
 ('00000000-0000-4000-8000-000000000001', 'LKKS Library');
insert into public.genres(id,library_id,name,position) values
 ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','Non-Fiction',0),
 ('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000001','Fiction',1),
 ('00000000-0000-4000-8000-000000000030','00000000-0000-4000-8000-000000000001','Children’s Books',2);
insert into public.subgenres(id,library_id,genre_id,name,position) values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','Biography, History & Society',0),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','Self-Help, Lifestyle & Practical',1),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','Education, Science, Arts & Literature',2),
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Speculative Fiction',0),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Literary & Historical Fiction',1),
 ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Genre Fiction',2),
 ('00000000-0000-4000-8000-000000000024','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Manga',3),
 ('00000000-0000-4000-8000-000000000025','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Graphics',4),
 ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030','Early Children’s Books',0),
 ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030','Children’s Fiction',1),
 ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030','Children’s Non-Fiction',2);

-- Invoker rights deliberately retain the caller's RLS. The membership check is
-- explicit so nonmembers get denied rather than a misleading empty Catalog.
create function public.read_catalog(
  p_library uuid, p_genre text default 'All Books', p_sub text default '',
  p_search text default '', p_sort text default 'title', p_page integer default 1
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb;
begin
  if not exists (select 1 from public.library_members where library_id = p_library and user_id = (select auth.uid())) then
    raise exception 'Library membership required' using errcode = '42501';
  end if;
  if p_genre is null or p_sub is null or p_search is null or p_sort is null or p_page is null
     or length(p_genre) > 120 or length(p_sub) > 120 or length(p_search) > 120
     or p_sort not in ('title','copies') or p_page < 1 or p_page > 100000 then
    raise exception 'Invalid Catalog query' using errcode = '22023';
  end if;
  with all_books as (
    select b.id, b.title, b.author, b.publisher, b.copies, g.name as genre, s.name as sub
    from public.books b
    join public.genres g on g.id=b.genre_id and g.library_id=b.library_id
    join public.subgenres s on s.id=b.subgenre_id and s.library_id=b.library_id and s.genre_id=b.genre_id
    where b.library_id=p_library
  ), filtered as (
    select * from all_books
    where (p_genre='All Books' or genre=p_genre) and (p_sub='' or sub=p_sub)
      and (p_search='' or position(lower(p_search) in lower(title || ' ' || author || ' ' || publisher)) > 0)
  ), metrics as (
    select count(*) as titles, coalesce(sum(copies),0) as copies from filtered
  ), bounds as (
    select greatest(1, ceil(titles::numeric/8)::integer) as pages from metrics
  ), selected as (
    select * from filtered
    order by case when p_sort='copies' then copies end desc, lower(title), id
    offset ((least(p_page,(select pages from bounds))-1)*8) limit 8
  )
  select jsonb_build_object(
    'libraryName', (select name from public.libraries where id=p_library),
    'taxonomy', coalesce((select jsonb_agg(jsonb_build_object(
      'id',g.id,'name',g.name,'children',coalesce((select jsonb_agg(s.name order by s.position,s.id)
       from public.subgenres s where s.library_id=p_library and s.genre_id=g.id),'[]'::jsonb)
    ) order by g.position,g.id) from public.genres g where g.library_id=p_library),'[]'::jsonb),
    'books', coalesce((select jsonb_agg(to_jsonb(selected) order by
      case when p_sort='copies' then copies end desc,lower(title),id) from selected),'[]'::jsonb),
    'totalTitles', (select count(*) from all_books),
    'totalCopies', (select coalesce(sum(copies),0) from all_books),
    'matchedTitles', (select titles from metrics), 'matchedCopies', (select copies from metrics),
    'page', least(p_page,(select pages from bounds)), 'maxPages', (select pages from bounds),
    'genreCounts', coalesce((select jsonb_object_agg(genre,n) from
      (select genre,count(*) as n from all_books group by genre) grouped),'{}'::jsonb),
    'subCounts', coalesce((select jsonb_object_agg(sub,n) from
      (select sub,count(*) as n from all_books where p_genre='All Books' or genre=p_genre group by sub) grouped),'{}'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.read_catalog(uuid,text,text,text,text,integer) from public, anon;
grant execute on function public.read_catalog(uuid,text,text,text,text,integer) to authenticated;
