-- 測定記録（50m走・遠投・球速など）。1回の測定が1行。
-- 種目は画面側の一覧（src/measure.js）のキーを入れる。あとで種目を足せるよう、データベースでは長さだけ確かめる。
-- 書けるのは管理者・編集者（コーチ）。見えるのは、チームの「閲覧アカウントに見せる内容」の meas の設定どおり：
--   all  = 全員分（チームのトップ3・平均も見える）
--   self = 本人（ひも付いたお子さん）の分だけ（設定がまだないチームはこれ）
--   none = 見せない
-- 新しい表を足すだけなので、既存のデータと今のアプリには影響しない。
create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  event text not null check (char_length(event) between 1 and 20),
  value numeric(7,2) not null check (value > 0 and value < 10000),
  measured_on date not null default current_date,
  note text not null default '' check (char_length(note) <= 100),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists measurements_team_idx on public.measurements(team_id, measured_on);
create index if not exists measurements_player_idx on public.measurements(player_id, event, measured_on);

grant select, insert, update, delete on public.measurements to authenticated;
alter table public.measurements enable row level security;

-- 選手がそのチームの選手であること（ほかのチームの選手に記録をつけられないように）
create or replace function app.player_in_team(p uuid, t uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.players pl where pl.id = p and pl.team_id = t) $$;
revoke all on function app.player_in_team(uuid, uuid) from public, anon;
grant execute on function app.player_in_team(uuid, uuid) to authenticated;

drop policy if exists meas_select on public.measurements;
drop policy if exists meas_insert on public.measurements;
drop policy if exists meas_update on public.measurements;
drop policy if exists meas_delete on public.measurements;
create policy meas_select on public.measurements for select to authenticated using (
  app.can_edit(team_id) or (app.role_of(team_id) is not null and (
    coalesce(app.perm(team_id, 'meas'), 'self') = 'all'
    or (coalesce(app.perm(team_id, 'meas'), 'self') = 'self' and player_id = app.my_player(team_id))
  ))
);
create policy meas_insert on public.measurements for insert to authenticated with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy meas_update on public.measurements for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id) and app.player_in_team(player_id, team_id));
create policy meas_delete on public.measurements for delete to authenticated using (app.can_edit(team_id));
