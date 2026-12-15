-- 1つのアカウントが作れるチームは2つまで（高学年・低学年など）。3つ目からは別のアカウントが必要。
-- 数えるのは「自分が作ったチーム」。招待コードで参加するチームは数に入れない。
-- 管理者を引き継いでも作った人の数に入ったままなので、作っては渡すことはできない。チームを削除すれば枠は空く。
-- 既存のチームには影響しない（新しく作るときだけ確認する）。
create or replace function app.team_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if (select count(*) from public.teams t where t.created_by = (select auth.uid())) >= 2 then
    raise exception 'TEAM_LIMIT';
  end if;
  return new;
end $$;
revoke all on function app.team_limit() from public, anon;
drop trigger if exists team_limit on public.teams;
create trigger team_limit before insert on public.teams for each row execute function app.team_limit();
