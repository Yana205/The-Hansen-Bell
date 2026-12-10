-- The Hansen Bell: live game data + asset storage.
-- Anyone can read (the game is public); only signed-in editors can write.
-- After applying: Authentication > Providers > Email > disable "Allow new users to sign up",
-- then add your editor user under Authentication > Users.

create table if not exists public.game_data (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.game_data enable row level security;

-- Only users listed here can write. Add yourself after creating your auth user:
--   insert into public.editors (user_id) select id from auth.users where email = 'you@example.com';
create table if not exists public.editors (user_id uuid primary key references auth.users on delete cascade);
alter table public.editors enable row level security; -- no policies: not readable/writable from the client

create or replace function public.is_editor() returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.editors where user_id = auth.uid()) $$;

drop policy if exists "game_data readable by everyone" on public.game_data;
create policy "game_data readable by everyone" on public.game_data
  for select to anon, authenticated using (true);
drop policy if exists "game_data insert by editors" on public.game_data;
create policy "game_data insert by editors" on public.game_data
  for insert to authenticated with check ((select public.is_editor()));
drop policy if exists "game_data update by editors" on public.game_data;
create policy "game_data update by editors" on public.game_data
  for update to authenticated using ((select public.is_editor())) with check ((select public.is_editor()));

-- realtime: every open game hot-reloads when the row changes
do $$ begin
  alter publication supabase_realtime add table public.game_data;
exception when duplicate_object then null; end $$;

-- public bucket for uploaded backgrounds, panels, sprites, music
insert into storage.buckets (id, name, public) values ('assets', 'assets', true)
  on conflict (id) do nothing;

drop policy if exists "assets upload by editors" on storage.objects;
create policy "assets upload by editors" on storage.objects
  for insert to authenticated with check (bucket_id = 'assets' and (select public.is_editor()));
drop policy if exists "assets update by editors" on storage.objects;
create policy "assets update by editors" on storage.objects
  for update to authenticated using (bucket_id = 'assets' and (select public.is_editor()));
drop policy if exists "assets list by editors" on storage.objects;
create policy "assets list by editors" on storage.objects
  for select to authenticated using (bucket_id = 'assets');
