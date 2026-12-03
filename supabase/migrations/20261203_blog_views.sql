-- Track blog post view counts and provide an atomic RPC incrementer for visitors.
alter table public.blog_posts
  add column if not exists view_count bigint not null default 0;

create index if not exists blog_posts_view_count_idx
  on public.blog_posts (view_count desc, published_at desc)
  where is_draft = false;

-- Backfill initial counts from existing visitor analytics events when available.
update public.blog_posts bp
set view_count = greatest(bp.view_count, coalesce(v.cnt, 0))
from (
  select
    regexp_replace(page, '^/blog/', '') as slug,
    count(*)::bigint as cnt
  from public.visitor_events
  where page ~ '^/blog/[^/]+$'
  group by page
) v
where bp.slug = v.slug;

create or replace function public.increment_blog_view(post_slug text)
returns bigint as $$
declare
  next_count bigint;
begin
  update public.blog_posts
  set view_count = view_count + 1
  where slug = post_slug and is_draft = false
  returning view_count into next_count;
  return coalesce(next_count, 0);
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.increment_blog_view(text) to anon, authenticated;

