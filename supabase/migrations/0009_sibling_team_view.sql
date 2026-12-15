-- 同じアカウントが作ったもう1つのチーム（高学年・低学年など）を、メンバーが閲覧できるようにする
-- あるチームのメンバー（保護者・指導者）は、そのチームを作った人が作ったもう一方のチームを「閲覧」の役割で見られる。
-- 見える範囲は、見られる側のチームの「閲覧アカウントに見せる内容」の設定どおり（写真・スキル・メモ・成績・速報）。
-- 変更（編集・招待・役割の変更）は、これまでどおりそのチームに直接入っている人だけ。app.can_edit は変えない。
-- 個人成績が「本人の分だけ」のチームでは、もう一方のチームの人には成績は出ない（ひも付く選手がいないため）。
create or replace function app.role_of(t uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.role from public.memberships m where m.team_id = t and m.user_id = (select auth.uid())),
    (select 'viewer' from public.teams me
       join public.teams sib on sib.created_by = me.created_by and sib.id <> me.id
       join public.memberships m on m.team_id = sib.id and m.user_id = (select auth.uid())
      where me.id = t limit 1)
  )
$$;
