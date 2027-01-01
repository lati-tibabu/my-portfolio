begin;

-- Money someone owes me (receivables).
-- Kept separate from personal_finance_accounts / available cash.
-- Incremental migration on top of 20261231_personal_finance.sql.

create table if not exists public.personal_finance_receivables (
  id uuid primary key default gen_random_uuid(),
  person text not null check (length(btrim(person)) between 1 and 160),
  reason text not null default '' check (length(reason) <= 300),
  amount numeric(14,2) not null check (amount > 0),
  amount_repaid numeric(14,2) not null default 0 check (amount_repaid >= 0 and amount_repaid <= amount),
  currency text not null default 'ETB' check (length(btrim(currency)) between 2 and 10),
  lent_date date not null default current_date,
  due_date date,
  account_id uuid references public.personal_finance_accounts(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'settled', 'forgiven')),
  notes text not null default '' check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_finance_receivables_status_idx
  on public.personal_finance_receivables (status asc, due_date asc nulls last, person asc);

create index if not exists personal_finance_receivables_person_idx
  on public.personal_finance_receivables (lower(person));

drop trigger if exists personal_finance_receivables_touch_updated_at on public.personal_finance_receivables;
create trigger personal_finance_receivables_touch_updated_at
  before update on public.personal_finance_receivables
  for each row execute function public.touch_personal_updated_at();

-- Strict admin-only RLS (matches personal_finance_accounts / transactions)
alter table public.personal_finance_receivables enable row level security;
drop policy if exists "Admins manage personal workspace" on public.personal_finance_receivables;
create policy "Admins manage personal workspace"
  on public.personal_finance_receivables
  for all to authenticated
  using (public.is_admin_or_service_role())
  with check (public.is_admin_or_service_role());

revoke all on public.personal_finance_receivables from public, anon;
grant select, insert, update, delete on public.personal_finance_receivables to authenticated, service_role;

-- Helpful category for optional outflow logging when lending money (idempotent)
insert into public.personal_finance_categories (slug, name, direction, kind, color, sort_order) values
  ('lent-to-people', 'Lent to people', 'out', 'expense', '#8b5cf6', 125)
on conflict (slug) do nothing;

commit;
