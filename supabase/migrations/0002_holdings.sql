-- 내 주식: 본인이 실제로 들고 있는 종목 (시세는 서버가 네이버 증권에서 가져온다)
create table if not exists public.holdings (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code       text not null check (char_length(code) between 1 and 20),       -- 005930, AAPL.O
  name       text not null check (char_length(name) between 1 and 60),
  nation     text not null default 'KOR' check (nation in ('KOR', 'USA')),
  quantity   numeric(20, 6) not null check (quantity > 0),
  avg_price  numeric(20, 4) not null default 0 check (avg_price >= 0),       -- 그 나라 통화 기준 평균 단가
  created_at timestamptz not null default now()
);

create index if not exists holdings_user_idx on public.holdings (user_id);

alter table public.holdings enable row level security;

drop policy if exists "own holdings" on public.holdings;
create policy "own holdings" on public.holdings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.holdings to authenticated;
revoke all on public.holdings from anon;
