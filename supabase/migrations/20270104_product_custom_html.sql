-- Support releasing a contained single-HTML product page that fills the space between header and footer.
alter table public.marketplace_items
  add column if not exists page_mode text not null default 'structured',
  add column if not exists custom_html text;

alter table public.marketplace_items
  drop constraint if exists marketplace_items_page_mode_check;

alter table public.marketplace_items
  add constraint marketplace_items_page_mode_check
  check (page_mode in ('structured', 'html'));
