-- 複数チーム（高学年・低学年など）：同じ選手が複数のチームにいるときの「同一人物」の印
-- 選手の行はチームごとに持つ（背番号・打順・試合の成績はチームごと）。同じ link_id の選手は同じ子ども。
-- 列を足すだけ（null可）なので、既存のデータと今のアプリはそのまま動く。読める範囲も変わらない（RLS はそのまま）。
alter table public.players add column if not exists link_id uuid;
create index if not exists players_link_idx on public.players(link_id) where link_id is not null;
