-- 管理者の引き継ぎ：管理者は他のメンバーを管理者にできる。管理者をおりられるのは本人だけで、他に管理者がいるときに限る
create or replace function app.membership_update_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare others int;
begin
  if (select auth.uid()) is null then return new; end if;
  if new.team_id <> old.team_id or new.user_id <> old.user_id then raise exception 'IMMUTABLE'; end if;
  if old.role = 'admin' and new.role <> 'admin' then
    if old.user_id <> (select auth.uid()) then raise exception 'ADMIN_ROLE_FIXED'; end if;
    select count(*) into others from public.memberships m where m.team_id = old.team_id and m.role = 'admin' and m.user_id <> old.user_id;
    if others = 0 then raise exception 'LAST_ADMIN'; end if;
  end if;
  return new;
end $$;
