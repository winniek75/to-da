-- 試合まとめの「監督からひとこと」と、卒団ブックの材料。
-- 列と表を足すだけなので、既存のデータと今のアプリはそのまま動く。
alter table public.games add column if not exists comment text not null default '' check (char_length(comment) <= 120);

-- 卒団ブック：ローマ字・メッセージ・表紙の大きい写真。読めるのも書けるのも管理者・編集者だけ
create table if not exists public.player_books (
  player_id uuid primary key references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  romaji text not null default '' check (char_length(romaji) <= 14),
  message text not null default '' check (char_length(message) <= 200),
  signer text not null default '' check (char_length(signer) <= 30),
  photo text check (char_length(photo) <= 900000),
  face jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists player_books_team_idx on public.player_books(team_id);
revoke all on public.player_books from anon;
grant select, insert, update, delete on public.player_books to authenticated;
alter table public.player_books enable row level security;
create policy player_books_select on public.player_books for select to authenticated using (app.can_edit(team_id));
create policy player_books_insert on public.player_books for insert to authenticated with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy player_books_update on public.player_books for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy player_books_delete on public.player_books for delete to authenticated using (app.can_edit(team_id));
