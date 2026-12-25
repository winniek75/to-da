-- 成長シートの「コーチからひとこと」。選手ごと・年度ごとに1つ。
-- 表を足すだけなので、既存のデータと今のアプリはそのまま動く。読めるのも書けるのも管理者・編集者だけ
create table if not exists public.player_growth (
  player_id uuid not null references public.players(id) on delete cascade,
  season integer not null check (season between 2000 and 2100),
  team_id uuid not null references public.teams(id) on delete cascade,
  comment text not null default '' check (char_length(comment) <= 200),
  signer text not null default '' check (char_length(signer) <= 30),
  updated_at timestamptz not null default now(),
  primary key (player_id, season)
);
create index if not exists player_growth_team_idx on public.player_growth(team_id);
revoke all on public.player_growth from anon;
grant select, insert, update, delete on public.player_growth to authenticated;
alter table public.player_growth enable row level security;
create policy player_growth_select on public.player_growth for select to authenticated using (app.can_edit(team_id));
create policy player_growth_insert on public.player_growth for insert to authenticated with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy player_growth_update on public.player_growth for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy player_growth_delete on public.player_growth for delete to authenticated using (app.can_edit(team_id));
