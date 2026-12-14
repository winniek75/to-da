-- 保護者（閲覧メンバー）が試合の速報・スコアを見たかを数える
-- 目的：自チームモニターの目標「保護者の閲覧 70%」を、手で数えずにアプリの数字で確かめる
-- 記録するのは「どの閲覧メンバーが、どの試合を見たか」と回数・日時だけ。見た画面や操作は残さない
-- 見られるのはそのチームの管理者・編集者だけ（保護者どうしでは見えない）

create table public.game_views (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  times int not null default 1,
  primary key (game_id, user_id)
);
create index game_views_team_idx on public.game_views(team_id);
alter table public.game_views enable row level security;
revoke all on public.game_views from anon, authenticated;
grant select on public.game_views to authenticated;
create policy game_views_select on public.game_views for select to authenticated using (app.can_edit(team_id));
-- 書き込みは log_game_view 経由のみ（本人の分だけ、閲覧メンバーのときだけ）

create function public.log_game_view(p_game uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_team uuid;
begin
  if (select auth.uid()) is null then return; end if;
  select team_id into v_team from public.games where id = p_game;
  if v_team is null or app.role_of(v_team) is distinct from 'viewer' then return; end if;
  insert into public.game_views (game_id, user_id, team_id) values (p_game, (select auth.uid()), v_team)
  on conflict (game_id, user_id) do update set last_at = now(), times = public.game_views.times + 1;
end $$;
revoke all on function public.log_game_view(uuid) from public, anon;
grant execute on function public.log_game_view(uuid) to authenticated;
