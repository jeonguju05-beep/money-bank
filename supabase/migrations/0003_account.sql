-- 돈이 들어오고 나간 실제 통장(은행): 선택 안 하면 빈 값
alter table public.transactions
  add column if not exists account text not null default '' check (char_length(account) <= 20);
