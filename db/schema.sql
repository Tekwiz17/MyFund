create schema if not exists private;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check (length(trim(name)) between 1 and 60),
 role text not null check(role in ('teen','parent')),
 terms_version text not null check(terms_version='2026-12-02'),
 accepted_at timestamptz not null default now()
);
create table public.family (
 parent_id uuid references public.profiles on delete cascade,
 teen_id uuid references public.profiles on delete cascade,
 primary key(parent_id,teen_id), check(parent_id<>teen_id)
);
create index family_by_teen on public.family(teen_id);
create table private.invites (
 code uuid primary key default gen_random_uuid(),
 maker uuid not null references public.profiles on delete cascade,
 expires timestamptz not null default now()+interval '24 hours'
);
create table public.accounts (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 name text not null check(length(trim(name)) between 1 and 50),
 opening bigint not null check(abs(opening)<=100000000000),
 created timestamptz not null default now(), unique(owner,id)
);
create table public.entries (
 id uuid primary key, owner uuid not null default auth.uid() references public.profiles on delete cascade,
 note text not null check(length(trim(note)) between 1 and 120),
 happened timestamptz not null, created timestamptz not null default now(),
 parts jsonb not null check(jsonb_typeof(parts)='object')
);
create table public.goals (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 name text not null check(length(trim(name)) between 1 and 60),
 target bigint not null check(target between 1 and 100000000000),
 account uuid not null, foreign key(owner,account) references public.accounts(owner,id)
);
create index entries_owner_time on public.entries(owner,happened desc);
create index goals_owner on public.goals(owner);
alter table public.profiles enable row level security;
alter table public.family enable row level security;
alter table public.accounts enable row level security;
alter table public.entries enable row level security;
alter table public.goals enable row level security;
revoke all on public.profiles, public.family, public.accounts, public.entries, public.goals from public,anon,authenticated;
grant select on public.profiles, public.family, public.accounts, public.entries, public.goals to authenticated;
grant insert(id,name,role,terms_version) on public.profiles to authenticated;
grant insert(id,name,opening) on public.accounts to authenticated;
grant insert(id,note,happened,parts) on public.entries to authenticated;
grant insert(id,name,target,account) on public.goals to authenticated;
grant delete on public.family, public.goals to authenticated;
create policy family_read on public.family for select to authenticated using ((select auth.uid()) in(parent_id,teen_id));
create policy family_remove on public.family for delete to authenticated using ((select auth.uid()) in(parent_id,teen_id));
create policy profiles_read on public.profiles for select to authenticated using (id=(select auth.uid()) or exists(select from public.family where (id=parent_id and teen_id=(select auth.uid())) or (id=teen_id and parent_id=(select auth.uid()))));
create policy profiles_add on public.profiles for insert to authenticated with check(id=(select auth.uid()));
do $$ declare t text; begin
 foreach t in array array['accounts','entries','goals'] loop
 execute format('create policy read_records on public.%I for select to authenticated using(owner=(select auth.uid()) or exists(select from public.family where teen_id=owner and parent_id=(select auth.uid())))',t);
 execute format('create policy add_records on public.%I for insert to authenticated with check(owner=(select auth.uid()) and exists(select from public.profiles where id=owner and role=''teen''))',t);
 end loop;
end $$;
create policy remove_goal on public.goals for delete to authenticated using(owner=(select auth.uid()));
create function private.check_parts() returns trigger language plpgsql set search_path='' as $$
declare p record; begin
 if new.parts='{}'::jsonb then raise exception 'Choose an account'; end if;
 for p in select * from jsonb_each(new.parts) loop
 if jsonb_typeof(p.value)<>'number' or p.value::text !~ '^-?[1-9][0-9]{0,11}$' or abs(p.value::text::bigint)>100000000000 or not exists(select from public.accounts where id=p.key::uuid and owner=new.owner) then raise exception 'Invalid account allocation'; end if;
 end loop; return new; end $$;
create trigger validate_entry before insert on public.entries for each row execute function private.check_parts();
create function private.new_invite() returns uuid language plpgsql security definer set search_path='' as $$
declare token uuid; begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 delete from private.invites where maker=auth.uid() or expires<now();
 insert into private.invites(maker) values(auth.uid()) returning code into token; return token;
end $$;
create function private.use_invite(token uuid) returns void language plpgsql security definer set search_path='' as $$
declare sender uuid; me text; them text; begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 delete from private.invites where code=token and expires>now() returning maker into sender;
 select role into me from public.profiles where id=auth.uid();
 select role into them from public.profiles where id=sender;
 if me is null or them is null or me=them then raise exception 'Invite expired, invalid, or for a different role'; end if;
 insert into public.family values(case when me='parent' then auth.uid() else sender end,case when me='teen' then auth.uid() else sender end) on conflict do nothing;
end $$;
create function public.new_invite() returns uuid language sql security invoker set search_path='' as $$select private.new_invite()$$;
create function public.use_invite(token uuid) returns void language sql security invoker set search_path='' as $$select private.use_invite(token)$$;
revoke all on function private.new_invite(),private.use_invite(uuid),public.new_invite(),public.use_invite(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.new_invite(),private.use_invite(uuid),public.new_invite(),public.use_invite(uuid) to authenticated;
