begin;

-- Personal finance upgrades:
-- 1) Payables ("Money I owe")
-- 2) Counterparty auto-categorization rules
-- 3) Editable FX rates for multi-currency totals
-- 4) Links to projects (on receivables), notes (on transactions/plans), receipt URL, and split groups.
-- Incremental migration on top of 20261231_personal_finance.sql, 20261231_02_personal_finance_planning.sql,
-- and 20270101_personal_finance_receivables.sql.

-- Money I owe (payables / debts)
create table if not exists public.personal_finance_payables (
  id uuid primary key default gen_random_uuid(),
  person text not null check (length(btrim(person)) between 1 and 160),
  reason text not null default '' check (length(reason) <= 300),
  amount numeric(14,2) not null check (amount > 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0 and amount_paid <= amount),
  currency text not null default 'ETB' check (length(btrim(currency)) between 2 and 10),
  borrowed_date date not null default current_date,
  due_date date,
  account_id uuid references public.personal_finance_accounts(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'settled', 'forgiven')),
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_payables_status_idx
  on public.personal_finance_payables (status asc, due_date asc nulls last, person asc);

create index if not exists personal_finance_payables_person_idx
  on public.personal_finance_payables (lower(person));

-- Counterparty auto-categorization rules
create table if not exists public.personal_finance_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  pattern text not null check (length(btrim(pattern)) between 1 and 200),
  match_type text not null default 'contains' check (match_type in ('contains', 'starts_with', 'exact', 'regex')),
  direction text not null default 'both' check (direction in ('in', 'out', 'both')),
  category_slug text not null default 'uncategorized' check (length(btrim(category_slug)) between 1 and 80),
  is_internal_transfer boolean not null default false,
  is_atm_cashout boolean not null default false,
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  priority integer not null default 100 check (priority >= 0 and priority <= 10000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_rules_active_idx
  on public.personal_finance_rules (is_active desc, priority asc, name asc);

-- Editable FX rates (relative to base currency ETB)
create table if not exists public.personal_finance_fx_rates (
  currency text primary key check (length(btrim(currency)) between 2 and 10),
  rate_to_base numeric(14,6) not null check (rate_to_base > 0),
  updated_at timestamptz not null default now()
);

insert into public.personal_finance_fx_rates (currency, rate_to_base) values
  ('ETB', 1),
  ('USD', 125),
  ('EUR', 135),
  ('GBP', 158)
on conflict (currency) do nothing;

-- Helpful incremental columns on existing tables
alter table public.personal_finance_receivables
  add column if not exists project_id uuid references public.personal_projects(id) on delete set null,
  add column if not exists telegram_handle text check (telegram_handle is null or length(telegram_handle) <= 120),
  add column if not exists telegram_chat_id text check (telegram_chat_id is null or length(telegram_chat_id) <= 64);

create index if not exists personal_finance_receivables_project_idx
  on public.personal_finance_receivables (project_id)
  where project_id is not null;

alter table public.personal_finance_transactions
  add column if not exists note_id uuid references public.notes(id) on delete set null,
  add column if not exists receipt_url text check (receipt_url is null or length(receipt_url) <= 2000),
  add column if not exists split_group_id uuid;

create index if not exists personal_finance_tx_split_idx
  on public.personal_finance_transactions (split_group_id)
  where split_group_id is not null;

create index if not exists personal_finance_tx_note_idx
  on public.personal_finance_transactions (note_id)
  where note_id is not null;

alter table public.personal_finance_plans
  add column if not exists note_id uuid references public.notes(id) on delete set null;

-- updated_at triggers
drop trigger if exists personal_finance_payables_touch_updated_at on public.personal_finance_payables;
create trigger personal_finance_payables_touch_updated_at
  before update on public.personal_finance_payables
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_rules_touch_updated_at on public.personal_finance_rules;
create trigger personal_finance_rules_touch_updated_at
  before update on public.personal_finance_rules
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_fx_rates_touch_updated_at on public.personal_finance_fx_rates;
create trigger personal_finance_fx_rates_touch_updated_at
  before update on public.personal_finance_fx_rates
  for each row execute function public.touch_personal_updated_at();

-- Strict admin-only RLS
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_finance_payables',
    'personal_finance_rules',
    'personal_finance_fx_rates'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "Admins manage personal workspace" on public.%I', tbl);
    execute format(
      'create policy "Admins manage personal workspace" on public.%I for all to authenticated using (public.is_admin_or_service_role()) with check (public.is_admin_or_service_role())',
      tbl
    );
    execute format('revoke all on public.%I from public, anon', tbl);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', tbl);
  end loop;
end;
$$;

-- Helpful debt repayment category
insert into public.personal_finance_categories (slug, name, direction, kind, color, sort_order) values
  ('debt-repayment', 'Debt repayment', 'out', 'expense', '#e34948', 127),
  ('borrowed-money', 'Borrowed money', 'in', 'income', '#8b5cf6', 45)
on conflict (slug) do nothing;

commit;
