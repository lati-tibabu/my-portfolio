alter table public.dev_journey_items
  add column if not exists is_featured boolean;

-- Carry forward the featured projects from the original homepage.
update public.dev_journey_items
set is_featured = btrim(title) ~* '^(student productivity hub|schoolstream)\y'
where is_featured is null;

alter table public.dev_journey_items
  alter column is_featured set default false,
  alter column is_featured set not null;
