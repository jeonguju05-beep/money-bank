-- 머니 뱅크 스키마. 모든 행은 로그인한 본인만 읽고 쓸 수 있다 (RLS).

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  owner_name text not null check (char_length(owner_name) between 1 and 20),
  -- 처음 은행을 열 때 정한 창구별 시작 잔액 (입금 통계에는 잡히지 않는다)
  opening_investment  bigint not null default 0 check (opening_investment >= 0),
  opening_savings     bigint not null default 0 check (opening_savings >= 0),
  opening_installment bigint not null default 0 check (opening_installment >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  counter_key text not null check (counter_key in ('investment', 'savings', 'installment')),
  kind        text not null check (kind in ('deposit', 'robbery')),
  amount      bigint not null check (amount > 0 and amount <= 1000000000000),
  category    text not null default '기타' check (char_length(category) <= 20),
  item        text not null default '' check (char_length(item) <= 50),
  occurred_on date not null default current_date,
  created_at  timestamptz not null default now()
);

create index if not exists transactions_user_date_idx on public.transactions (user_id, occurred_on);

alter table public.profiles enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own transactions" on public.transactions;
create policy "own transactions" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.transactions to authenticated;
revoke all on public.profiles, public.transactions from anon;
