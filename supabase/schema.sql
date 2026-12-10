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

create policy "game_data readable by everyone" on public.game_data
  for select to anon, authenticated using (true);
create policy "game_data insert by editors" on public.game_data
  for insert to authenticated with check (true);
create policy "game_data update by editors" on public.game_data
  for update to authenticated using (true) with check (true);

-- realtime: every open game hot-reloads when the row changes
alter publication supabase_realtime add table public.game_data;

-- public bucket for uploaded backgrounds, panels, sprites, music
insert into storage.buckets (id, name, public) values ('assets', 'assets', true)
  on conflict (id) do nothing;

create policy "assets upload by editors" on storage.objects
  for insert to authenticated with check (bucket_id = 'assets');
create policy "assets update by editors" on storage.objects
  for update to authenticated using (bucket_id = 'assets');
create policy "assets list by editors" on storage.objects
  for select to authenticated using (bucket_id = 'assets');
