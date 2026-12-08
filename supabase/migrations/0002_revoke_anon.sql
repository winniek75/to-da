-- 未ログインの利用者（anon）には表への権限を一切与えない
revoke all on public.teams, public.players, public.memberships, public.invites, public.player_skills, public.player_memos,
  public.player_photos, public.games, public.game_states, public.game_lines from anon;
