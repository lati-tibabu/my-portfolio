begin;

-- Private personal finance & money flow tracker.
-- Only admins (and service_role / MCP) can access these tables.

create table if not exists public.personal_finance_accounts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  account_type text not null default 'bank' check (account_type in ('bank', 'wallet', 'cash', 'savings', 'other')),
  currency text not null default 'ETB' check (length(btrim(currency)) between 2 and 10),
  color text not null default '#2a78d6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  opening_balance numeric(14,2) not null default 0,
  opening_date date,
  include_in_total boolean not null default true,
  is_archived boolean not null default false,
  notes text not null default '' check (length(notes) <= 2000),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_accounts_order_idx
  on public.personal_finance_accounts (is_archived asc, sort_order asc, name asc);

create table if not exists public.personal_finance_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (length(btrim(name)) between 1 and 120),
  direction text not null default 'out' check (direction in ('in', 'out', 'both')),
  kind text not null default 'expense' check (kind in ('income', 'expense', 'transfer', 'fee', 'cash_out')),
  color text not null default '#2a78d6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_categories_order_idx
  on public.personal_finance_categories (sort_order asc, name asc);

create table if not exists public.personal_finance_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.personal_finance_accounts(id) on delete restrict,
  tx_date date not null,
  tx_time time,
  direction text not null check (direction in ('in', 'out')),
  amount numeric(14,2) not null check (amount >= 0),
  fee numeric(14,2) not null default 0 check (fee >= 0),
  fee_estimated boolean not null default false,
  category_slug text not null default 'uncategorized' check (length(btrim(category_slug)) between 1 and 80),
  counterparty text not null default '' check (length(counterparty) <= 200),
  description text not null default '' check (length(description) <= 2000),
  reported_balance numeric(14,2),
  transfer_pair_id uuid,
  transfer_account_id uuid references public.personal_finance_accounts(id) on delete set null,
  is_internal_transfer boolean not null default false,
  is_held boolean not null default false,
  held_for text not null default '' check (length(held_for) <= 160),
  pass_through_amount numeric(14,2) not null default 0 check (pass_through_amount >= 0 and pass_through_amount <= amount),
  pass_through_for text not null default '' check (length(pass_through_for) <= 160),
  needs_review boolean not null default false,
  is_atm_cashout boolean not null default false,
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  project_id uuid references public.personal_projects(id) on delete set null,
  external_ref text unique check (external_ref is null or length(btrim(external_ref)) between 1 and 200),
  source text not null default 'manual' check (source in ('manual', 'mcp', 'import', 'sms')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_tx_date_idx
  on public.personal_finance_transactions (tx_date desc, tx_time desc nulls last, created_at desc);

create index if not exists personal_finance_tx_account_idx
  on public.personal_finance_transactions (account_id, tx_date desc, tx_time desc nulls last, created_at desc);

create index if not exists personal_finance_tx_transfer_pair_idx
  on public.personal_finance_transactions (transfer_pair_id)
  where transfer_pair_id is not null;

create index if not exists personal_finance_tx_category_idx
  on public.personal_finance_transactions (category_slug);

create index if not exists personal_finance_tx_review_idx
  on public.personal_finance_transactions (needs_review)
  where needs_review = true;

create index if not exists personal_finance_tx_held_idx
  on public.personal_finance_transactions (is_held)
  where is_held = true;

create index if not exists personal_finance_tx_project_idx
  on public.personal_finance_transactions (project_id)
  where project_id is not null;

-- updated_at triggers (reusing shared personal trigger function)
drop trigger if exists personal_finance_accounts_touch_updated_at on public.personal_finance_accounts;
create trigger personal_finance_accounts_touch_updated_at
  before update on public.personal_finance_accounts
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_categories_touch_updated_at on public.personal_finance_categories;
create trigger personal_finance_categories_touch_updated_at
  before update on public.personal_finance_categories
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_transactions_touch_updated_at on public.personal_finance_transactions;
create trigger personal_finance_transactions_touch_updated_at
  before update on public.personal_finance_transactions
  for each row execute function public.touch_personal_updated_at();

-- Strict admin-only RLS (matches personal_playlists)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_finance_accounts',
    'personal_finance_categories',
    'personal_finance_transactions'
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

-- Default categories (idempotent)
insert into public.personal_finance_categories (slug, name, direction, kind, color, sort_order) values
  ('salary', 'Salary', 'in', 'income', '#2a78d6', 10),
  ('client-payment', 'Client payment', 'in', 'income', '#1baf7a', 20),
  ('received-from-people', 'Received from people', 'in', 'income', '#3987e5', 30),
  ('deposit-unknown-sender', 'Deposit, sender not stated', 'in', 'income', '#64748b', 40),
  ('held-for-someone', 'Held for someone', 'in', 'income', '#eda100', 50),
  ('small-sends', 'Small sends to people (150 or less)', 'out', 'expense', '#008300', 100),
  ('larger-sends', 'Larger sends to people (over 150)', 'out', 'expense', '#e87ba4', 110),
  ('bank-transfers-people', 'Bank transfers to people', 'out', 'expense', '#2a78d6', 120),
  ('family-support', 'Family support', 'out', 'expense', '#eb6834', 130),
  ('airtime-data', 'Airtime & data', 'out', 'expense', '#1baf7a', 140),
  ('packages', 'Packages & bundles', 'out', 'expense', '#199e70', 150),
  ('shop-payment', 'Shop payment', 'out', 'expense', '#c98500', 160),
  ('food-dining', 'Food & dining', 'out', 'expense', '#d95926', 170),
  ('transport', 'Transport & ride', 'out', 'expense', '#0ea5e9', 180),
  ('bills-utilities', 'Bills & utilities', 'out', 'expense', '#6366f1', 190),
  ('cash-out-agent', 'Cash out (agent)', 'out', 'cash_out', '#eda100', 200),
  ('atm-cash-out', 'ATM cash out', 'out', 'cash_out', '#c98500', 210),
  ('debit-unknown-recipient', 'Debit, recipient not stated', 'out', 'expense', '#4a3aa7', 220),
  ('service-fee', 'Service-fee payment', 'out', 'fee', '#e34948', 230),
  ('card-issuance-fee', 'Card issuance fee', 'out', 'fee', '#e34948', 240),
  ('internal-transfer', 'Transfer between my accounts', 'both', 'transfer', '#64748b', 300),
  ('uncategorized', 'Uncategorized', 'both', 'expense', '#767676', 999)
on conflict (slug) do nothing;

-- Default main accounts (idempotent) — edit opening balances in the UI or via MCP.
insert into public.personal_finance_accounts (slug, name, account_type, currency, color, sort_order) values
  ('cbe', 'CBE', 'bank', 'ETB', '#4a3aa7', 10),
  ('siinqee', 'Siinqee', 'bank', 'ETB', '#eb6834', 20),
  ('telebirr', 'telebirr', 'wallet', 'ETB', '#1baf7a', 30),
  ('cash', 'Cash', 'cash', 'ETB', '#eda100', 40)
on conflict (slug) do nothing;

commit;
