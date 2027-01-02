-- Draft state for marketplace products and linked uploaded assets per product.
alter table public.marketplace_items
  add column if not exists is_draft boolean not null default false;

create index if not exists marketplace_items_is_draft_idx
  on public.marketplace_items (is_draft, published_at desc);

drop policy if exists "Public can read marketplace items" on public.marketplace_items;
drop policy if exists "Public can read published marketplace items" on public.marketplace_items;
create policy "Public can read published marketplace items"
on public.marketplace_items
for select
to anon
using (is_draft = false);

drop policy if exists "Authenticated can read marketplace items" on public.marketplace_items;
create policy "Authenticated can read marketplace items"
on public.marketplace_items
for select
to authenticated
using (is_draft = false or public.can_manage_portfolio_content());

create table if not exists public.product_assets (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.marketplace_items(id) on delete cascade,
  image_url text not null,
  image_path text not null unique,
  alt text not null default '',
  content_type text not null,
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists product_assets_product_idx
  on public.product_assets (product_id, created_at desc);

alter table public.product_assets enable row level security;

drop policy if exists "CMS users can read product assets" on public.product_assets;
create policy "CMS users can read product assets"
on public.product_assets
for select
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can insert product assets" on public.product_assets;
create policy "CMS users can insert product assets"
on public.product_assets
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product assets" on public.product_assets;
create policy "CMS users can update product assets"
on public.product_assets
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product assets" on public.product_assets;
create policy "CMS users can delete product assets"
on public.product_assets
for delete
to authenticated
using (public.can_manage_portfolio_content());
