-- 運営ダッシュボード：登録者数・チーム数・チームごとの人数と試合数を、運営アカウントだけが見られる
-- 運営アカウントは app.operators に入れる（API非公開のスキーマ。アプリからは追加も一覧もできない）。
-- 登録は SQL エディタなどで行う：
--   insert into app.operators(user_id) select id from auth.users where email = '運営のメールアドレス';

create table app.operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on app.operators from public, anon, authenticated;

create function app.is_operator() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from app.operators o where o.user_id = (select auth.uid())) $$;
revoke all on function app.is_operator() from public, anon, authenticated;

-- メニューに「運営ダッシュボード」を出すかどうか（自分が運営かどうかだけを返す）
create function public.ops_is_operator() returns boolean language sql stable security definer set search_path = '' as
$$ select app.is_operator() $$;

-- ダッシュボードの数字。運営でなければエラーにして何も返さない
create function public.ops_dashboard() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'Asia/Tokyo';
  today date := (now() at time zone tz)::date;
  wk0 date := date_trunc('week', (now() at time zone tz))::date - 77; -- 直近12週（月曜はじまり）
  res jsonb;
begin
  if not app.is_operator() then raise exception 'NOT_OPERATOR' using errcode = '42501'; end if;

  select jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'users', (select count(*) from auth.users),
      'users_confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
      'users_no_team', (select count(*) from auth.users u where not exists (select 1 from public.memberships m where m.user_id = u.id)),
      'active_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
      'active_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
      'new_users_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
      'teams', (select count(*) from public.teams),
      'teams_with_games', (select count(distinct team_id) from public.games),
      'new_teams_30d', (select count(*) from public.teams where created_at > now() - interval '30 days'),
      'players', (select count(*) from public.players),
      'games', (select count(*) from public.games),
      'games_final', (select count(*) from public.games where status = 'final'),
      'games_30d', (select count(*) from public.games where created_at > now() - interval '30 days'),
      'admins', (select count(distinct user_id) from public.memberships where role = 'admin'),
      'editors', (select count(distinct user_id) from public.memberships where role = 'editor'),
      'viewers', (select count(distinct user_id) from public.memberships where role = 'viewer')
    ),
    'weeks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'week', w::date,
        'users', (select count(*) from auth.users u where (u.created_at at time zone tz)::date >= w::date and (u.created_at at time zone tz)::date < w::date + 7),
        'teams', (select count(*) from public.teams t where (t.created_at at time zone tz)::date >= w::date and (t.created_at at time zone tz)::date < w::date + 7),
        'games', (select count(*) from public.games g where (g.created_at at time zone tz)::date >= w::date and (g.created_at at time zone tz)::date < w::date + 7)
      ) order by w), '[]'::jsonb)
      from generate_series(wk0::timestamp, (wk0 + 77)::timestamp, interval '7 days') w
    ),
    'teams', (
      select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
        select jsonb_build_object(
          'name', t.name,
          'created_at', t.created_at,
          'operator', exists (select 1 from app.operators o where o.user_id = t.created_by),
          'admins', (select count(*) from public.memberships m where m.team_id = t.id and m.role = 'admin'),
          'editors', (select count(*) from public.memberships m where m.team_id = t.id and m.role = 'editor'),
          'viewers', (select count(*) from public.memberships m where m.team_id = t.id and m.role = 'viewer'),
          'players', (select count(*) from public.players p where p.team_id = t.id),
          'games', (select count(*) from public.games g where g.team_id = t.id),
          'measurements', (select count(*) from public.measurements ms where ms.team_id = t.id),
          'last_activity', greatest(t.created_at, (select max(g.updated_at) from public.games g where g.team_id = t.id), (select max(ms.created_at) from public.measurements ms where ms.team_id = t.id))
        ) x
        from public.teams t
      ) s
    ),
    'today', today
  ) into res;
  return res;
end $$;

revoke all on function public.ops_is_operator(), public.ops_dashboard() from public, anon;
grant execute on function public.ops_is_operator(), public.ops_dashboard() to authenticated;
