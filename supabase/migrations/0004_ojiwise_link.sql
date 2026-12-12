-- おじワイズの野球なるほどQ&A と TO-DA の選手を「選手コード」で結びつける
-- 前提：ojiwise スキーマ（ojiwise.players と public.ojiwise_save / ojiwise_load）は 2026-12-11 に作成済み。
--
-- 流れ
--   1. 監督・コーチ（管理者・編集者）が TO-DA で選手ごとに選手コードを発行する（qa_issue_code）
--   2. 子どもは Q&A で記録の保存（ひきつぎコード）をしたうえで、保護者の同意のもと選手コードを入れる（ojiwise_link）
--   3. 以後の Q&A の記録は、その選手の学習状況として、そのチームの管理者・編集者だけが見られる（qa_team_progress）
--   4. 保護者・子どもはいつでも Q&A 側で結びつけを外せる（ojiwise_unlink）。監督はコードの再発行・取り消しができる
-- Q&A 側には本名もメールも持たせない。本名は TO-DA の選手名簿だけにある。

-- 1) Q&A の記録に、結びついた選手を持たせる
alter table ojiwise.players
  add column team_id uuid references public.teams(id) on delete set null,
  add column player_id uuid references public.players(id) on delete set null,
  add column linked_at timestamptz,
  add column consent_at timestamptz;
-- 1人の選手に結びつく記録は1つだけ（別の端末でも、ひきつぎコードで同じ記録を使う）
create unique index ojiwise_players_player_uidx on ojiwise.players(player_id) where player_id is not null;
create index ojiwise_players_team_idx on ojiwise.players(team_id) where team_id is not null;

-- 2) 選手コード。1選手につき有効なコードは1つ（再発行すると前のコードは使えなくなる）
create table public.qa_links (
  player_id uuid primary key references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index qa_links_team_idx on public.qa_links(team_id);
alter table public.qa_links enable row level security;
revoke all on public.qa_links from anon, authenticated;  -- Supabase の既定の権限（TRUNCATE など）を外す
grant select, delete on public.qa_links to authenticated;
create policy qa_links_select on public.qa_links for select to authenticated using (app.can_edit(team_id));
create policy qa_links_delete on public.qa_links for delete to authenticated using (app.can_edit(team_id));
-- 発行は qa_issue_code 経由のみ（コードはサーバー側で作る）

-- 3) 選手コードの発行・再発行（管理者・編集者）
create function public.qa_issue_code(p_player uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_team uuid;
  v_code text;
  a constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  i int;
  pos constant int[] := array[0,1,2,3,4,5,10,11];  -- UUIDの版・種別の固定ビットを含まないバイト
begin
  select team_id into v_team from public.players where id = p_player;
  if v_team is null or not app.can_edit(v_team) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  loop
    b := uuid_send(gen_random_uuid());  -- 乱数（拡張機能なしで使える）
    v_code := '';
    foreach i in array pos loop v_code := v_code || substr(a, (get_byte(b, i) % 32) + 1, 1); end loop;
    exit when not exists (select 1 from public.qa_links where code = v_code);
  end loop;
  insert into public.qa_links (player_id, team_id, code) values (p_player, v_team, v_code)
  on conflict (player_id) do update set code = excluded.code, team_id = excluded.team_id, created_by = auth.uid(), created_at = now();
  return v_code;
end $$;

-- 4) Q&A から結びつける（未ログインで呼ばれる。ひきつぎコード＋選手コード＋保護者の同意）
create function public.ojiwise_link(p_code text, p_link text, p_consent boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_hash text;
  v_link public.qa_links%rowtype;
  v_link_code text := upper(regexp_replace(coalesce(p_link, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{10}$' then raise exception 'invalid code' using errcode = '22023'; end if;
  if v_link_code !~ '^[A-HJ-NP-Z2-9]{8}$' then raise exception 'invalid link' using errcode = '22023'; end if;
  if p_consent is not true then raise exception 'consent required' using errcode = '22023'; end if;
  v_hash := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  if not exists (select 1 from ojiwise.players where code_hash = v_hash) then return jsonb_build_object('ok', false, 'reason', 'no_record'); end if;
  select * into v_link from public.qa_links where code = v_link_code;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_link'); end if;
  -- その選手に前に結びついていた別の記録は外す
  update ojiwise.players set team_id = null, player_id = null, linked_at = null, consent_at = null
   where player_id = v_link.player_id and code_hash <> v_hash;
  update ojiwise.players set team_id = v_link.team_id, player_id = v_link.player_id, linked_at = now(), consent_at = now()
   where code_hash = v_hash;
  return jsonb_build_object('ok', true, 'team', (select name from public.teams where id = v_link.team_id));
end $$;

-- 5) Q&A から結びつけを外す（保護者の同意の取り消し）
create function public.ojiwise_unlink(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{10}$' then raise exception 'invalid code' using errcode = '22023'; end if;
  update ojiwise.players set team_id = null, player_id = null, linked_at = null, consent_at = null
   where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  return jsonb_build_object('ok', true);
end $$;

-- 6) ojiwise_load：結びついているチーム名も返す（Q&A の画面に「〇〇とつながっています」と出すため）
create or replace function public.ojiwise_load(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_row ojiwise.players%rowtype;
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{10}$' then
    raise exception 'invalid code' using errcode = '22023';
  end if;
  select * into v_row from ojiwise.players
   where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  if not found then
    return null;
  end if;
  return jsonb_build_object('nick', v_row.nickname, 'xp', v_row.xp, 'data', v_row.data, 'plan', v_row.plan,
    'team', (select name from public.teams where id = v_row.team_id));
end $$;

-- 7) チームの学習状況（管理者・編集者だけ）。結びつけを外した記録やほかのチームの記録は返さない
create function public.qa_team_progress(p_team uuid) returns table (
  player_id uuid, nickname text, xp int, data jsonb, linked_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.can_edit(p_team) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
    select o.player_id, o.nickname, o.xp, o.data, o.linked_at, o.updated_at
      from ojiwise.players o join public.players p on p.id = o.player_id and p.team_id = p_team
     where o.team_id = p_team;
end $$;

revoke all on function public.qa_issue_code(uuid), public.qa_team_progress(uuid) from public, anon;
grant execute on function public.qa_issue_code(uuid), public.qa_team_progress(uuid) to authenticated;
revoke all on function public.ojiwise_link(text, text, boolean), public.ojiwise_unlink(text) from public;
grant execute on function public.ojiwise_link(text, text, boolean), public.ojiwise_unlink(text) to anon, authenticated;
