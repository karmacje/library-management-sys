-- Membership writes are narrow, role-checked operations. No client receives
-- direct table write grants or an arbitrary role/library assignment endpoint.
create function public.has_library_role(p_library uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.library_members
    where library_id=p_library and user_id=(select auth.uid()) and role=any(p_roles));
$$;
revoke all on function public.has_library_role(uuid,text[]) from public, anon;
grant execute on function public.has_library_role(uuid,text[]) to authenticated;

create table public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.libraries(id),
  email text not null check (email=lower(btrim(email)) and length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  invited_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  status text not null default 'pending' check (status in ('pending','accepted','cancelled')),
  delivery text not null default 'sending' check (delivery in ('sending','sent','failed','existing-account')),
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz
);
create unique index staff_invitation_pending_email on public.staff_invitations(library_id,email) where status='pending';
alter table public.staff_invitations enable row level security;
create policy invitations_read_admin on public.staff_invitations for select to authenticated
  using (public.has_library_role(library_id,array['admin']));
revoke all on public.staff_invitations from public, anon, authenticated;
grant select on public.staff_invitations to authenticated;

create function public.read_membership_admin(p_library uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_library_role(p_library,array['admin']) then
    raise exception 'Admin membership required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'email',u.email,'role',m.role) order by u.email)
      from public.library_members m join auth.users u on u.id=m.user_id where m.library_id=p_library),'[]'::jsonb),
    'invitations',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at desc)
      from (select id,email,status,delivery,expires_at,created_at from public.staff_invitations where library_id=p_library order by created_at desc limit 100) i),'[]'::jsonb));
end;
$$;

create function public.prepare_staff_invitation(p_library uuid,p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare invitation public.staff_invitations; existing_account boolean;
begin
  -- Serialize membership changes in this single-library application.
  perform 1 from public.libraries where id=p_library for update;
  if not public.has_library_role(p_library,array['admin']) then
    raise exception 'Admin membership required' using errcode='42501';
  end if;
  if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid email' using errcode='22023';
  end if;
  p_email:=lower(btrim(p_email));
  if exists(select 1 from public.library_members m join auth.users u on u.id=m.user_id
    where m.library_id=p_library and lower(u.email)=p_email) then
    raise exception 'Account already has access' using errcode='23505';
  end if;
  update public.staff_invitations set status='cancelled'
    where library_id=p_library and email=p_email and status='pending' and expires_at<=now();
  if exists(select 1 from public.staff_invitations where library_id=p_library and email=p_email and status='pending') then
    raise exception 'Pending invitation already exists' using errcode='23505';
  end if;
  select exists(select 1 from auth.users where lower(email)=p_email and email_confirmed_at is not null) into existing_account;
  insert into public.staff_invitations(library_id,email,invited_by,delivery)
    values(p_library,p_email,auth.uid(),case when existing_account then 'existing-account' else 'sending' end)
    returning * into invitation;
  return jsonb_build_object('id',invitation.id,'existingAccount',existing_account);
end;
$$;

create function public.finish_invitation_delivery(p_library uuid,p_invitation uuid,p_delivery text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_library_role(p_library,array['admin']) then
    raise exception 'Admin membership required' using errcode='42501';
  end if;
  if p_delivery is null or p_delivery not in ('sent','failed') then raise exception 'Invalid delivery' using errcode='22023'; end if;
  update public.staff_invitations set delivery=p_delivery
    where id=p_invitation and library_id=p_library and status='pending' and delivery='sending';
end;
$$;

create function public.cancel_staff_invitation(p_library uuid,p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.libraries where id=p_library for update;
  if not public.has_library_role(p_library,array['admin']) then
    raise exception 'Admin membership required' using errcode='42501';
  end if;
  update public.staff_invitations set status='cancelled' where id=p_invitation and library_id=p_library and status='pending';
end;
$$;

-- Verified Auth identity/email, never user_metadata or client-supplied role.
create function public.check_staff_invitation(p_library uuid,p_invitation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.staff_invitations i join auth.users u on lower(u.email)=i.email
    where i.id=p_invitation and i.library_id=p_library and i.status='pending'
      and i.expires_at>now() and i.delivery<>'failed' and u.id=(select auth.uid()) and u.email_confirmed_at is not null
      and exists(select 1 from public.library_members m where m.library_id=p_library and m.user_id=i.invited_by and m.role='admin'));
$$;

create function public.accept_staff_invitation(p_library uuid,p_invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.libraries where id=p_library for update;
  if not public.check_staff_invitation(p_library,p_invitation) then
    raise exception 'Invitation is unavailable for this account' using errcode='42501';
  end if;
  -- Existing Admins must never be demoted by accepting a Staff invitation.
  insert into public.library_members(library_id,user_id,role) values(p_library,auth.uid(),'staff') on conflict do nothing;
  update public.staff_invitations set status='accepted',accepted_by=auth.uid(),accepted_at=now() where id=p_invitation;
end;
$$;

create function public.remove_staff_member(p_library uuid,p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.libraries where id=p_library for update;
  if not public.has_library_role(p_library,array['admin']) then
    raise exception 'Admin membership required' using errcode='42501';
  end if;
  if not exists(select 1 from public.library_members where library_id=p_library and user_id=p_user and role='staff') then
    raise exception 'Only Staff membership can be removed' using errcode='22023';
  end if;
  delete from public.library_members where library_id=p_library and user_id=p_user and role='staff';
  update public.staff_invitations set status='cancelled' where library_id=p_library
    and (accepted_by=p_user or email=(select lower(email) from auth.users where id=p_user));
end;
$$;

revoke all on function public.read_membership_admin(uuid),public.prepare_staff_invitation(uuid,text),
 public.finish_invitation_delivery(uuid,uuid,text),public.cancel_staff_invitation(uuid,uuid),
 public.check_staff_invitation(uuid,uuid),public.accept_staff_invitation(uuid,uuid),public.remove_staff_member(uuid,uuid) from public, anon;
grant execute on function public.read_membership_admin(uuid),public.prepare_staff_invitation(uuid,text),
 public.finish_invitation_delivery(uuid,uuid,text),public.cancel_staff_invitation(uuid,uuid),
 public.check_staff_invitation(uuid,uuid),public.accept_staff_invitation(uuid,uuid),public.remove_staff_member(uuid,uuid) to authenticated;
