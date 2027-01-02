-- Public bucket and linked metadata table for downloadable product files (APKs, ZIPs, PDFs, etc.).
insert into storage.buckets (id, name, public, file_size_limit)
values ('product-files', 'product-files', true, 52428800)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit;

-- Public downloads use the bucket's public URL. Listing and writes require CMS access.
drop policy if exists "CMS users can read product files metadata" on storage.objects;
create policy "CMS users can read product files metadata"
on storage.objects
for select
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can upload product files" on storage.objects;
create policy "CMS users can upload product files"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product files" on storage.objects;
create policy "CMS users can update product files"
on storage.objects
for update
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content())
with check (bucket_id = 'product-files' and public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product files" on storage.objects;
create policy "CMS users can delete product files"
on storage.objects
for delete
to authenticated
using (bucket_id = 'product-files' and public.can_manage_portfolio_content());

create table if not exists public.product_files (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.marketplace_items(id) on delete cascade,
  file_url text not null,
  file_path text not null unique,
  original_filename text not null,
  content_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists product_files_product_idx
  on public.product_files (product_id, created_at desc);

alter table public.product_files enable row level security;

drop policy if exists "CMS users can read product files" on public.product_files;
create policy "CMS users can read product files"
on public.product_files
for select
to authenticated
using (public.can_manage_portfolio_content());

drop policy if exists "CMS users can insert product files" on public.product_files;
create policy "CMS users can insert product files"
on public.product_files
for insert
to authenticated
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can update product files" on public.product_files;
create policy "CMS users can update product files"
on public.product_files
for update
to authenticated
using (public.can_manage_portfolio_content())
with check (public.can_manage_portfolio_content());

drop policy if exists "CMS users can delete product files" on public.product_files;
create policy "CMS users can delete product files"
on public.product_files
for delete
to authenticated
using (public.can_manage_portfolio_content());
