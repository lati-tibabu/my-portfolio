-- Replace the ordered homepage selection in one transaction.
create or replace function public.set_featured_marketplace_items(p_ids uuid[])
returns table (id uuid, slug text, name text, featured_order smallint)
language plpgsql
set search_path = ''
as $$
begin
  if p_ids is null or cardinality(p_ids) > 6 then
    raise invalid_parameter_value using message = 'Provide an ordered list of at most six product IDs.';
  end if;

  if (select count(distinct requested.id) from unnest(p_ids) as requested(id)) <> cardinality(p_ids) then
    raise invalid_parameter_value using message = 'Product IDs must be distinct and non-null.';
  end if;

  lock table public.marketplace_items in share row exclusive mode;

  if (select count(*) from public.marketplace_items as item where item.id = any(p_ids)) <> cardinality(p_ids) then
    raise no_data_found using message = 'One or more marketplace products were not found.';
  end if;

  -- Clear dropped products first so the existing six-product trigger allows swaps.
  update public.marketplace_items as item
    set is_featured = false, featured_order = null
    where item.is_featured and not (item.id = any(p_ids));

  update public.marketplace_items as item
    set is_featured = true, featured_order = requested.position::smallint
    from unnest(p_ids) with ordinality as requested(id, position)
    where item.id = requested.id
      and (not item.is_featured or item.featured_order is distinct from requested.position);

  return query
    select item.id, item.slug, item.name, item.featured_order
    from public.marketplace_items as item
    where item.is_featured
    order by item.featured_order;
end;
$$;

revoke execute on function public.set_featured_marketplace_items(uuid[]) from public, anon, authenticated;
grant execute on function public.set_featured_marketplace_items(uuid[]) to service_role;
