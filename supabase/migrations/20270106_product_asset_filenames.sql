-- Preserve the original uploaded filename alongside each linked product asset.
alter table public.product_assets
  add column if not exists original_filename text;
