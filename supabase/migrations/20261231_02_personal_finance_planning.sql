begin;

-- Personal finance planning: recurring payments, future plans, savings goals, and monthly budgets.
-- Incremental migration on top of 20261231_personal_finance.sql.

create table if not exists public.personal_finance_recurring (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  direction text not null default 'out' check (direction in ('in', 'out')),
  amount numeric(14,2) not null check (amount > 0),
  fee numeric(14,2) not null default 0 check (fee >= 0),
  account_id uuid references public.personal_finance_accounts(id) on delete set null,
  category_slug text not null default 'bills-utilities' check (length(btrim(category_slug)) between 1 and 80),
  counterparty text not null default '' check (length(counterparty) <= 200),
  frequency text not null default 'monthly' check (frequency in ('weekly', 'biweekly', 'monthly', 'quarterly', 'yearly')),
  next_due_date date not null,
  end_date date,
  is_active boolean not null default true,
  last_paid_date date,
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_recurring_due_idx
  on public.personal_finance_recurring (is_active desc, next_due_date asc);

create table if not exists public.personal_finance_plans (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  direction text not null default 'out' check (direction in ('in', 'out')),
  amount numeric(14,2) not null check (amount > 0),
  target_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done', 'cancelled')),
  account_id uuid references public.personal_finance_accounts(id) on delete set null,
  category_slug text not null default 'uncategorized' check (length(btrim(category_slug)) between 1 and 80),
  counterparty text not null default '' check (length(counterparty) <= 200),
  notes text not null default '' check (length(notes) <= 2000),
  linked_tx_id uuid references public.personal_finance_transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_plans_status_idx
  on public.personal_finance_plans (status asc, target_date asc nulls last, priority asc);

create table if not exists public.personal_finance_savings (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  currency text not null default 'ETB' check (length(btrim(currency)) between 2 and 10),
  target_date date,
  monthly_contribution numeric(14,2) not null default 0 check (monthly_contribution >= 0),
  account_id uuid references public.personal_finance_accounts(id) on delete set null,
  sync_with_account boolean not null default false,
  color text not null default '#1baf7a' check (color ~ '^#[0-9a-fA-F]{6}$'),
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_savings_status_idx
  on public.personal_finance_savings (status asc, target_date asc nulls last, name asc);

create table if not exists public.personal_finance_budgets (
  id uuid primary key default gen_random_uuid(),
  category_slug text not null unique check (length(btrim(category_slug)) between 1 and 80),
  monthly_limit numeric(14,2) not null check (monthly_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at triggers
drop trigger if exists personal_finance_recurring_touch_updated_at on public.personal_finance_recurring;
create trigger personal_finance_recurring_touch_updated_at
  before update on public.personal_finance_recurring
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_plans_touch_updated_at on public.personal_finance_plans;
create trigger personal_finance_plans_touch_updated_at
  before update on public.personal_finance_plans
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_savings_touch_updated_at on public.personal_finance_savings;
create trigger personal_finance_savings_touch_updated_at
  before update on public.personal_finance_savings
  for each row execute function public.touch_personal_updated_at();

drop trigger if exists personal_finance_budgets_touch_updated_at on public.personal_finance_budgets;
create trigger personal_finance_budgets_touch_updated_at
  before update on public.personal_finance_budgets
  for each row execute function public.touch_personal_updated_at();

-- Strict admin-only RLS (matches personal_finance_accounts / transactions)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'personal_finance_recurring',
    'personal_finance_plans',
    'personal_finance_savings',
    'personal_finance_budgets'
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

-- Helpful planning categories (idempotent)
insert into public.personal_finance_categories (slug, name, direction, kind, color, sort_order) values
  ('rent', 'Rent & housing', 'out', 'expense', '#4a3aa7', 185),
  ('subscriptions', 'Subscriptions', 'out', 'expense', '#3987e5', 195),
  ('savings', 'Savings', 'both', 'transfer', '#1baf7a', 290)
on conflict (slug) do nothing;

commit;
