-- 背番号 00・試合会場・大会名（既存のデータはそのまま。列を足すだけ）
-- 背番号：数字の no はそのまま残し、入力どおりの文字（"0" と "00" を区別）を no_label に持つ。
-- no_label が空の古い選手は、これまでどおり no を表示に使う。
alter table public.players add column if not exists no_label text
  check (no_label is null or no_label ~ '^[0-9]{1,3}$');
-- 試合：大会・公式戦の名前と、試合会場
alter table public.games add column if not exists tournament text not null default ''
  check (char_length(tournament) <= 60);
alter table public.games add column if not exists venue text not null default ''
  check (char_length(venue) <= 60);
