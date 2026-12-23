-- Einmal im SQL-Editor von Supabase ausführen. Danach die Konten eintragen, siehe README.
create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  person text not null unique check (person in ('a','b'))
);
create table public.docs (
  col text not null check (col in ('log','moves','blocks','food','settings','weather','config')),
  id text not null check (length(id) between 1 and 80),
  data jsonb not null check (pg_column_size(data) < 100000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (col, id)
);
create function public.stamp() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at = now(); new.updated_by = auth.uid(); return new; end $$;
create trigger stamp before insert or update on public.docs for each row execute function public.stamp();

alter table public.members enable row level security;
alter table public.docs enable row level security;
revoke all on public.members, public.docs from anon, authenticated;
grant select on public.members to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant all on public.members, public.docs to service_role;

-- Jeder sieht nur die eigene Mitgliedschaft. Eintragen kann sie nur der Besitzer im SQL-Editor.
create policy eigene on public.members for select to authenticated using (user_id = (select auth.uid()));
-- Lesen dürfen nur Mitglieder. Wetter und Plan schreibt nur der Abgleich, alles andere beide Mitglieder.
create policy lesen on public.docs for select to authenticated
  using (exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy anlegen on public.docs for insert to authenticated
  with check (col not in ('weather','config') and exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy aendern on public.docs for update to authenticated
  using (col not in ('weather','config') and exists (select 1 from public.members m where m.user_id = (select auth.uid())))
  with check (col not in ('weather','config') and exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy loeschen on public.docs for delete to authenticated
  using (col not in ('weather','config') and exists (select 1 from public.members m where m.user_id = (select auth.uid())));

alter publication supabase_realtime add table public.docs;
