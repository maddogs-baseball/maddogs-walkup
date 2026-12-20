-- MADDOGS 権限方式A：authenticatedユーザー全員に同一の管理権限を付与
-- Supabase SQL Editorで実行。招待した管理者アカウントのみログイン可能にしてください。
create table if not exists public.players (
  id uuid primary key,
  number integer not null,
  name text not null,
  audio_path text,
  start_sec numeric not null default 0,
  duration_sec integer not null default 20 check (duration_sec in (15,20)),
  updated_at timestamptz not null default now()
);
alter table public.players enable row level security;
drop policy if exists "authenticated users can read players" on public.players;
create policy "authenticated users can read players" on public.players for select to authenticated using (true);
drop policy if exists "authenticated users can manage players" on public.players;
-- A方式：ログイン済み管理者は全員、選手データを追加・更新・削除できる
create policy "authenticated users can manage players" on public.players for all to authenticated using (true) with check (true);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('walkup-audio','walkup-audio',false,52428800,array['audio/mpeg','audio/mp4','audio/x-m4a'])
on conflict (id) do nothing;
drop policy if exists "authenticated users can read walkup audio" on storage.objects;
create policy "authenticated users can read walkup audio" on storage.objects for select to authenticated using (bucket_id='walkup-audio');
drop policy if exists "authenticated users can upload walkup audio" on storage.objects;
create policy "authenticated users can upload walkup audio" on storage.objects for insert to authenticated with check (bucket_id='walkup-audio');
drop policy if exists "authenticated users can update walkup audio" on storage.objects;
create policy "authenticated users can update walkup audio" on storage.objects for update to authenticated using (bucket_id='walkup-audio') with check (bucket_id='walkup-audio');
drop policy if exists "authenticated users can delete walkup audio" on storage.objects;
create policy "authenticated users can delete walkup audio" on storage.objects for delete to authenticated using (bucket_id='walkup-audio');
