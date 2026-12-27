begin;

alter table public.note_folders add column if not exists share_token text unique;

-- Resolve the share and its requested member in one database snapshot.
create or replace function public.read_shared_note_folder(
  p_token text,
  p_folder_id uuid default null,
  p_note_id uuid default null,
  p_offset integer default 0
)
returns jsonb
language sql stable
set search_path = ''
as $$
  with recursive
  root as (
    select id from public.note_folders where share_token = p_token
  ),
  requested_note as (
    select id, folder_id, slug, title, content, tags, is_pinned, share_show_header,
           share_reader_options, show_cover_on_note, html_full_page, cover_image_url, created_at, updated_at
    from public.notes
    where id = p_note_id
  ),
  target as (
    select folder.id, folder.name, folder.parent_id
    from public.note_folders folder
    where folder.id = case when p_note_id is not null then (select folder_id from requested_note)
                           else coalesce(p_folder_id, (select id from root)) end
  ),
  ancestors(id, parent_id) as (
    select id, parent_id from target
    union
    select folder.id, folder.parent_id
    from public.note_folders folder join ancestors on folder.id = ancestors.parent_id
  ),
  visible_folder as (
    select target.id, target.name, case when target.id <> root.id then target.parent_id end as parent_id
    from target cross join root
    where exists (select 1 from ancestors where ancestors.id = root.id)
  ),
  entries as (
    select 'folder' as kind, folder.id, folder.name as title
    from public.note_folders folder join visible_folder on folder.parent_id = visible_folder.id
    where p_note_id is null
    union all
    select 'note' as kind, note.id, note.title
    from public.notes note join visible_folder on note.folder_id = visible_folder.id
    where p_note_id is null
  ),
  entry_page as (
    select kind, id, title from entries order by kind, lower(title), id
    limit 31 offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'folder', to_jsonb(visible_folder),
    'note', (select to_jsonb(requested_note) - 'folder_id' from requested_note),
    'entries', coalesce((select jsonb_agg(to_jsonb(entry_page) order by kind, lower(title), id) from entry_page), '[]'::jsonb)
  )
  from visible_folder;
$$;

revoke all on function public.read_shared_note_folder(text, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.read_shared_note_folder(text, uuid, uuid, integer) to service_role;

commit;
