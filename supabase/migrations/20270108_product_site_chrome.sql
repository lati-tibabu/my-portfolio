-- Allow single-HTML product pages to choose whether to show or hide the site header and footer.
alter table public.marketplace_items
  add column if not exists show_site_chrome boolean not null default true;
