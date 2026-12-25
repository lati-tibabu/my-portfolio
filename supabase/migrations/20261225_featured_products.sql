-- Products shown on the home page: at most six, in a chosen order.
alter table public.marketplace_items
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_order smallint;

alter table public.marketplace_items
  drop constraint if exists marketplace_items_featured_order_range;
alter table public.marketplace_items
  add constraint marketplace_items_featured_order_range
  check (featured_order between 1 and 6);

create or replace function public.limit_featured_products()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_featured and (
    select count(*) from public.marketplace_items where is_featured and id <> new.id
  ) >= 6 then
    raise exception 'Only 6 products can be featured on the home page.';
  end if;
  return new;
end;
$$;

drop trigger if exists marketplace_items_featured_limit on public.marketplace_items;
create trigger marketplace_items_featured_limit
  before insert or update of is_featured on public.marketplace_items
  for each row execute function public.limit_featured_products();
