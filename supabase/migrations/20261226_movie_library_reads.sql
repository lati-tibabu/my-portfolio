begin;

-- Keep viewing aggregates in the projection so library counts can skip them.
create or replace view public.movie_library with (security_invoker = true) as
select m.id, m.title, m.release_year, m.runtime_minutes, m.genres, m.synopsis, m.notes,
       m.rating, m.poster_url, m.banner_url, m.trailer_url, m.created_at,
       (select count(*)::integer from public.movie_viewings v where v.movie_id = m.id) as watch_count,
       (select max(v.watched_on) from public.movie_viewings v where v.movie_id = m.id) as last_watched_on,
       m.top_cast
from public.movies m;

commit;
