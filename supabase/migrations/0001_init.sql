-- TO-DA 投打：スキーマ・権限ルール
create schema if not exists app;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  pitch_limit int not null default 70 check (pitch_limit between 20 and 200),
  perm jsonb not null default '{"live":true,"stats":"all","photo":true,"skill":false,"memo":false}'::jsonb,
  lineup jsonb not null default '[]'::jsonb,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  no int not null default 0,
  name text not null check (char_length(name) between 1 and 40),
  grade text not null default '',
  bt text not null default '',
  positions int[] not null default '{}',
  created_at timestamptz not null default now()
);
create index players_team_idx on public.players(team_id);
create table public.memberships (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor','viewer')),
  player_id uuid references public.players(id) on delete set null,
  display_name text not null default '' check (char_length(display_name) <= 40),
  invite_code text,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);
create table public.invites (
  code text primary key check (char_length(code) between 8 and 40),
  team_id uuid not null references public.teams(id) on delete cascade,
  role text not null check (role in ('editor','viewer')),
  player_id uuid references public.players(id) on delete cascade,
  label text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index invites_team_idx on public.invites(team_id);
create table public.player_skills (
  player_id uuid primary key references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  skills int[] not null default '{3,3,3,3,3,3}'
);
create table public.player_memos (
  player_id uuid primary key references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  memo text not null default '' check (char_length(memo) <= 400)
);
create table public.player_photos (
  player_id uuid primary key references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  data text not null check (char_length(data) <= 200000)
);
create table public.games (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  season int not null,
  played_on date not null default current_date,
  opponent text not null default '' check (char_length(opponent) <= 40),
  kind text not null default '',
  first int not null default 0 check (first in (0,1)),
  status text not null default 'live' check (status in ('live','final')),
  us int not null default 0,
  them int not null default 0,
  pitch jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index games_team_idx on public.games(team_id, played_on desc);
create table public.game_states (
  game_id uuid primary key references public.games(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  state jsonb not null,
  lineup jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create table public.game_lines (
  game_id uuid not null references public.games(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  season int not null,
  pa int not null default 0, ab int not null default 0, h int not null default 0, rbi int not null default 0,
  run int not null default 0, bb int not null default 0, k int not null default 0, sb int not null default 0,
  primary key (game_id, player_id)
);
create index game_lines_team_idx on public.game_lines(team_id, season);

-- 権限判定用の関数（API非公開のスキーマに置く）
create function app.role_of(t uuid) returns text language sql stable security definer set search_path = '' as
$$ select m.role from public.memberships m where m.team_id = t and m.user_id = (select auth.uid()) $$;
create function app.can_edit(t uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select m.role in ('admin','editor') from public.memberships m where m.team_id = t and m.user_id = (select auth.uid())), false) $$;
create function app.my_player(t uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select m.player_id from public.memberships m where m.team_id = t and m.user_id = (select auth.uid()) $$;
create function app.perm(t uuid, k text) returns text language sql stable security definer set search_path = '' as
$$ select tm.perm ->> k from public.teams tm where tm.id = t $$;

-- チーム作成時：作成者を管理者として登録
create function app.team_bootstrap() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.bootstrap_team', new.id::text, true);
  insert into public.memberships(team_id, user_id, role, display_name) values (new.id, new.created_by, 'admin', '管理者');
  perform set_config('app.bootstrap_team', '', true);
  return new;
end $$;
create trigger team_bootstrap after insert on public.teams for each row execute function app.team_bootstrap();

-- 参加：招待コードからチーム・役割・ひも付け選手を決める（利用者が自分で指定することはできない）
create function app.membership_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare inv public.invites%rowtype;
begin
  if coalesce(current_setting('app.bootstrap_team', true), '') = new.team_id::text then return new; end if;
  if (select auth.uid()) is null then return new; end if;
  select * into inv from public.invites i where i.code = new.invite_code and i.expires_at > now();
  if not found then raise exception 'INVITE_INVALID'; end if;
  new.team_id := inv.team_id; new.role := inv.role; new.player_id := inv.player_id; new.user_id := (select auth.uid());
  return new;
end $$;
create trigger membership_guard before insert on public.memberships for each row execute function app.membership_guard();

-- 役割変更の制限：管理者だけが、編集⇔閲覧とひも付け選手を変えられる
create function app.membership_update_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.team_id <> old.team_id or new.user_id <> old.user_id then raise exception 'IMMUTABLE'; end if;
  if old.role = 'admin' or new.role = 'admin' then
    if new.role <> old.role then raise exception 'ADMIN_ROLE_FIXED'; end if;
  end if;
  return new;
end $$;
create trigger membership_update_guard before update on public.memberships for each row execute function app.membership_update_guard();

create function app.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
create trigger games_touch before update on public.games for each row execute function app.touch();
create trigger game_states_touch before update on public.game_states for each row execute function app.touch();

revoke all on all functions in schema app from public, anon;
grant usage on schema app to authenticated;
grant execute on function app.role_of(uuid), app.can_edit(uuid), app.my_player(uuid), app.perm(uuid, text) to authenticated;

-- Data API への公開（ログイン済みのみ）と行レベルの権限
grant select, insert, update, delete on public.teams, public.players, public.memberships, public.invites,
  public.player_skills, public.player_memos, public.player_photos, public.games, public.game_states, public.game_lines to authenticated;

alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.memberships enable row level security;
alter table public.invites enable row level security;
alter table public.player_skills enable row level security;
alter table public.player_memos enable row level security;
alter table public.player_photos enable row level security;
alter table public.games enable row level security;
alter table public.game_states enable row level security;
alter table public.game_lines enable row level security;

create policy teams_select on public.teams for select to authenticated using (created_by = (select auth.uid()) or app.role_of(id) is not null);
create policy teams_insert on public.teams for insert to authenticated with check (created_by = (select auth.uid()));
create policy teams_update on public.teams for update to authenticated using (app.can_edit(id)) with check (app.can_edit(id));
create policy teams_delete on public.teams for delete to authenticated using (app.role_of(id) = 'admin');

create policy members_select on public.memberships for select to authenticated using (user_id = (select auth.uid()) or app.can_edit(team_id));
create policy members_insert on public.memberships for insert to authenticated with check (user_id = (select auth.uid()));
create policy members_update on public.memberships for update to authenticated using (app.role_of(team_id) = 'admin') with check (app.role_of(team_id) = 'admin');
create policy members_delete on public.memberships for delete to authenticated using ((user_id = (select auth.uid()) and role <> 'admin') or (app.role_of(team_id) = 'admin' and role <> 'admin'));

create policy invites_select on public.invites for select to authenticated using (app.can_edit(team_id));
create policy invites_insert on public.invites for insert to authenticated with check (created_by = (select auth.uid()) and (app.role_of(team_id) = 'admin' or (app.role_of(team_id) = 'editor' and role = 'viewer')));
create policy invites_delete on public.invites for delete to authenticated using (app.can_edit(team_id));

create policy players_select on public.players for select to authenticated using (app.role_of(team_id) is not null);
create policy players_insert on public.players for insert to authenticated with check (app.can_edit(team_id));
create policy players_update on public.players for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy players_delete on public.players for delete to authenticated using (app.can_edit(team_id));

create policy skills_select on public.player_skills for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and app.perm(team_id,'skill') = 'true'));
create policy skills_insert on public.player_skills for insert to authenticated with check (app.can_edit(team_id));
create policy skills_update on public.player_skills for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy skills_delete on public.player_skills for delete to authenticated using (app.can_edit(team_id));

create policy memos_select on public.player_memos for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and app.perm(team_id,'memo') = 'true'));
create policy memos_insert on public.player_memos for insert to authenticated with check (app.can_edit(team_id));
create policy memos_update on public.player_memos for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy memos_delete on public.player_memos for delete to authenticated using (app.can_edit(team_id));

create policy photos_select on public.player_photos for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and app.perm(team_id,'photo') = 'true'));
create policy photos_insert on public.player_photos for insert to authenticated with check (app.can_edit(team_id));
create policy photos_update on public.player_photos for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy photos_delete on public.player_photos for delete to authenticated using (app.can_edit(team_id));

create policy games_select on public.games for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and (app.perm(team_id,'live') = 'true' or app.perm(team_id,'stats') in ('all','self'))));
create policy games_insert on public.games for insert to authenticated with check (app.can_edit(team_id));
create policy games_update on public.games for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy games_delete on public.games for delete to authenticated using (app.can_edit(team_id));

create policy states_select on public.game_states for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and app.perm(team_id,'live') = 'true'));
create policy states_insert on public.game_states for insert to authenticated with check (app.can_edit(team_id));
create policy states_update on public.game_states for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy states_delete on public.game_states for delete to authenticated using (app.can_edit(team_id));

create policy lines_select on public.game_lines for select to authenticated using (app.can_edit(team_id) or (app.role_of(team_id) is not null and (app.perm(team_id,'stats') = 'all' or (app.perm(team_id,'stats') = 'self' and player_id = app.my_player(team_id)))));
create policy lines_insert on public.game_lines for insert to authenticated with check (app.can_edit(team_id));
create policy lines_update on public.game_lines for update to authenticated using (app.can_edit(team_id)) with check (app.can_edit(team_id));
create policy lines_delete on public.game_lines for delete to authenticated using (app.can_edit(team_id));
