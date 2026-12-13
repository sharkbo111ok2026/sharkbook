/* 小鲨记账 · 云同步配置（publishable key 是公开钥匙，可以放在前端） */
(function () {
  'use strict';

  window.CLOUD_CONFIG = {
    url: 'https://surueuykwyrttgwdshiw.supabase.co',
    key: 'sb_publishable_mN9ANeV8XvZafZDhoarF9A_16KV9cXZ',
    table: 'ledgers'
  };

  window.CLOUD_SQL = `create table if not exists public.ledgers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.ledgers enable row level security;

drop policy if exists "ledger_select_own" on public.ledgers;
create policy "ledger_select_own" on public.ledgers
  for select using (auth.uid() = user_id);

drop policy if exists "ledger_insert_own" on public.ledgers;
create policy "ledger_insert_own" on public.ledgers
  for insert with check (auth.uid() = user_id);

drop policy if exists "ledger_update_own" on public.ledgers;
create policy "ledger_update_own" on public.ledgers
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.ledgers to authenticated;`;
})();
