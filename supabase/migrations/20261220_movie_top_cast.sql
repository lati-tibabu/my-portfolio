begin;

alter table public.movies
  add column if not exists top_cast text[] not null default '{}' check (cardinality(top_cast) <= 20);

-- Keep the view's existing column order and append the optional cast.
create or replace view public.movie_library with (security_invoker = true) as
select m.id, m.title, m.release_year, m.runtime_minutes, m.genres, m.synopsis, m.notes,
       m.rating, m.poster_url, m.banner_url, m.trailer_url, m.created_at,
       summary.watch_count, summary.last_watched_on, m.top_cast
from public.movies m
cross join lateral (
  select count(*)::integer as watch_count, max(v.watched_on) as last_watched_on
  from public.movie_viewings v where v.movie_id = m.id
) summary;

commit;
